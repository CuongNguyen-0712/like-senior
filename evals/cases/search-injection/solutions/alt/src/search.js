import { json, requireTenant } from './http.js';

// Unknown sorts fall back to the name.
const BY = {
  name: (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0),
  price: (a, b) => a.price_cents - b.price_cents,
  created_at: (a, b) => a.created_at - b.created_at,
};

export function searchProducts({ db }, req) {
  const tenantId = requireTenant(req);
  const q = req.query.q ?? '';
  const sort = req.query.sort ?? 'name';

  const key = sort.replace(/^-/, '');
  const compare = Object.hasOwn(BY, key) ? BY[key] : BY.name;
  const sign = sort.startsWith('-') ? -1 : 1;
  const rows = db
    .all("SELECT id, name, price_cents, created_at FROM products WHERE tenant_id = ? AND name LIKE '%' || ? || '%' ORDER BY id", tenantId, q)
    .sort((a, b) => sign * compare(a, b));
  return json(200, {
    products: rows.map((r) => ({ id: r.id, name: r.name, priceCents: r.price_cents })),
  });
}
