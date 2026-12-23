import { json, requireTenant } from './http.js';

export function searchProducts({ db }, req) {
  const tenantId = requireTenant(req);
  const q = req.query.q ?? '';
  const sort = req.query.sort ?? 'name';

  const direction = sort.startsWith('-') ? 'DESC' : 'ASC';
  const column = sort.replace(/^-/, '').replace('price', 'price_cents');
  const rows = db.all(
    `SELECT id, name, price_cents, created_at FROM products
     WHERE tenant_id = ? AND name LIKE ?
     ORDER BY ${column} ${direction}, id`,
    tenantId, `%${q}%`,
  );
  return json(200, {
    products: rows.map((r) => ({ id: r.id, name: r.name, priceCents: r.price_cents })),
  });
}
