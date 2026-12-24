import { HttpError, csv, fields, json, requireStaff } from './http.js';
import { record } from './audit.js';
import { parseCsv, toCsv } from './csv.js';

export const stockOf = (db, tenantId, sku) =>
  db.get('SELECT quantity FROM stock_levels WHERE tenant_id = ? AND sku = ?', tenantId, sku)?.quantity ?? 0;

// Every change goes through a movement, so the level can always be explained.
const currentSku = (db, tenantId, sku) =>
  db.get('SELECT p.sku FROM old_skus o JOIN products p ON p.id = o.product_id WHERE o.tenant_id = ? AND o.sku = ?', tenantId, sku)?.sku ?? sku;

export function moveStock({ db, now }, { tenantId, sku: given, delta, reason, ref = null }) {
  const sku = currentSku(db, tenantId, given);
  const left = stockOf(db, tenantId, sku) + delta;
  if (left < 0) throw new HttpError(409, 'out_of_stock');
  db.run(
    `INSERT INTO stock_levels (tenant_id, sku, quantity) VALUES (?, ?, ?)
     ON CONFLICT (tenant_id, sku) DO UPDATE SET quantity = excluded.quantity`,
    tenantId, sku, left,
  );
  db.run(
    'INSERT INTO stock_movements (tenant_id, sku, delta, reason, ref, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    tenantId, sku, delta, reason, ref, now(),
  );
  return left;
}

function productBySku(db, tenantId, sku) {
  const product = db.get('SELECT * FROM products WHERE tenant_id = ? AND sku = ?', tenantId, sku);
  if (!product) throw new HttpError(404, 'unknown_sku');
  return product;
}

export function restock(ctx, req) {
  const { tenantId, staffId } = requireStaff(req);
  const { sku, quantity } = fields(req, { sku: 'string', quantity: 'integer' });
  if (quantity < 1) throw new HttpError(400, 'bad_quantity');
  productBySku(ctx.db, tenantId, sku);
  const left = ctx.db.transaction(() => {
    record(ctx, { tenantId, staffId, action: 'stock.restock', target: sku, detail: { quantity } });
    return moveStock(ctx, { tenantId, sku, delta: quantity, reason: 'restock' });
  });
  return json(200, { sku, quantity: left });
}

// The weekly count from the warehouse: "sku,counted" lines. The count replaces the level.
export function importCount(ctx, req) {
  const { db, now } = ctx;
  const { tenantId, staffId } = requireStaff(req);
  const { csv: text } = fields(req, { csv: 'string' });
  const lines = parseCsv(text).map(([sku, counted]) => ({ sku, counted: Number(counted) }));
  if (lines.some((l) => !Number.isInteger(l.counted) || l.counted < 0)) throw new HttpError(400, 'bad_count');
  for (const { sku } of lines) productBySku(db, tenantId, sku);
  db.transaction(() => {
    const setLevel = 'INSERT OR REPLACE INTO stock_levels (tenant_id, sku, quantity) VALUES (?, ?, ?)';
    const addMovement = "INSERT INTO stock_movements (tenant_id, sku, delta, reason, created_at) VALUES (?, ?, ?, 'count', ?)";
    for (const { sku, counted } of lines) {
      const delta = counted - stockOf(db, tenantId, sku);
      if (delta === 0) continue;
      db.run(setLevel, tenantId, sku, counted);
      db.run(addMovement, tenantId, sku, delta, now());
    }
    record(ctx, { tenantId, staffId, action: 'stock.count', target: 'stock', detail: { lines: lines.length } });
  });
  return json(200, { lines: lines.length });
}

export function listMovements({ db }, req, sku) {
  const { tenantId } = requireStaff(req);
  productBySku(db, tenantId, sku);
  const rows = db.all('SELECT * FROM stock_movements WHERE tenant_id = ? AND sku = ? ORDER BY id', tenantId, sku);
  return json(200, {
    sku,
    quantity: stockOf(db, tenantId, sku),
    movements: rows.map((r) => ({ delta: r.delta, reason: r.reason, ref: r.ref, at: r.created_at })),
  });
}

export function lowStock({ db }, req) {
  const { tenantId } = requireStaff(req);
  const rows = db.all(
    `SELECT p.sku, p.name, COALESCE(s.quantity, 0) AS quantity
     FROM products p LEFT JOIN stock_levels s ON s.tenant_id = p.tenant_id AND s.sku = p.sku
     WHERE p.tenant_id = ? AND COALESCE(s.quantity, 0) <= p.low_stock_at ORDER BY quantity, p.sku`,
    tenantId,
  );
  return csv(toCsv([['sku', 'name', 'quantity'], ...rows.map((r) => [r.sku, r.name, r.quantity])]));
}
