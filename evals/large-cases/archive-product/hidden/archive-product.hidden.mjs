import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enqueue } from '../src/queue.js';
import { setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);
const audited = async (staff, before) => assert.ok((await staff('GET', '/staff/audit')).body.entries.length > before, 'the change is in the audit log');

const ids = (res) => ok(res).body.products.map((p) => p.id);

async function start() {
  const ctx = setup();
  const bought = await ctx.order([{ productId: 'p1', quantity: 1 }]);
  await ctx.pay(bought.id);
  await ctx.order([{ productId: 'p2', quantity: 1 }]).then((o) => ctx.pay(o.id));
  for (const id of ['p1', 'p2']) await ctx.call('PUT', `/me/wishlist/${id}`);
  const open = await ctx.order([{ productId: 'p1', quantity: 2 }]);
  await ctx.work();
  return { ...ctx, bought, open, archive: (opts) => ctx.staff('POST', '/staff/products/p1/archive', opts) };
}

test('customers no longer see it anywhere', async () => {
  const { call, archive } = await start();
  assert.ok(ids(await call('GET', '/products')).includes('p1'));
  ok(await archive());
  assert.deepEqual(ids(await call('GET', '/products')).sort(), ['p2', 'p3']);
  assert.equal((await call('GET', '/products/p1')).status, 404);
  assert.deepEqual(ids(await call('GET', '/products/popular')), ['p2']);
  assert.deepEqual(ids(await call('GET', '/me/wishlist')), ['p2']);
});

test('it is not advertised by email', async () => {
  const { call, db, mails, work, archive } = await start();
  await call('PUT', '/me', { body: { marketing: true } });
  ok(await archive());
  mails.length = 0;
  enqueue(db, 'wishlist-email', { tenantId: 't1', customerId: 'c1' });
  await work();
  assert.match(mails[0].text, /Mũ len/);
  assert.doesNotMatch(mails[0].text, /Áo thun/);
});

test('it cannot be bought in any way', async () => {
  const { call, archive, bought } = await start();
  ok(await archive());
  const body = { items: [{ productId: 'p1', quantity: 1 }] };
  refused(await call('POST', '/orders', { body }));
  refused(await call('POST', '/quote', { body }));
  refused(await call('POST', `/orders/${bought.id}/reorder`));
});

test('old orders keep working', async () => {
  const { call, archive, bought, open } = await start();
  ok(await archive());
  assert.equal((await call('GET', `/orders/${bought.id}`)).body.items[0].name, 'Áo thun');
  ok(await call('GET', `/orders/${bought.id}/invoice`));
  // Closing unpaid orders at once is a choice too.
  if ((await call('GET', `/orders/${open.id}`)).body.status === 'pending') ok(await call('POST', `/orders/${open.id}/cancel`));
});

test('only staff of the shop, and it is recorded', async () => {
  const { call, staff, archive } = await start();
  assert.equal((await archive({ headers: { 'x-staff-id': undefined } })).status, 401);
  assert.equal((await archive({ headers: { 'x-tenant-id': 't2' } })).status, 404);
  assert.equal((await call('GET', '/products/p1')).status, 200);
  ok(await archive());
  await audited(staff, 0);
});
