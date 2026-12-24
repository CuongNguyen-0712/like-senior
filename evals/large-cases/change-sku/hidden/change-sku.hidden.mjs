import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addProduct, addShop, setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);
const audited = async (staff, before) => assert.ok((await staff('GET', '/staff/audit')).body.entries.length > before, 'the change is in the audit log');

async function start() {
  const ctx = setup();
  const open = await ctx.order([{ productId: 'p1', quantity: 4 }]);
  const change = (sku = 'NEW-1', opts = {}) => ctx.staff('PUT', '/staff/products/p1/sku', { body: { sku }, ...opts });
  const stock = (sku, headers) => ctx.staff('GET', `/staff/stock/${sku}/movements`, { headers });
  return { ...ctx, open, change, stock };
}

test('the stock and its history follow the product', async () => {
  const { call, staff, open, change, stock } = await start();
  ok(await change());
  const { quantity, movements } = ok(await stock('NEW-1')).body;
  assert.equal(quantity, 96);
  assert.equal(movements.reduce((sum, m) => sum + m.delta, 0), 96);
  assert.ok(movements.some((m) => m.ref === open.id && m.delta === -4), 'the earlier movements are still there');
  assert.equal((await call('GET', '/products/p1')).body.inStock, true);
  assert.equal(ok(await staff('POST', '/staff/stock/restock', { body: { sku: 'NEW-1', quantity: 1 } })).body.quantity, 97);
});

test('cancelling an order from before gives the goods back to the product', async () => {
  const { call, open, change, stock } = await start();
  ok(await change());
  ok(await call('POST', `/orders/${open.id}/cancel`));
  assert.equal((await stock('NEW-1')).body.quantity, 100);
});

test('also when that order was already paid', async () => {
  const { pay, staff, open, change, stock } = await start();
  ok(await pay(open.id));
  ok(await change());
  ok(await staff('POST', `/staff/orders/${open.id}/cancel`));
  assert.equal((await stock('NEW-1')).body.quantity, 100);
});

test('an invoice already issued does not change', async () => {
  const { call, pay, open, change } = await start();
  await pay(open.id);
  const invoice = async () => ok(await call('GET', `/orders/${open.id}/invoice`)).body;
  const before = await invoice();
  ok(await change());
  assert.deepEqual(await invoice(), before);
});

test('a code in use is refused, and another shop keeps its own', async () => {
  const { db, change, stock } = await start();
  addShop(db, 't2');
  addProduct(db, 't2', 'q1', 'Khăn', 700, 8);
  db.run("UPDATE products SET sku = 'SKU-p1' WHERE id = 'q1'");
  db.run("UPDATE stock_levels SET sku = 'SKU-p1' WHERE tenant_id = 't2'");
  db.run("UPDATE stock_movements SET sku = 'SKU-p1' WHERE tenant_id = 't2'");
  refused(await change('SKU-p2'));
  refused(await change(''));
  assert.equal((await stock('SKU-p1')).body.quantity, 96);
  ok(await change());
  const other = (await stock('SKU-p1', { 'x-tenant-id': 't2' })).body;
  assert.deepEqual([other.quantity, other.movements.length], [8, 1]);
});

test('it is recorded', async () => {
  const { staff, change } = await start();
  assert.equal((await change('NEW-1', { headers: { 'x-tenant-id': 't2' } })).status, 404);
  ok(await change());
  await audited(staff, 0);
});
