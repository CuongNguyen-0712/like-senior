import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCustomer, setup } from './helpers.js';

test('a customer edits the profile and addresses', async () => {
  const { call } = setup();
  assert.equal((await call('PUT', '/me', { body: { name: 'An', locale: 'fr' } })).status, 400);
  assert.equal((await call('PUT', '/me', { body: { name: 'An', marketing: true } })).body.marketing, true);
  const added = await call('POST', '/me/addresses', { body: { name: 'An', street: '2', city: 'Đà Nẵng', country: 'VN' } });
  await call('PUT', `/me/addresses/${added.body.id}/default`);
  const { addresses } = (await call('GET', '/me/addresses')).body;
  assert.deepEqual(addresses.map((a) => a.isDefault), [true, false]);
  assert.equal((await call('DELETE', `/me/addresses/${added.body.id}`)).status, 409);
});

test('staff look customers up', async () => {
  const { db, order, pay, staff } = setup();
  addCustomer(db, 't1', 'c2', 'binh@example.com');
  assert.deepEqual((await staff('GET', '/staff/customers', { query: { q: 'binh' } })).body.customers.map((c) => c.id), ['c2']);
  await pay((await order()).id);
  await order();
  const { body } = await staff('GET', '/staff/customers/c1');
  assert.deepEqual([body.orders, body.spentCents], [1, 17000]);
  assert.equal((await staff('GET', '/staff/customers/c9')).status, 404);
});

test('settings are checked', async () => {
  const { staff } = setup();
  assert.equal((await staff('PUT', '/staff/settings', { body: { timezone: 'Mars/Base' } })).status, 400);
  assert.equal((await staff('PUT', '/staff/settings', { body: { timezone: 'Asia/Tokyo', taxRate: 8 } })).body.taxRate, 8);
});
