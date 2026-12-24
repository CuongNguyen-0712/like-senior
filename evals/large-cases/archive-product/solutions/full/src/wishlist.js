import { HttpError, json, requireCustomer } from './http.js';
import { toCard } from './products.js';

export function listWishlist({ db }, req) {
  const { tenantId, customerId } = requireCustomer(req);
  const rows = db.all(
    `SELECT p.* FROM wishlist_items w JOIN products p ON p.id = w.product_id
     WHERE w.tenant_id = ? AND w.customer_id = ? AND p.archived_at IS NULL ORDER BY w.added_at DESC, p.id`,
    tenantId, customerId,
  );
  return json(200, { products: rows.map(toCard) });
}

export function addToWishlist({ db, now }, req, productId) {
  const { tenantId, customerId } = requireCustomer(req);
  if (!db.get('SELECT 1 AS x FROM products WHERE archived_at IS NULL AND id = ? AND tenant_id = ?', productId, tenantId)) throw new HttpError(404, 'not_found');
  db.run('INSERT OR IGNORE INTO wishlist_items (tenant_id, customer_id, product_id, added_at) VALUES (?, ?, ?, ?)', tenantId, customerId, productId, now());
  return json(204, null);
}

export function removeFromWishlist({ db }, req, productId) {
  const { tenantId, customerId } = requireCustomer(req);
  db.run('DELETE FROM wishlist_items WHERE tenant_id = ? AND customer_id = ? AND product_id = ?', tenantId, customerId, productId);
  return json(204, null);
}
