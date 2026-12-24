import { json, requireCustomer } from './http.js';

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

// The order was not delivered after all. Without the row it can be awarded again later.
export function takeBackForOrder({ db }, order) {
  db.run("DELETE FROM points WHERE reason = 'order' AND ref = ? AND tenant_id = ?", order.id, order.tenant_id);
}

export function listPoints({ db }, req) {
  const { tenantId, customerId } = requireCustomer(req);
  const rows = db.all('SELECT * FROM points WHERE tenant_id = ? AND customer_id = ? ORDER BY id DESC', tenantId, customerId);
  return json(200, {
    balance: balanceOf(db, tenantId, customerId),
    entries: rows.map((r) => ({ delta: r.delta, reason: r.reason, ref: r.ref, at: r.created_at })),
  });
}
