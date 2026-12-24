import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);

const GIFT = { giftWrap: true };
const items = [{ productId: 'p1', quantity: 1 }]; // 150.00 + 15.00 tax + 5.00 shipping

async function start() {
  const ctx = setup();
  const set = async (giftWrapCents) => ok(await ctx.staff('PUT', '/staff/settings', { body: { giftWrapCents } }));
  await set(333);
  const quote = async (body) => ok(await ctx.call('POST', '/quote', { body: { items, ...body } })).body.totalCents;
  return { ...ctx, set, quote };
}

test('the fee is in the total, and the quote says the same', async () => {
  const { order, pay, quote } = await start();
  const wrapped = await order(items, { body: GIFT });
  assert.deepEqual([wrapped.taxCents, wrapped.totalCents], [1500, 17333]);
  assert.equal(await quote(GIFT), 17333);
  ok(await pay(wrapped.id, '173.33'));
});

test('without it nothing changes', async () => {
  const { order, quote } = await start();
  assert.equal((await order(items)).totalCents, 17000);
  assert.equal(await quote({}), 17000);
  assert.equal(await quote({ giftWrap: false }), 17000);
});

test('it does not count towards free shipping', async () => {
  const { set, order } = await start();
  await set(60000);
  assert.equal((await order([{ productId: 'p3', quantity: 1 }], { body: GIFT })).shippingCents, 500);
});

test('the invoice shows it, and keeps showing the same', async () => {
  const { call, set, order, pay } = await start();
  const { id } = await order(items, { body: GIFT });
  await pay(id);
  const invoice = async () => ok(await call('GET', `/orders/${id}/invoice`)).body;
  const first = await invoice();
  assert.equal(first.total, '173.33 USD');
  assert.match(JSON.stringify(first), /"3\.33 USD"/);
  await set(999);
  assert.deepEqual(await invoice(), first);
});

test('the warehouse can see which parcel to wrap', async () => {
  const { staff, clock, order, pay } = await start();
  const wrapped = await order(items, { body: GIFT });
  const plain = await order(items);
  for (const { id } of [wrapped, plain]) { await pay(id); clock.at += 1000; }
  const lines = ok(await staff('GET', '/staff/orders/picking.csv')).body.trim().split('\r\n');
  const about = ({ id }) => lines.filter((l) => l.includes(id)).map((l) => l.replace(id, '')).join();
  assert.notEqual(about(wrapped), about(plain));
});
