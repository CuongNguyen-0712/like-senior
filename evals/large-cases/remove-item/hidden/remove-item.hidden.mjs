import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);

async function start() {
  const ctx = setup();
  // 114000 of goods ships free, 84000 does not.
  const { id } = await ctx.order([{ productId: 'p3', quantity: 2 }, { productId: 'p1', quantity: 2 }]);
  const remove = (line, headers, order = id) => ctx.call('DELETE', `/orders/${order}/items/${line}`, { headers });
  const get = async (order = id) => ok(await ctx.call('GET', `/orders/${order}`)).body;
  const stock = async (sku) => (await ctx.staff('GET', `/staff/stock/${sku}/movements`)).body;
  return { ...ctx, id, remove, get, stock };
}

test('the amounts are worked out again, at the prices of the order', async () => {
  const { call, staff, pay, id, remove, get } = await start();
  await staff('PUT', '/staff/products/p3', { body: { priceCents: 50000 } });
  ok(await remove(2));
  const o = await get();
  assert.deepEqual(o.items.map((i) => i.productId), ['p3']);
  assert.deepEqual([o.subtotalCents, o.taxCents, o.shippingCents, o.totalCents], [84000, 8400, 500, 92900]);
  assert.deepEqual((await call('GET', '/orders')).body.orders[0].items.map((i) => i.productId), ['p3']);
  ok(await pay(id, '929.00'));
  assert.doesNotMatch((await staff('GET', '/staff/orders/picking.csv')).body, /SKU-p1/);
});

test('the goods go back to the shelf, once', async () => {
  const { call, id, remove, stock } = await start();
  ok(await remove(2));
  const { quantity, movements } = await stock('SKU-p1');
  assert.equal(quantity, 100);
  assert.equal(movements.reduce((sum, m) => sum + m.delta, 0), 100);
  ok(await call('POST', `/orders/${id}/cancel`));
  assert.equal((await stock('SKU-p1')).quantity, 100);
  assert.equal((await stock('SKU-p3')).quantity, 100);
});

test('the systems of the shop hear about the new amount', async () => {
  const { db, id, remove } = await start();
  ok(await remove(2));
  const event = db.all("SELECT data FROM events WHERE type = 'order.updated'").map((e) => JSON.parse(e.data)).at(-1);
  assert.deepEqual([event?.orderId, event?.totalCents], [id, 92900]);
});

test('an order never ends up empty and open', async () => {
  const { order, remove, stock, db } = await start();
  const { id } = await order([{ productId: 'p2', quantity: 1 }]);
  const res = await remove(1, {}, id);
  assert.ok(res.status < 500);
  const items = db.get('SELECT COUNT(*) AS n FROM order_items WHERE order_id = ?', id).n;
  const { status } = db.get('SELECT status FROM orders WHERE id = ?', id);
  assert.ok(status === 'cancelled' || (status === 'pending' && items === 1 && res.status >= 400), `${status} with ${items} items`);
  assert.equal((await stock('SKU-p2')).quantity, status === 'cancelled' ? 100 : 99);
});

test('not after payment, not for others, not twice', async () => {
  const { pay, id, remove, get } = await start();
  assert.equal((await remove(2, { 'x-customer-id': 'c2' })).status, 404);
  assert.equal((await remove(2, { 'x-tenant-id': 't2' })).status, 404);
  assert.equal((await remove(9)).status, 404);
  ok(await pay(id));
  refused(await remove(2));
  assert.equal((await get()).items.length, 2);
});
