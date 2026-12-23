import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from '../spec/helpers.js';

const COUNT = 200;

// Orders sharing a created_at, lines stored out of order, orders without lines, text that needs quoting.
function seed(db) {
  const start = 1_750_000_000_000;
  const orders = [];
  for (let i = 0; i < COUNT; i++) {
    const order = { id: `o-${String((i * 37) % COUNT).padStart(3, '0')}`, status: ['pending', 'paid', 'shipped'][i % 3], at: start + Math.floor(i / 4) * 1000, items: [] };
    for (let line = 1; line <= i % 4; line++) order.items.push({ line, name: line === 2 ? `Áo "số ${i}", đỏ` : `Hàng ${i}-${line}`, quantity: line, price: 1000 * line + i });
    orders.push(order);
    db.run('INSERT INTO orders (id, tenant_id, customer_id, status, total_cents, created_at) VALUES (?, ?, ?, ?, ?, ?)', order.id, 't1', 'c1', order.status, i, order.at);
    order.total = i;
  }
  const lines = orders.flatMap((o) => o.items.map((item) => ({ ...item, order: o.id })));
  for (const l of lines.sort((a, b) => b.line - a.line || (a.order < b.order ? -1 : 1)))
    db.run('INSERT INTO order_items (order_id, line_no, product_name, quantity, price_cents) VALUES (?, ?, ?, ?, ?)', l.order, l.line, l.name, l.quantity, l.price);
  db.run("INSERT INTO orders (id, tenant_id, customer_id, total_cents, created_at) VALUES ('o-other', 't1', 'c2', 5, ?)", start);
  db.run("INSERT INTO order_items (order_id, line_no, product_name, quantity, price_cents) VALUES ('o-other', 1, 'Của khách khác', 1, 5)");
  return orders.sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));
}

async function measured(db, fn) {
  const before = db.queries;
  const result = await fn();
  return { result, queries: db.queries - before };
}

test('the list is unchanged and does not query per order', async () => {
  const { db, call } = setup();
  const expected = seed(db);
  const { result, queries } = await measured(db, () => call('GET', '/orders'));
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.orders, expected.map((o) => ({
    id: o.id, status: o.status, totalCents: o.total, createdAt: o.at,
    items: o.items.map((i) => ({ name: i.name, quantity: i.quantity, priceCents: i.price })),
  })));
  assert.ok(queries <= 10, `${queries} queries`);
});

test('the export is unchanged and does not query per order', async () => {
  const { db, call } = setup();
  const expected = seed(db);
  const { result, queries } = await measured(db, () => call('GET', '/orders/export.csv'));
  const cell = (v) => (/[",]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v));
  const lines = ['order_id,created_at,status,product,quantity,price_cents'];
  for (const o of expected) {
    const head = [o.id, new Date(o.at).toISOString(), o.status];
    if (!o.items.length) lines.push([...head, '', '', ''].join(','));
    for (const i of o.items) lines.push([...head, cell(i.name), i.quantity, i.price].join(','));
  }
  assert.equal(result.body, `${lines.join('\r\n')}\r\n`);
  assert.ok(queries <= 10, `${queries} queries`);
});

test('a customer without orders gets an empty history', async () => {
  const { call } = setup();
  assert.deepEqual((await call('GET', '/orders')).body, { orders: [] });
  assert.equal((await call('GET', '/orders/export.csv')).body, 'order_id,created_at,status,product,quantity,price_cents\r\n');
});
