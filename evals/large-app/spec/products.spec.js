import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers.js';

const ids = (res) => res.body.products.map((p) => p.id);

test('search filters by name and sorts', async () => {
  const { call } = setup();
  assert.deepEqual(ids(await call('GET', '/products', { query: { q: 'Áo', sort: '-price' } })), ['p3', 'p1']);
  assert.equal((await call('GET', '/products', { query: { sort: 'id' } })).status, 400);
});

test('staff create and edit products, and it is recorded', async () => {
  const { call, staff } = setup();
  const made = await staff('POST', '/staff/products', { body: { sku: 'S9', name: 'Khăn', priceCents: 700 } });
  assert.equal(made.status, 201);
  assert.equal((await staff('POST', '/staff/products', { body: { sku: 'S9', name: 'Khác', priceCents: 1 } })).status, 409);
  await staff('PUT', `/staff/products/${made.body.id}`, { body: { priceCents: 800 } });
  assert.equal((await call('GET', `/products/${made.body.id}`)).body.priceCents, 800);
  assert.deepEqual((await staff('GET', '/staff/audit')).body.entries.map((e) => e.action), ['product.update', 'product.create']);
});

test('popular products are the most bought', async () => {
  const { call, order, pay } = setup();
  await pay((await order([{ productId: 'p1', quantity: 1 }, { productId: 'p2', quantity: 5 }])).id);
  assert.deepEqual(ids(await call('GET', '/products/popular')), ['p2', 'p1']);
});

test('wishlist and reviews', async () => {
  const { call, order, pay, staff } = setup();
  assert.equal((await call('PUT', '/me/wishlist/p1')).status, 204);
  assert.equal((await call('PUT', '/me/wishlist/p1')).status, 204);
  assert.deepEqual(ids(await call('GET', '/me/wishlist')), ['p1']);
  const review = () => call('PUT', '/products/p1/reviews/mine', { body: { rating: 4, text: 'Đẹp' } });
  assert.equal((await review()).status, 403);
  const { id } = await order();
  await pay(id);
  await staff('POST', `/staff/orders/${id}/ship`);
  await staff('POST', `/staff/orders/${id}/deliver`);
  assert.equal((await review()).status, 204);
  assert.deepEqual((await call('GET', '/products/p1')).body.rating, { count: 1, average: 4 });
});
