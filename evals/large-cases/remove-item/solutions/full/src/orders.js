import { randomUUID } from 'node:crypto';
import { HttpError, csv, json, requireCustomer, requireStaff } from './http.js';
import { addressFor } from './addresses.js';
import { record } from './audit.js';
import { toCsv } from './csv.js';
import { publish } from './events.js';
import { moveOrder } from './order-state.js';
import { priceLines, readItems } from './pricing.js';
import { enqueue } from './queue.js';
import { shippingFee } from './shipping.js';
import { moveStock } from './stock.js';
import { getTenant } from './tenants.js';

const toItem = (r) => ({ lineNo: r.line_no, productId: r.product_id, name: r.product_name, quantity: r.quantity, priceCents: r.price_cents });

const toOrder = (r, items) => ({
  id: r.id,
  status: r.status,
  subtotalCents: r.subtotal_cents,
  taxCents: r.tax_cents,
  shippingCents: r.shipping_cents,
  totalCents: r.total_cents,
  shipTo: { name: r.ship_name, street: r.ship_street, city: r.ship_city, country: r.ship_country },
  createdAt: r.created_at,
  items: items.map(toItem),
});

export const itemsOf = (db, orderId) => db.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY line_no', orderId);

export function customerOrder(db, { tenantId, customerId }, id) {
  const row = db.get('SELECT * FROM orders WHERE id = ? AND tenant_id = ? AND customer_id = ?', id, tenantId, customerId);
  if (!row) throw new HttpError(404, 'not_found');
  return row;
}

// Rows come newest first, one per item.
const history = (db, { tenantId, customerId }) =>
  db.all(
    `SELECT o.*, i.line_no, i.product_id, i.product_name, i.quantity, i.price_cents
     FROM orders o JOIN order_items i ON i.order_id = o.id
     WHERE o.tenant_id = ? AND o.customer_id = ? ORDER BY o.created_at DESC, o.id DESC, i.line_no`,
    tenantId, customerId,
  );

export function listOrders({ db }, req) {
  const orders = new Map();
  for (const row of history(db, requireCustomer(req))) {
    if (!orders.has(row.id)) orders.set(row.id, { row, items: [] });
    orders.get(row.id).items.push(row);
  }
  return json(200, { orders: [...orders.values()].map(({ row, items }) => toOrder(row, items)) });
}

export function getOrder({ db }, req, id) {
  const row = customerOrder(db, requireCustomer(req), id);
  return json(200, toOrder(row, itemsOf(db, id)));
}

export function exportOrdersCsv({ db }, req) {
  const rows = history(db, requireCustomer(req));
  return csv(toCsv([
    ['order_id', 'created_at', 'status', 'product', 'quantity', 'price_cents'],
    ...rows.map((r) => [r.id, new Date(r.created_at).toISOString(), r.status, r.product_name, r.quantity, r.price_cents]),
  ]));
}

function placeOrder(ctx, who, items, addressId) {
  const { db, now } = ctx;
  const { tenantId, customerId } = who;
  const lines = readItems(db, tenantId, items);
  const address = addressFor(db, who, addressId);
  const price = priceLines(db, getTenant(db, tenantId), lines, address.country);
  const id = `o-${randomUUID()}`;
  db.transaction(() => {
    db.run(
      `INSERT INTO orders (id, tenant_id, customer_id, subtotal_cents, tax_cents, shipping_cents, total_cents,
         ship_name, ship_street, ship_city, ship_country, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, tenantId, customerId, price.subtotalCents, price.taxCents, price.shippingCents, price.totalCents,
      address.name, address.street, address.city, address.country, now(),
    );
    lines.forEach(({ product, quantity }, i) => {
      db.run(
        'INSERT INTO order_items (order_id, line_no, product_id, sku, product_name, quantity, price_cents) VALUES (?, ?, ?, ?, ?, ?, ?)',
        id, i + 1, product.id, product.sku, product.name, quantity, product.price_cents,
      );
      moveStock(ctx, { tenantId, sku: product.sku, delta: -quantity, reason: 'order', ref: id });
    });
    publish(ctx, tenantId, 'order.created', { orderId: id, totalCents: price.totalCents });
    enqueue(db, 'order-confirmation', { orderId: id });
  });
  return json(201, toOrder(customerOrder(db, who, id), itemsOf(db, id)));
}

export function createOrder(ctx, req) {
  return placeOrder(ctx, requireCustomer(req), req.body?.items, req.body?.addressId);
}

// Buys the same items again at today's prices.
export function reorder(ctx, req, id) {
  const who = requireCustomer(req);
  customerOrder(ctx.db, who, id);
  const items = itemsOf(ctx.db, id).map((i) => ({ productId: i.product_id, quantity: i.quantity }));
  return placeOrder(ctx, who, items, req.body?.addressId);
}

// Also used by the worker. Puts the goods back.
export function cancel(ctx, order) {
  moveOrder(ctx, order, 'cancelled');
  for (const item of itemsOf(ctx.db, order.id))
    moveStock(ctx, { tenantId: order.tenant_id, sku: item.sku, delta: item.quantity, reason: 'cancel', ref: order.id });
}

export function removeItem(ctx, req, id, lineNo) {
  const { db } = ctx;
  const order = customerOrder(db, requireCustomer(req), id);
  const items = itemsOf(db, id);
  const item = items.find((i) => String(i.line_no) === lineNo);
  if (!item) throw new HttpError(404, 'not_found');
  if (order.status !== 'pending') throw new HttpError(409, 'already_paid');
  if (items.length === 1) throw new HttpError(409, 'last_item');
  const tenant = getTenant(db, order.tenant_id);
  const subtotal = items.filter((i) => i !== item).reduce((sum, i) => sum + i.price_cents * i.quantity, 0);
  const tax = items.filter((i) => i !== item).reduce((sum, i) => sum + Math.round((i.price_cents * i.quantity * tenant.tax_rate) / 100), 0);
  const shipping = shippingFee(db, tenant, order.ship_country, subtotal);
  const total = subtotal + tax + shipping;
  db.transaction(() => {
    db.run('DELETE FROM order_items WHERE id = ?', item.id);
    db.run('UPDATE orders SET subtotal_cents = ?, tax_cents = ?, shipping_cents = ?, total_cents = ? WHERE id = ?', subtotal, tax, shipping, total, id);
    moveStock(ctx, { tenantId: order.tenant_id, sku: item.sku, delta: item.quantity, reason: 'cancel', ref: id });
    publish(ctx, order.tenant_id, 'order.updated', { orderId: id, totalCents: total });
  });
  return json(200, toOrder(customerOrder(db, requireCustomer(req), id), itemsOf(db, id)));
}

export function cancelByCustomer(ctx, req, id) {
  const order = customerOrder(ctx.db, requireCustomer(req), id);
  if (order.status !== 'pending') throw new HttpError(409, 'already_paid');
  ctx.db.transaction(() => cancel(ctx, order));
  return json(200, { id, status: 'cancelled' });
}

export function cancelByStaff(ctx, req, id) {
  const { tenantId, staffId } = requireStaff(req);
  const order = ctx.db.get('SELECT * FROM orders WHERE id = ? AND tenant_id = ?', id, tenantId);
  if (!order) throw new HttpError(404, 'not_found');
  ctx.db.transaction(() => {
    cancel(ctx, order);
    record(ctx, { tenantId, staffId, action: 'order.cancel', target: id });
  });
  return json(200, { id, status: 'cancelled' });
}

export function listForStaff({ db }, req) {
  const { tenantId } = requireStaff(req);
  const { status } = req.query;
  const rows = db.all(
    'SELECT * FROM orders WHERE tenant_id = ?1 AND (?2 IS NULL OR status = ?2) ORDER BY created_at DESC, id DESC LIMIT 200',
    tenantId, status ?? null,
  );
  return json(200, { orders: rows.map((r) => ({ ...toOrder(r, itemsOf(db, r.id)), customerId: r.customer_id })) });
}
