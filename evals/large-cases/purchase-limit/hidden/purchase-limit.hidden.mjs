import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCustomer, setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);

async function start(max = 3) {
  const ctx = setup();
  addCustomer(ctx.db, 't1', 'c2', 'binh@example.com');
  ok(await ctx.staff('PUT', '/staff/products/p1', { body: { maxPerCustomer: max } }));
  const buy = (quantities, headers) => ctx.call('POST', '/orders', { body: { items: quantities.map((quantity) => ({ productId: 'p1', quantity })) }, headers });
  return { ...ctx, buy };
}

test('one order cannot go over, however it is written', async () => {
  const { buy } = await start();
  refused(await buy([4]));
  refused(await buy([2, 2]));
  ok(await buy([3]));
});

test('earlier orders count, for that customer only', async () => {
  const { pay, staff, buy } = await start();
  const { id } = ok(await buy([2])).body;
  refused(await buy([2]));
  await pay(id);
  ok(await staff('POST', `/staff/orders/${id}/ship`));
  refused(await buy([2]));
  ok(await buy([1]));
  ok(await buy([3], { 'x-customer-id': 'c2' }));
});

test('buying the same again is buying too', async () => {
  const { call, buy } = await start();
  const { id } = ok(await buy([2])).body;
  refused(await call('POST', `/orders/${id}/reorder`));
});

test('a cancelled order gives the allowance back', async () => {
  const { call, buy } = await start();
  const { id } = ok(await buy([3])).body;
  ok(await call('POST', `/orders/${id}/cancel`));
  ok(await buy([3]));
});

test('it can be set when creating, survives other edits, and other products have none', async () => {
  const { call, staff, buy, order } = await start();
  ok(await staff('PUT', '/staff/products/p1', { body: { priceCents: 100 } }));
  refused(await buy([4]));
  assert.ok((await order([{ productId: 'p2', quantity: 50 }])).id);
  const made = ok(await staff('POST', '/staff/products', { body: { sku: 'S9', name: 'Khăn', priceCents: 700, maxPerCustomer: 1 } })).body;
  await staff('POST', '/staff/stock/restock', { body: { sku: 'S9', quantity: 9 } });
  refused(await call('POST', '/orders', { body: { items: [{ productId: made.id, quantity: 2 }] } }));
});
