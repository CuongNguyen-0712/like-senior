import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enqueue } from '../src/queue.js';
import { setup } from './helpers.js';

test('the fee depends on the country', async () => {
  const { call } = setup();
  const quote = async (country) => {
    const { body } = await call('POST', '/me/addresses', { body: { name: 'An', street: '1', city: 'X', country } });
    return (await call('POST', '/quote', { body: { items: [{ productId: 'p1', quantity: 1 }], addressId: body.id } })).body.shippingCents;
  };
  assert.deepEqual([await quote('VN'), await quote('DE'), await quote('US')], [500, 2000, 3000]);
});

test('paid orders are packed, shipped and delivered', async () => {
  const { call, db, mails, order, pay, staff, work } = setup();
  const unpaid = await order();
  const { id } = await order([{ productId: 'p2', quantity: 2 }]);
  await pay(id);
  const list = (await staff('GET', '/staff/orders/picking.csv')).body.trim().split('\r\n');
  assert.deepEqual(list.slice(1).map((l) => l.split(',')[0]), [id]);
  await work();
  mails.length = 0;
  enqueue(db, 'ship-orders', { tenantId: 't1' });
  await work();
  await work();
  assert.equal((await call('GET', `/orders/${id}`)).body.status, 'shipped');
  assert.equal((await call('GET', `/orders/${unpaid.id}`)).body.status, 'pending');
  assert.equal(mails.length, 1);
  assert.match(mails[0].text, /SK[0-9A-F]{8}/);
  assert.equal((await staff('POST', `/staff/orders/${id}/deliver`)).status, 200);
  await work();
  assert.equal((await call('GET', '/me/points')).body.balance, 180);
});

test('staff can ship one order by hand', async () => {
  const { order, pay, staff } = setup();
  const { id } = await order();
  assert.equal((await staff('POST', `/staff/orders/${id}/ship`)).status, 409);
  await pay(id);
  assert.equal((await staff('POST', `/staff/orders/${id}/ship`)).body.status, 'shipped');
  assert.equal((await staff('GET', '/staff/audit')).body.entries[0].action, 'order.ship');
});
