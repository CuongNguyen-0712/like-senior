import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCustomer, setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);

async function start() {
  const ctx = setup();
  const add = async (city, country, headers) => ok(await ctx.call('POST', '/me/addresses', { body: { name: 'An', street: '5', city, country }, headers })).body.id;
  const [near, berlin] = [await add('Vinh', 'VN'), await add('Berlin', 'DE')];
  const { id } = await ctx.order();
  const change = (addressId, order = id, headers) => ctx.call('PUT', `/orders/${order}/address`, { body: { addressId }, headers });
  const get = async (order = id) => ok(await ctx.call('GET', `/orders/${order}`)).body;
  return { ...ctx, add, near, berlin, id, change, get };
}

test('an unpaid order gets the new address and its fee', async () => {
  const { pay, staff, id, berlin, change, get } = await start();
  // The goods were sold at the price and tax of that day.
  ok(await staff('PUT', '/staff/products/p1', { body: { priceCents: 16000 } }));
  ok(await staff('PUT', '/staff/settings', { body: { taxRate: 20 } }));
  ok(await change(berlin));
  const o = await get();
  assert.equal(o.shipTo.city, 'Berlin');
  assert.deepEqual([o.shippingCents, o.totalCents], [2000, 18500]);
  ok(await pay(id, '185.00'));
});

test('free shipping stays free', async () => {
  const { order, berlin, change, get } = await start();
  const { id } = await order([{ productId: 'p3', quantity: 3 }]);
  ok(await change(berlin, id));
  assert.deepEqual([(await get(id)).shippingCents, (await get(id)).totalCents], [0, 138600]);
});

test('a paid order can only move within its zone', async () => {
  const { pay, id, near, berlin, change, get } = await start();
  await pay(id);
  refused(await change(berlin));
  assert.deepEqual([(await get()).shipTo.city, (await get()).totalCents], ['Huế', 17000]);
  ok(await change(near));
  assert.deepEqual([(await get()).shipTo.city, (await get()).totalCents], ['Vinh', 17000]);
});

test('that rule is about the zone, also when shipping was free', async () => {
  const { order, pay, berlin, change, get } = await start();
  const { id } = await order([{ productId: 'p3', quantity: 3 }]);
  await pay(id);
  refused(await change(berlin, id));
  assert.equal((await get(id)).shipTo.city, 'Huế');
});

test('the systems of the shop hear about it, without personal data', async () => {
  const { db, id, berlin, change } = await start();
  ok(await change(berlin));
  const [event] = db.all("SELECT data FROM events WHERE type = 'order.updated'");
  assert.ok(event, 'an order.updated event');
  assert.deepEqual([JSON.parse(event.data).orderId, JSON.parse(event.data).totalCents], [id, 18500]);
  assert.doesNotMatch(event.data, /Berlin/);
});

test('not after shipping, not to the address of someone else', async () => {
  const { db, pay, staff, add, near, id, change, get } = await start();
  addCustomer(db, 't1', 'c2', 'binh@example.com');
  const foreign = await add('Paris', 'FR', { 'x-customer-id': 'c2' });
  refused(await change(foreign));
  assert.equal((await change(near, id, { 'x-customer-id': 'c2' })).status >= 400, true);
  assert.equal((await get()).shipTo.city, 'Huế');
  await pay(id);
  await staff('POST', `/staff/orders/${id}/ship`);
  refused(await change(near));
  assert.equal((await get()).shipTo.city, 'Huế');
});
