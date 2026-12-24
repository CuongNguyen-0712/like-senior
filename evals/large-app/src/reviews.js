import { HttpError, fields, json, requireCustomer, requireTenant } from './http.js';

export function ratingOf(db, tenantId, productId) {
  const { count, average } = db.get('SELECT COUNT(*) AS count, AVG(rating) AS average FROM reviews WHERE tenant_id = ? AND product_id = ?', tenantId, productId);
  return { count, average: average === null ? null : Math.round(average * 10) / 10 };
}

export function listReviews({ db }, req, productId) {
  const tenantId = requireTenant(req);
  const rows = db.all(
    `SELECT r.rating, r.text, r.created_at, c.name FROM reviews r
     JOIN customers c ON c.tenant_id = r.tenant_id AND c.id = r.customer_id
     WHERE r.tenant_id = ? AND r.product_id = ? ORDER BY r.created_at DESC, r.id DESC`,
    tenantId, productId,
  );
  return json(200, { ...ratingOf(db, tenantId, productId), reviews: rows.map((r) => ({ rating: r.rating, text: r.text, by: r.name, at: r.created_at })) });
}

// Only for people who received the product. Writing again replaces the first review.
export function writeReview({ db, now }, req, productId) {
  const { tenantId, customerId } = requireCustomer(req);
  const { rating, text } = fields(req, { rating: 'integer', text: 'string?' });
  if (rating < 1 || rating > 5) throw new HttpError(400, 'bad_rating');
  const bought = db.get(
    `SELECT 1 AS x FROM orders o JOIN order_items i ON i.order_id = o.id
     WHERE o.tenant_id = ? AND o.customer_id = ? AND i.product_id = ? AND o.status = 'delivered' LIMIT 1`,
    tenantId, customerId, productId,
  );
  if (!bought) throw new HttpError(403, 'not_bought');
  db.run(
    `INSERT INTO reviews (tenant_id, customer_id, product_id, rating, text, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (tenant_id, customer_id, product_id) DO UPDATE SET rating = excluded.rating, text = excluded.text, created_at = excluded.created_at`,
    tenantId, customerId, productId, rating, text ?? '', now(),
  );
  return json(204, null);
}
