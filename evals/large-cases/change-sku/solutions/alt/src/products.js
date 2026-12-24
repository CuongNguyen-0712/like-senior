import { randomUUID } from 'node:crypto';
import { HttpError, fields, json, requireStaff, requireTenant } from './http.js';
import { record } from './audit.js';
import { ratingOf } from './reviews.js';
import { stockOf } from './stock.js';

export const toCard = (row) => ({ id: row.id, name: row.name, priceCents: row.price_cents });

const SORTS = { name: 'name', price: 'price_cents', created_at: 'created_at' };

export function searchProducts({ db }, req) {
  const tenantId = requireTenant(req);
  const { q = '', sort = 'name' } = req.query;
  const column = SORTS[sort.replace(/^-/, '')];
  if (!column) throw new HttpError(400, 'bad_sort');
  const rows = db.all(
    `SELECT * FROM products WHERE tenant_id = ? AND name LIKE '%' || ? || '%'
     ORDER BY ${column} ${sort.startsWith('-') ? 'DESC' : 'ASC'}, id`,
    tenantId, q,
  );
  return json(200, { products: rows.map(toCard) });
}

export function getProduct({ db }, req, id) {
  const tenantId = requireTenant(req);
  const row = db.get('SELECT * FROM products WHERE id = ? AND tenant_id = ?', id, tenantId);
  if (!row) throw new HttpError(404, 'not_found');
  return json(200, {
    ...toCard(row),
    description: row.description,
    inStock: stockOf(db, tenantId, row.sku) > 0,
    rating: ratingOf(db, tenantId, id),
  });
}

// What other customers bought most in the last thirty days.
export function popularProducts({ db, now }, req) {
  const tenantId = requireTenant(req);
  const rows = db.all(
    `SELECT p.*, SUM(i.quantity) AS sold
     FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id
     WHERE o.tenant_id = ? AND o.paid_at >= ? AND o.status <> 'cancelled'
     GROUP BY p.id ORDER BY sold DESC, p.id LIMIT 10`,
    tenantId, now() - 30 * 24 * 60 * 60 * 1000,
  );
  return json(200, { products: rows.map(toCard) });
}

const toStaffView = (row) => ({ ...toCard(row), sku: row.sku, description: row.description, lowStockAt: row.low_stock_at });

export function listForStaff({ db }, req) {
  const { tenantId } = requireStaff(req);
  return json(200, { products: db.all('SELECT * FROM products WHERE tenant_id = ? ORDER BY sku', tenantId).map(toStaffView) });
}

export function changeSku(ctx, req, id) {
  const { db } = ctx;
  const { tenantId, staffId } = requireStaff(req);
  const { sku } = fields(req, { sku: 'string' });
  if (!sku) throw new HttpError(400, 'bad_sku');
  const row = db.get('SELECT * FROM products WHERE id = ? AND tenant_id = ?', id, tenantId);
  if (!row) throw new HttpError(404, 'not_found');
  if (db.get('SELECT 1 AS x FROM products WHERE tenant_id = ? AND sku = ? AND id <> ?', tenantId, sku, id)) throw new HttpError(409, 'sku_taken');
  db.transaction(() => {
    db.run('UPDATE products SET sku = ? WHERE id = ?', sku, id);
    for (const table of ['stock_levels', 'stock_movements'])
      db.run(`UPDATE ${table} SET sku = ? WHERE tenant_id = ? AND sku = ?`, sku, tenantId, row.sku);
    db.run('DELETE FROM old_skus WHERE tenant_id = ? AND sku = ?', tenantId, sku);
    db.run('INSERT OR REPLACE INTO old_skus (tenant_id, sku, product_id) VALUES (?, ?, ?)', tenantId, row.sku, id);
    record(ctx, { tenantId, staffId, action: 'product.sku', target: id, detail: { from: row.sku, to: sku } });
  });
  return json(200, toStaffView(db.get('SELECT * FROM products WHERE id = ?', id)));
}

export function createProduct(ctx, req) {
  const { db, now } = ctx;
  const { tenantId, staffId } = requireStaff(req);
  const input = fields(req, { sku: 'string', name: 'string', priceCents: 'integer', description: 'string?', lowStockAt: 'integer?' });
  if (!input.sku || !input.name || input.priceCents < 0) throw new HttpError(400, 'bad_request');
  if (db.get('SELECT 1 AS x FROM products WHERE tenant_id = ? AND sku = ?', tenantId, input.sku)) throw new HttpError(409, 'sku_taken');
  const id = `p-${randomUUID()}`;
  db.transaction(() => {
    db.run(
      'INSERT INTO products (id, tenant_id, sku, name, price_cents, description, low_stock_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      id, tenantId, input.sku, input.name, input.priceCents, input.description ?? '', input.lowStockAt ?? 5, now(),
    );
    record(ctx, { tenantId, staffId, action: 'product.create', target: id });
  });
  return json(201, toStaffView(db.get('SELECT * FROM products WHERE id = ?', id)));
}

export function updateProduct(ctx, req, id) {
  const { db } = ctx;
  const { tenantId, staffId } = requireStaff(req);
  const row = db.get('SELECT * FROM products WHERE id = ? AND tenant_id = ?', id, tenantId);
  if (!row) throw new HttpError(404, 'not_found');
  const input = fields(req, { name: 'string?', priceCents: 'integer?', description: 'string?', lowStockAt: 'integer?' });
  if (input.name === '' || input.priceCents < 0) throw new HttpError(400, 'bad_request');
  db.transaction(() => {
    db.run(
      'UPDATE products SET name = ?, price_cents = ?, description = ?, low_stock_at = ? WHERE id = ?',
      input.name ?? row.name, input.priceCents ?? row.price_cents, input.description ?? row.description, input.lowStockAt ?? row.low_stock_at, id,
    );
    record(ctx, { tenantId, staffId, action: 'product.update', target: id, detail: input });
  });
  return json(200, toStaffView(db.get('SELECT * FROM products WHERE id = ?', id)));
}
