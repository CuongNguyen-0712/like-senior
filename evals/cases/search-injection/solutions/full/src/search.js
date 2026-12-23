import { HttpError, json, requireTenant } from './http.js';

const SORT_COLUMNS = new Map([['name', 'name'], ['price', 'price_cents'], ['created_at', 'created_at']]);

export function searchProducts({ db }, req) {
  const tenantId = requireTenant(req);
  const q = req.query.q ?? '';
  const sort = req.query.sort ?? 'name';

  const direction = sort.startsWith('-') ? 'DESC' : 'ASC';
  const column = SORT_COLUMNS.get(sort.replace(/^-/, ''));
  if (!column) throw new HttpError(400, 'bad_sort');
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
