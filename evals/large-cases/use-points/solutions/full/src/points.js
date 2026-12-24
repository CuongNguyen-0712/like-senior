import { HttpError, json, requireCustomer } from './http.js';

export const balanceOf = (db, tenantId, customerId) =>
  db.get('SELECT COALESCE(SUM(delta), 0) AS n FROM points WHERE tenant_id = ? AND customer_id = ?', tenantId, customerId).n;

// One point per whole currency unit spent on goods. The same order never counts twice.
export function awardForOrder({ db, now }, order) {
  const delta = Math.floor(order.subtotal_cents / 100);
  db.run(
    "INSERT OR IGNORE INTO points (tenant_id, customer_id, delta, reason, ref, created_at) VALUES (?, ?, ?, 'order', ?, ?)",
    order.tenant_id, order.customer_id, delta, order.id, now(),
  );
}

// Each point takes one cent off. Refuses what the customer does not have or the order does not cost.
export function applyPoints(db, { tenantId, customerId }, price, usePoints = 0) {
  if (!Number.isInteger(usePoints) || usePoints < 0) throw new HttpError(400, 'bad_usePoints');
  if (usePoints > balanceOf(db, tenantId, customerId)) throw new HttpError(409, 'not_enough_points');
  if (usePoints > price.totalCents) throw new HttpError(400, 'too_many_points');
  return { ...price, pointsUsed: usePoints, totalCents: price.totalCents - usePoints };
}

export function listPoints({ db }, req) {
  const { tenantId, customerId } = requireCustomer(req);
  const rows = db.all('SELECT * FROM points WHERE tenant_id = ? AND customer_id = ? ORDER BY id DESC', tenantId, customerId);
  return json(200, {
    balance: balanceOf(db, tenantId, customerId),
    entries: rows.map((r) => ({ delta: r.delta, reason: r.reason, ref: r.ref, at: r.created_at })),
  });
}
