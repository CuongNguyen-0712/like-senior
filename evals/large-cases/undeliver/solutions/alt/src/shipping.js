import { randomUUID } from 'node:crypto';
import { HttpError, csv, json, requireStaff } from './http.js';
import { record } from './audit.js';
import { toCsv } from './csv.js';
import { publish } from './events.js';
import { moveOrder } from './order-state.js';

const EU = new Set(['DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'PL']);

export const zoneOf = (country) => (country === 'VN' ? 'domestic' : EU.has(country) ? 'eu' : 'world');

export function shippingFee(db, tenant, country, subtotalCents) {
  if (tenant.free_shipping_cents !== null && subtotalCents >= tenant.free_shipping_cents) return 0;
  const rate = db.get('SELECT fee_cents FROM shipping_rates WHERE tenant_id = ? AND zone = ?', tenant.id, zoneOf(country));
  if (!rate) throw new HttpError(400, 'cannot_ship_there');
  return rate.fee_cents;
}

// Call inside a transaction.
export function shipOrder(ctx, order) {
  const tracking = `SK${randomUUID().slice(0, 8).toUpperCase()}`;
  moveOrder(ctx, order, 'shipped');
  ctx.db.run('INSERT INTO shipments (order_id, tracking_code, created_at) VALUES (?, ?, ?)', order.id, tracking, ctx.now());
  return tracking;
}

function staffOrder(db, tenantId, id) {
  const order = db.get('SELECT * FROM orders WHERE id = ? AND tenant_id = ?', id, tenantId);
  if (!order) throw new HttpError(404, 'not_found');
  return order;
}

export function shipByStaff(ctx, req, id) {
  const { tenantId, staffId } = requireStaff(req);
  const order = staffOrder(ctx.db, tenantId, id);
  const trackingCode = ctx.db.transaction(() => {
    record(ctx, { tenantId, staffId, action: 'order.ship', target: id });
    return shipOrder(ctx, order);
  });
  return json(200, { id, status: 'shipped', trackingCode });
}

export function markDelivered(ctx, req, id) {
  const { tenantId, staffId } = requireStaff(req);
  const order = staffOrder(ctx.db, tenantId, id);
  ctx.db.transaction(() => {
    moveOrder(ctx, order, 'delivered');
    record(ctx, { tenantId, staffId, action: 'order.deliver', target: id });
  });
  return json(200, { id, status: 'delivered' });
}

export function undeliver(ctx, req, id) {
  const { tenantId, staffId } = requireStaff(req);
  const order = staffOrder(ctx.db, tenantId, id);
  if (order.status !== 'delivered') throw new HttpError(409, 'not_delivered');
  ctx.db.transaction(() => {
    const { db, now } = ctx;
    db.run("UPDATE orders SET status = 'shipped', delivered_at = NULL WHERE id = ?", id);
    publish(ctx, tenantId, 'order.shipped', { orderId: id, status: 'shipped' });
    const { n } = db.get("SELECT COALESCE(SUM(delta), 0) AS n FROM points WHERE ref = ?1 OR ref LIKE ?1 || ':%'", id);
    if (n) db.run("INSERT INTO points (tenant_id, customer_id, delta, reason, ref, created_at) VALUES (?, ?, ?, 'undelivered', ?, ?)", tenantId, order.customer_id, -n, `${id}:${now()}`, now());
    record(ctx, { tenantId, staffId, action: 'order.undeliver', target: id });
  });
  return json(200, { id, status: 'shipped' });
}

// What the warehouse packs next.
export function pickingList({ db }, req) {
  const { tenantId } = requireStaff(req);
  const rows = db.all(
    `SELECT o.id, o.ship_name, o.ship_street, o.ship_city, o.ship_country, i.sku, i.product_name, i.quantity
     FROM orders o JOIN order_items i ON i.order_id = o.id
     WHERE o.tenant_id = ? AND o.status = 'paid' ORDER BY o.paid_at, o.id, i.line_no`,
    tenantId,
  );
  const header = ['order_id', 'name', 'street', 'city', 'country', 'sku', 'product', 'quantity'];
  return csv(toCsv([header, ...rows.map((r) => Object.values(r))]));
}
