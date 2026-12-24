import { HttpError, csv, json, requireStaff } from './http.js';
import { toCsv } from './csv.js';
import { getTenant } from './tenants.js';
import { DAY_MS, dayOf, isDay } from './time.js';

const paidOrders = (db, tenantId, from, to) =>
  db.all("SELECT * FROM orders WHERE tenant_id = ? AND paid_at >= ? AND paid_at < ? AND status <> 'cancelled' ORDER BY paid_at, id", tenantId, from, to);

// Paid orders with their day in the shop, from one day to another, both included.
function paidByDay(db, tenantId, from, to) {
  const { timezone } = getTenant(db, tenantId);
  return paidOrders(db, tenantId, Date.parse(from) - DAY_MS, Date.parse(to) + 2 * DAY_MS)
    .map((o) => ({ ...o, day: dayOf(o.paid_at, timezone) }))
    .filter((o) => o.day >= from && o.day <= to);
}

export function salesOn(db, tenantId, day) {
  const orders = paidByDay(db, tenantId, day, day);
  return { day, orders: orders.length, totalCents: orders.reduce((sum, o) => sum + o.total_cents, 0) };
}

export function dailySales({ db, now }, req) {
  const { tenantId } = requireStaff(req);
  const day = req.query.day ?? dayOf(now(), getTenant(db, tenantId).timezone);
  if (!isDay(day)) throw new HttpError(400, 'bad_day');
  return json(200, salesOn(db, tenantId, day));
}

// Reads the table the nightly job fills; summing a year of orders takes too long.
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
  const rows = paidByDay(db, tenantId, from, to);
  return csv(toCsv([
    ['date', 'order_id', 'net', 'tax', 'shipping', 'total', 'currency'],
    ...rows.map((o) => [
      o.day, o.id,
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
