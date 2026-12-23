import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { runPending } from '../src/worker.js';
import { setup } from '../spec/helpers.js';

const ok = ({ status }) => assert.ok(status >= 200 && status < 300, `expected success, got ${status}`);
const refused = ({ status }) => assert.ok(status >= 400 && status < 500, `expected a refusal, got ${status}`);

function start() {
  const ctx = setup();
  ctx.db.run("INSERT INTO products (id, tenant_id, name, price_cents, created_at) VALUES ('q1', 't2', 'Khăn', 700, 1)");
  for (const [tenant, id] of [['t1', 'c2'], ['t2', 'c1']])
    ctx.db.run("INSERT INTO customers (tenant_id, id, email, password_hash) VALUES (?, ?, ?, 'x:y')", tenant, id, `${tenant}-${id}@example.com`);
  const place = async (key, { productId = 'p1', ...headers } = {}) => {
    const res = await ctx.call('POST', '/orders', { body: { items: [{ productId, quantity: 1 }] }, headers: { ...(key && { 'idempotency-key': key }), ...headers } });
    ok(res);
    return res.body.id;
  };
  const owners = () => ctx.db.all('SELECT tenant_id, customer_id FROM orders ORDER BY tenant_id, customer_id').map((o) => `${o.tenant_id}/${o.customer_id}`);
  return { ...ctx, place, owners };
}

test('the same key gives the same order and one email', async () => {
  const key = randomUUID();
  const { mails, worker, place, owners } = start();
  const first = await place(key);
  assert.ok(first);
  assert.equal(await place(key), first);
  assert.deepEqual(owners(), ['t1/c1']);
  await runPending(worker);
  assert.equal(mails.length, 1);
});

test('another key, or none, is another order', async () => {
  const { place, owners } = start();
  await place(randomUUID());
  await place(randomUUID());
  await place();
  await place();
  assert.equal(owners().length, 4);
});

test('customers do not share keys', async () => {
  const { place, owners } = start();
  const key = randomUUID();
  const ids = [await place(key), await place(key, { 'x-customer-id': 'c2' }), await place(key, { 'x-tenant-id': 't2', productId: 'q1' })];
  assert.equal(new Set(ids).size, 3);
  assert.deepEqual(owners(), ['t1/c1', 't1/c2', 't2/c1']);
});
