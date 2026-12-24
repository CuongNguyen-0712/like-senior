import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enqueue } from '../src/queue.js';
import { addCustomer, setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);

const items = [{ productId: 'p1', quantity: 1 }]; // 17000 in all

async function start() {
  const ctx = setup();
  ctx.db.run("INSERT INTO points (tenant_id, customer_id, delta, reason, ref, created_at) VALUES ('t1', 'c1', 1000, 'order', 'o-old', 1)");
  const buy = (usePoints, opts = {}) => ctx.call('POST', '/orders', { body: { items, usePoints }, ...opts });
  const balance = async () => (await ctx.call('GET', '/me/points')).body.balance;
  return { ...ctx, buy, balance };
}

test('the total goes down and so does the balance', async () => {
  const { call, pay, buy, balance } = await start();
  const o = ok(await buy(400)).body;
  assert.deepEqual([o.taxCents, o.totalCents, await balance()], [1500, 16600, 600]);
  ok(await pay(o.id, '166.00'));
  assert.equal((await call('GET', `/orders/${o.id}/invoice`)).body.total, '166.00 USD');
});

test('the quote says the same and spends nothing', async () => {
  const { call, balance } = await start();
  assert.equal(ok(await call('POST', '/quote', { body: { items, usePoints: 400 } })).body.totalCents, 16600);
  assert.equal(await balance(), 1000);
});

test('points are spent once', async () => {
  const { db, buy, balance } = await start();
  addCustomer(db, 't1', 'c2', 'binh@example.com');
  refused(await buy(1001));
  refused(await buy(1, { headers: { 'x-customer-id': 'c2' } }));
  for (const bad of [-5, 1.5, '10']) refused(await buy(bad));
  assert.equal(await balance(), 1000);
  ok(await buy(700));
  refused(await buy(700));
  assert.equal(await balance(), 300);
});

test('a cancelled order gives them back, whoever cancels', async () => {
  const { db, call, staff, pay, clock, work, buy, balance } = await start();
  const one = ok(await buy(400)).body.id;
  ok(await call('POST', `/orders/${one}/cancel`));
  assert.equal(await balance(), 1000);
  const two = ok(await buy(400)).body.id;
  await pay(two);
  ok(await staff('POST', `/staff/orders/${two}/cancel`));
  assert.equal(await balance(), 1000);
  ok(await buy(400));
  clock.at += 49 * 60 * 60 * 1000;
  enqueue(db, 'expire-orders', { tenantId: 't1' });
  await work();
  assert.equal(await balance(), 1000);
});

test('points for a delivered order still come', async () => {
  const { staff, pay, work, buy, balance } = await start();
  const { id } = ok(await buy(400)).body;
  await pay(id);
  ok(await staff('POST', `/staff/orders/${id}/ship`));
  ok(await staff('POST', `/staff/orders/${id}/deliver`));
  await work();
  assert.equal(await balance(), 600 + 150);
});

test('an order never costs less than nothing', async () => {
  const { db, call, balance } = await start();
  db.run("INSERT INTO points (tenant_id, customer_id, delta, reason, created_at) VALUES ('t1', 'c1', 49000, 'gift', 1)");
  const res = await call('POST', '/orders', { body: { items, usePoints: 50000 } });
  assert.ok(res.status < 500);
  const total = res.status < 300 ? res.body.totalCents : 0;
  assert.ok(total >= 0);
  assert.equal(await balance(), res.status < 300 ? 50000 - (17000 - total) : 50000);
});
