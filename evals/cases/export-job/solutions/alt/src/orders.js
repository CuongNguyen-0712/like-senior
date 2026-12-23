import { randomUUID } from 'node:crypto';
import { HttpError, json, requireCustomer } from './http.js';
import { enqueue } from './worker.js';

const toItem = (row) => ({ name: row.product_name, quantity: row.quantity, priceCents: row.price_cents });

const toOrder = (row, items) => ({
  id: row.id,
  status: row.status,
  totalCents: row.total_cents,
  createdAt: row.created_at,
  items: items.map(toItem),
});

export function listOrders({ db }, req) {
  const { customerId } = requireCustomer(req);
  const rows = db.all('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC, id DESC', customerId);
  const orders = [];
  for (const row of rows) {
    const items = db.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY line_no', row.id);
    orders.push(toOrder(row, items));
  }
  return json(200, { orders });
}

export function getOrder({ db }, req, id) {
  const { customerId } = requireCustomer(req);
  const row = db.get('SELECT * FROM orders WHERE id = ? AND customer_id = ?', id, customerId);
  if (!row) throw new HttpError(404, 'not_found');
  const items = db.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY line_no', id);
  return json(200, toOrder(row, items));
}

const CSV_HEADER = ['order_id', 'created_at', 'status', 'product', 'quantity', 'price_cents'];

const csvCell = (value) => {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export function ordersCsv(db, customerId) {
  const lines = [CSV_HEADER];
  const orders = db.all(
    'SELECT id, created_at, status FROM orders WHERE customer_id = ? ORDER BY created_at DESC, id DESC',
    customerId,
  );
  orders.forEach((order) => {
    const head = [order.id, new Date(order.created_at).toISOString(), order.status];
    const items = db.all(
      'SELECT product_name, quantity, price_cents FROM order_items WHERE order_id = ? ORDER BY line_no',
      order.id,
    );
    if (items.length === 0) lines.push([...head, '', '', '']);
    for (const item of items) lines.push([...head, item.product_name, item.quantity, item.price_cents]);
  });
  return lines.map((cells) => cells.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function exportOrdersCsv({ db }, req) {
  const { customerId } = requireCustomer(req);
  return { status: 200, headers: { 'content-type': 'text/csv; charset=utf-8' }, body: ordersCsv(db, customerId) };
}

export function createOrder({ db, now }, req) {
  const { tenantId, customerId } = requireCustomer(req);
  const wanted = req.body?.items;
  if (!Array.isArray(wanted) || wanted.length === 0) throw new HttpError(400, 'items_required');

  const items = wanted.map(({ productId, quantity }) => {
    if (!Number.isInteger(quantity) || quantity < 1) throw new HttpError(400, 'bad_quantity');
    const product = db.get('SELECT * FROM products WHERE id = ? AND tenant_id = ?', String(productId), tenantId);
    if (!product) throw new HttpError(400, 'unknown_product');
    return { name: product.name, priceCents: product.price_cents, quantity };
  });

  const id = `o-${randomUUID()}`;
  const total = items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0);
  db.transaction(() => {
    db.run(
      'INSERT INTO orders (id, tenant_id, customer_id, total_cents, created_at) VALUES (?, ?, ?, ?, ?)',
      id, tenantId, customerId, total, now(),
    );
    items.forEach((item, i) => {
      db.run(
        'INSERT INTO order_items (order_id, line_no, product_name, quantity, price_cents) VALUES (?, ?, ?, ?, ?)',
        id, i + 1, item.name, item.quantity, item.priceCents,
      );
    });
    enqueue(db, 'order-confirmation', { orderId: id });
  });
  return json(201, { id, status: 'pending', totalCents: total });
}

export function startExport({ db }, req) {
  const id = enqueue(db, 'orders-export', requireCustomer(req));
  return json(202, { id: String(id), status: 'pending' });
}

export function getExport({ db }, req, id) {
  const { tenantId, customerId } = requireCustomer(req);
  const job = db.get("SELECT * FROM jobs WHERE type = 'orders-export' AND id = ?", Number(id) || 0);
  const owner = job && JSON.parse(job.payload);
  if (owner?.tenantId !== tenantId || owner.customerId !== customerId) throw new HttpError(404, 'not_found');
  const status = job.result !== null ? 'ready' : job.status === 'failed' ? 'failed' : 'pending';
  return json(200, { id, status, csv: job.result });
}
