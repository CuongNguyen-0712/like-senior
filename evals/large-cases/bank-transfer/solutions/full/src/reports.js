import { HttpError, csv, json, requireStaff } from './http.js';
import { toCsv } from './csv.js';
import { getTenant } from './tenants.js';
import { DAY_MS, dayOf, isDay } from './time.js';

const paidOrders = (db, tenantId, from, to) =>
  db.all("SELECT * FROM orders WHERE tenant_id = ? AND paid_at >= ? AND paid_at < ? AND status <> 'cancelled' ORDER BY paid_at, id", tenantId, from, to);

export function salesOn(db, tenantId, day) {
  const from = Date.parse(day);
  const orders = paidOrders(db, tenantId, from, from + DAY_MS);
  return { day, orders: orders.length, totalCents: orders.reduce((sum, o) => sum + o.total_cents, 0) };
}

// The chart keeps a row per day; call this when a day that is already over changes.
export function refreshDay(db, tenantId, day) {
  const { orders, totalCents } = salesOn(db, tenantId, day);
  db.run('INSERT OR REPLACE INTO daily_sales (tenant_id, day, orders, total_cents) VALUES (?, ?, ?, ?)', tenantId, day, orders, totalCents);
}

export function dailySales({ db, now }, req) {
  const { tenantId } = requireStaff(req);
  const day = req.query.day ?? dayOf(now());
  if (!isDay(day)) throw new HttpError(400, 'bad_day');
  return json(200, salesOn(db, tenantId, day));
}

// Reads the table the hourly job fills; summing a year of orders takes too long.
export function salesChart({ db }, req) {
  const { tenantId } = requireStaff(req);
  const rows = db.all('SELECT day, orders, total_cents FROM daily_sales WHERE tenant_id = ? ORDER BY day DESC LIMIT 366', tenantId);
  return json(200, { days: rows.reverse().map((r) => ({ day: r.day, orders: r.orders, totalCents: r.total_cents })) });
}

// One line per order for the accountant, amounts in whole currency units.
export function accountingExport({ db }, req) {
  const { tenantId } = requireStaff(req);
  const { from, to } = req.query;
  if (!isDay(from ?? '') || !isDay(to ?? '')) throw new HttpError(400, 'bad_day');
  const { currency } = getTenant(db, tenantId);
  const amount = (cents) => (cents / 100).toFixed(2);
  const rows = paidOrders(db, tenantId, Date.parse(from), Date.parse(to) + DAY_MS);
  return csv(toCsv([
    ['date', 'order_id', 'net', 'tax', 'shipping', 'total', 'currency'],
    ...rows.map((o) => [
      new Date(o.paid_at).toISOString().slice(0, 10), o.id,
      amount(o.subtotal_cents), amount(o.tax_cents), amount(o.shipping_cents), amount(o.total_cents), currency,
    ]),
  ]));
}

export function topProducts({ db }, req) {
  const { tenantId } = requireStaff(req);
  const rows = db.all(
    `SELECT i.sku, MAX(i.product_name) AS name, SUM(i.quantity) AS sold, SUM(i.quantity * i.price_cents) AS revenue
     FROM order_items i JOIN orders o ON o.id = i.order_id
     WHERE o.tenant_id = ? AND o.paid_at IS NOT NULL AND o.status <> 'cancelled'
     GROUP BY i.sku ORDER BY revenue DESC, i.sku LIMIT 20`,
    tenantId,
  );
  return json(200, { products: rows.map((r) => ({ sku: r.sku, name: r.name, sold: r.sold, revenueCents: r.revenue })) });
}
