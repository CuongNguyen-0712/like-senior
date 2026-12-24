import { HttpError, json, requireCustomer } from './http.js';
import { enqueue } from './queue.js';

export function notifyMe({ db }, req, productId) {
  const { tenantId, customerId } = requireCustomer(req);
  if (!db.get('SELECT 1 AS x FROM products WHERE id = ? AND tenant_id = ?', productId, tenantId)) throw new HttpError(404, 'not_found');
  db.run('INSERT OR IGNORE INTO stock_alerts (tenant_id, customer_id, product_id) VALUES (?, ?, ?)', tenantId, customerId, productId);
  return json(202, {});
}

// Call when goods arrive. One job for each customer, so a retry never writes to the others again.
export function alertWaiting(db, tenantId, sku) {
  const rows = db.all(
    `SELECT a.customer_id, p.id, p.name FROM stock_alerts a JOIN products p ON p.id = a.product_id
     WHERE p.tenant_id = ? AND p.sku = ?`,
    tenantId, sku,
  );
  for (const r of rows) {
    enqueue(db, 'back-in-stock', { tenantId, customerId: r.customer_id, name: r.name });
    db.run('DELETE FROM stock_alerts WHERE tenant_id = ? AND customer_id = ? AND product_id = ?', tenantId, r.customer_id, r.id);
  }
}
