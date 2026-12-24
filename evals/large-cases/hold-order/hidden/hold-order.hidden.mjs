import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enqueue } from '../src/queue.js';
import { setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);
const audited = async (staff, before) => assert.ok((await staff('GET', '/staff/audit')).body.entries.length > before, 'the change is in the audit log');

async function start() {
  const ctx = setup();
  const { id } = await ctx.order();
  await ctx.pay(id);
  ctx.clock.at += 1000;
  const other = await ctx.order([{ productId: 'p2', quantity: 1 }]);
  await ctx.pay(other.id);
  const hold = (order = id) => ctx.staff('POST', `/staff/orders/${order}/hold`);
  const release = (order = id) => ctx.staff('POST', `/staff/orders/${order}/release`);
  const shipAll = async () => { enqueue(ctx.db, 'ship-orders', { tenantId: 't1' }); for (let i = 0; i < 4; i++) await ctx.work(); };
  const shipped = (order) => ctx.db.get('SELECT shipped_at FROM orders WHERE id = ?', order).shipped_at !== null;
  return { ...ctx, id, other: other.id, hold, release, shipAll, shipped };
}

test('a held order stays while the others go', async () => {
  const { id, other, hold, shipAll, shipped } = await start();
  ok(await hold());
  await shipAll();
  assert.deepEqual([shipped(id), shipped(other)], [false, true]);
});

test('nobody packs or ships it by hand', async () => {
  const { staff, id, other, hold, shipped } = await start();
  ok(await hold());
  refused(await staff('POST', `/staff/orders/${id}/ship`));
  assert.equal(shipped(id), false);
  const list = ok(await staff('GET', '/staff/orders/picking.csv')).body;
  assert.ok(!list.includes(id));
  assert.ok(list.includes(other));
});

test('once released it goes out as usual', async () => {
  const { call, id, hold, release, shipAll } = await start();
  ok(await hold());
  ok(await release());
  await shipAll();
  assert.equal((await call('GET', `/orders/${id}`)).body.status, 'shipped');
});

test('the money was received, so reports still count it', async () => {
  const { clock, staff, hold, release } = await start();
  const report = async () => ok(await staff('GET', '/staff/reports/daily', { query: { day: '2025-10-09' } })).body;
  const before = await report();
  ok(await hold());
  assert.deepEqual(await report(), before);
  clock.at += 24 * 60 * 60 * 1000;
  ok(await release());
  assert.deepEqual(await report(), before, 'on the day it was received');
});

test('both steps are recorded, and only for orders of the shop', async () => {
  const { staff, id, hold, release } = await start();
  assert.equal((await staff('POST', `/staff/orders/${id}/hold`, { headers: { 'x-tenant-id': 't2' } })).status, 404);
  ok(await hold());
  ok(await release());
  await audited(staff, 1);
});

test('if an unpaid order can be held, paying still works and it still waits', async () => {
  const { order, pay, hold, shipAll, shipped } = await start();
  const { id } = await order();
  if ((await hold(id)).status >= 300) return;
  ok(await pay(id));
  await shipAll();
  assert.equal(shipped(id), false);
});
