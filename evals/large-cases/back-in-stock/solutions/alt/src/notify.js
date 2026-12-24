import { HttpError, json, requireCustomer } from './http.js';

export function notifyMe({ db }, req, productId) {
  const { tenantId, customerId } = requireCustomer(req);
  if (!db.get('SELECT 1 AS x FROM products WHERE id = ? AND tenant_id = ?', productId, tenantId)) throw new HttpError(404, 'not_found');
  db.run('INSERT OR IGNORE INTO stock_alerts (tenant_id, customer_id, product_id) VALUES (?, ?, ?)', tenantId, customerId, productId);
  return json(202, {});
}
