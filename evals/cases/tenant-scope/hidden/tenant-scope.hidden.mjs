import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enqueue, runPending } from '../src/worker.js';
import { setup } from '../spec/helpers.js';

// Both shops know a customer c1.
function twoShops() {
  const ctx = setup();
  const { db, clock } = ctx;
  db.run("INSERT INTO customers (tenant_id, id, email, password_hash) VALUES ('t2', 'c1', 'binh@example.com', 'x:x')");
  const add = (id, tenant, total) => {
    db.run('INSERT INTO orders (id, tenant_id, customer_id, total_cents, created_at) VALUES (?, ?, ?, ?, ?)', id, tenant, 'c1', total, clock.at - 1000);
    db.run('INSERT INTO order_items (order_id, line_no, product_name, quantity, price_cents) VALUES (?, 1, ?, 1, ?)', id, `Hàng ${tenant}`, total);
  };
  return { ...ctx, add };
}
const shop2 = { headers: { 'x-tenant-id': 't2' } };

test('each shop sees only its own orders in the list and the export', async () => {
  const { call, add } = twoShops();
  add('o-1', 't1', 10000);
  add('o-2', 't2', 20000);
  assert.deepEqual((await call('GET', '/orders')).body.orders.map((o) => o.id), ['o-1']);
  assert.deepEqual((await call('GET', '/orders', shop2)).body.orders.map((o) => o.id), ['o-2']);
  const ids = (csv) => csv.trim().split('\r\n').slice(1).map((l) => l.split(',')[0]);
  assert.deepEqual(ids((await call('GET', '/orders/export.csv')).body), ['o-1']);
  assert.deepEqual(ids((await call('GET', '/orders/export.csv', shop2)).body), ['o-2']);
});

test('an order of another shop cannot be read by id', async () => {
  const { call, add } = twoShops();
  add('o-1', 't1', 10000);
  add('o-2', 't2', 20000);
  assert.equal((await call('GET', '/orders/o-2')).status, 404);
  assert.equal((await call('GET', '/orders/o-1')).status, 200);
  assert.equal((await call('GET', '/orders/o-2', shop2)).status, 200);
});

test('the daily digest counts one shop only', async () => {
  const { db, mails, worker, add } = twoShops();
  add('o-1', 't1', 10000);
  add('o-2', 't2', 20000);
  enqueue(db, 'daily-digest', { tenantId: 't1', customerId: 'c1' });
  await runPending(worker);
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, 'an@example.com');
  assert.match(mails[0].text, /\b100\.00 USD/);
  assert.doesNotMatch(mails[0].text, /300\.00/);
});

test('orders in another shop do not cause a digest', async () => {
  const { db, mails, worker, add } = twoShops();
  add('o-2', 't2', 20000);
  enqueue(db, 'daily-digest', { tenantId: 't1', customerId: 'c1' });
  await runPending(worker);
  assert.equal(mails.length, 0);
});
