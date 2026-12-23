import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers.js';

const names = async (call, query) => (await call('GET', '/products', { query })).body.products.map((p) => p.name);

test('products are filtered by name', async () => {
  const { call } = setup();
  assert.deepEqual(await names(call, { q: 'Áo' }), ['Áo khoác', 'Áo thun']);
  assert.deepEqual(await names(call, { q: 'giày' }), []);
});

test('products can be sorted by price both ways', async () => {
  const { call } = setup();
  assert.deepEqual(await names(call, { sort: 'price' }), ['Mũ len', 'Áo thun', 'Áo khoác']);
  assert.deepEqual(await names(call, { sort: '-price' }), ['Áo khoác', 'Áo thun', 'Mũ len']);
});
