import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers.js';

test('an order adds tax and shipping, and takes stock', async () => {
  const { call, order, staff } = setup();
  const o = await order([{ productId: 'p1', quantity: 2 }, { productId: 'p2', quantity: 1 }]);
  assert.deepEqual([o.status, o.subtotalCents, o.taxCents, o.shippingCents, o.totalCents], ['pending', 39000, 3900, 500, 43400]);
  assert.equal(o.shipTo.city, 'Huế');
  assert.equal((await staff('GET', '/staff/stock/SKU-p1/movements')).body.quantity, 98);
  const quoted = (await call('POST', '/quote', { body: { items: [{ productId: 'p3', quantity: 3 }] } })).body;
  assert.deepEqual([quoted.shippingCents, quoted.totalCents], [0, 138600]);
});

test('bad orders are rejected', async () => {
  const { call } = setup();
  const status = async (items) => (await call('POST', '/orders', { body: { items } })).status;
  assert.equal(await status(undefined), 400);
  assert.equal(await status([{ productId: 'nope', quantity: 1 }]), 400);
  assert.equal(await status([{ productId: 'p1', quantity: 0 }]), 400);
  assert.equal(await status([{ productId: 'p1', quantity: 101 }]), 409);
});

test('the history and the export are newest first', async () => {
  const { call, clock, order } = setup();
  const first = await order([{ productId: 'p1', quantity: 2 }, { productId: 'p2', quantity: 1 }]);
  clock.at += 1000;
  const second = await order();
  const { body } = await call('GET', '/orders');
  assert.deepEqual(body.orders.map((o) => o.id), [second.id, first.id]);
  assert.deepEqual(body.orders[1].items.map((i) => i.name), ['Áo thun', 'Mũ len']);
  const lines = (await call('GET', '/orders/export.csv')).body.trim().split('\r\n');
  assert.equal(lines[0], 'order_id,created_at,status,product,quantity,price_cents');
  assert.deepEqual(lines.slice(1).map((l) => l.split(',')[0]), [second.id, first.id, first.id]);
});

test('orders of others are not found', async () => {
  const { call, order } = setup();
  const { id } = await order();
  assert.equal((await call('GET', `/orders/${id}`)).status, 200);
  assert.equal((await call('GET', `/orders/${id}`, { headers: { 'x-customer-id': 'c2' } })).status, 404);
  assert.equal((await call('GET', `/orders/${id}`, { headers: { 'x-tenant-id': 't2' } })).status, 404);
});

test('cancelling an unpaid order puts the stock back', async () => {
  const { call, order, pay, staff } = setup();
  const { id } = await order([{ productId: 'p1', quantity: 3 }]);
  assert.equal((await call('POST', `/orders/${id}/cancel`)).status, 200);
  const { body } = await staff('GET', '/staff/stock/SKU-p1/movements');
  assert.deepEqual([body.quantity, body.movements.at(-1).reason, body.movements.at(-1).ref], [100, 'cancel', id]);
  const paid = await order();
  await pay(paid.id);
  assert.equal((await call('POST', `/orders/${paid.id}/cancel`)).status, 409);
  assert.equal((await staff('POST', `/staff/orders/${paid.id}/cancel`)).status, 200);
});

test('reordering uses the current price', async () => {
  const { call, order, staff } = setup();
  const { id } = await order();
  await staff('PUT', '/staff/products/p1', { body: { priceCents: 16000 } });
  const again = await call('POST', `/orders/${id}/reorder`);
  assert.equal(again.status, 201);
  assert.equal(again.body.subtotalCents, 16000);
  assert.equal((await call('GET', `/orders/${id}`)).body.subtotalCents, 15000);
});
