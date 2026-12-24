import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enqueue } from '../src/queue.js';
import { setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);
const audited = async (staff, before) => assert.ok((await staff('GET', '/staff/audit')).body.entries.length > before, 'the change is in the audit log');
const eventsOf = (db, id) => db.all('SELECT * FROM events').filter((e) => JSON.parse(e.data).orderId === id).length;

const HOUR = 60 * 60 * 1000;

async function start() {
  const ctx = setup();
  const { id } = await ctx.order([{ productId: 'p1', quantity: 2 }, { productId: 'p2', quantity: 1 }]);
  const expire = async () => { enqueue(ctx.db, 'expire-orders', { tenantId: 't1' }); await ctx.work(); };
  ctx.clock.at += 49 * HOUR;
  await expire();
  const restore = (opts) => ctx.staff('POST', `/staff/orders/${id}/restore`, opts);
  const get = async () => (await ctx.call('GET', `/orders/${id}`)).body;
  assert.equal((await get()).status, 'cancelled');
  const stock = async (sku) => (await ctx.staff('GET', `/staff/stock/${sku}/movements`)).body;
  return { ...ctx, id, expire, restore, get, stock };
}

test('the customer can pay it again, for the same amount', async () => {
  const { staff, db, pay, id, restore, get } = await start();
  const { totalCents } = await get();
  await staff('PUT', '/staff/products/p1', { body: { priceCents: 1 } });
  const before = eventsOf(db, id);
  ok(await restore());
  assert.deepEqual([(await get()).status, (await get()).totalCents], ['pending', totalCents]);
  assert.ok(eventsOf(db, id) > before, 'the systems of the shop hear about it');
  ok(await pay(id));
  assert.equal((await get()).status, 'paid');
});

test('it is still open an hour later', async () => {
  const { clock, expire, restore, get } = await start();
  ok(await restore());
  clock.at += HOUR;
  await expire();
  assert.equal((await get()).status, 'pending');
});

test('the goods are set aside again', async () => {
  const { restore, stock } = await start();
  ok(await restore());
  for (const [sku, left] of [['SKU-p1', 98], ['SKU-p2', 99]]) {
    const { quantity, movements } = await stock(sku);
    assert.equal(quantity, left);
    assert.equal(movements.reduce((sum, m) => sum + m.delta, 0), left);
  }
});

test('not when the goods are gone', async () => {
  const { staff, restore, get, stock } = await start();
  await staff('POST', '/staff/stock/count', { body: { csv: 'SKU-p2,0' } });
  refused(await restore());
  assert.equal((await get()).status, 'cancelled');
  assert.equal((await stock('SKU-p1')).quantity, 100);
});

test('only for cancelled orders of the shop, and recorded', async () => {
  const { staff, order, restore } = await start();
  const open = await order();
  refused(await staff('POST', `/staff/orders/${open.id}/restore`));
  assert.equal((await restore({ headers: { 'x-tenant-id': 't2' } })).status, 404);
  ok(await restore());
  refused(await restore());
  await audited(staff, 0);
});
