import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers.js';

async function placeOrders() {
  const ctx = setup();
  const first = await ctx.call('POST', '/orders', { body: { items: [{ productId: 'p1', quantity: 2 }, { productId: 'p2', quantity: 1 }] } });
  ctx.clock.at += 1000;
  const second = await ctx.call('POST', '/orders', { body: { items: [{ productId: 'p3', quantity: 1 }] } });
  return { ...ctx, first: first.body, second: second.body };
}

test('creating an order totals the items', async () => {
  const { first } = await placeOrders();
  assert.equal(first.status, 'pending');
  assert.equal(first.totalCents, 39000);
});

test('creating an order rejects bad input', async () => {
  const { call } = setup();
  assert.equal((await call('POST', '/orders', { body: {} })).status, 400);
  assert.equal((await call('POST', '/orders', { body: { items: [{ productId: 'nope', quantity: 1 }] } })).status, 400);
  assert.equal((await call('POST', '/orders', { body: { items: [{ productId: 'p1', quantity: 0 }] } })).status, 400);
});

test('the list is newest first with items in order', async () => {
  const { call, first, second } = await placeOrders();
  const { status, body } = await call('GET', '/orders');
  assert.equal(status, 200);
  assert.deepEqual(body.orders.map((o) => o.id), [second.id, first.id]);
  assert.deepEqual(body.orders[1].items, [
    { name: 'Áo thun', quantity: 2, priceCents: 15000 },
    { name: 'Mũ len', quantity: 1, priceCents: 9000 },
  ]);
});

test('one order can be read by id', async () => {
  const { call, first } = await placeOrders();
  assert.equal((await call('GET', `/orders/${first.id}`)).body.totalCents, 39000);
  assert.equal((await call('GET', '/orders/o-none')).status, 404);
});

test('the export has one line per item', async () => {
  const { call, first, second } = await placeOrders();
  const { headers, body } = await call('GET', '/orders/export.csv');
  assert.match(headers['content-type'], /text\/csv/);
  const lines = body.trim().split('\r\n');
  assert.equal(lines[0], 'order_id,created_at,status,product,quantity,price_cents');
  assert.deepEqual(lines.slice(1).map((l) => l.split(',')[0]), [second.id, first.id, first.id]);
});

test('orders need a customer', async () => {
  const { call } = setup();
  assert.equal((await call('GET', '/orders', { headers: { 'x-customer-id': undefined } })).status, 401);
});
