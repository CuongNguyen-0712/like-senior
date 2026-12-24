import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCustomer, addShop, setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);
const audited = async (staff, before) => assert.ok((await staff('GET', '/staff/audit')).body.entries.length > before, 'the change is in the audit log');

const OLD = { 'x-customer-id': 'c2' };

async function start() {
  const ctx = setup();
  const { call, db } = ctx;
  addCustomer(db, 't1', 'c2', 'an.cu@example.com');
  db.run("UPDATE addresses SET street = '9 Trần Phú' WHERE id = 'a-t1-c2'");
  addShop(db, 't2');
  addCustomer(db, 't2', 'c2', 'khac@example.com');
  db.run("INSERT INTO points (tenant_id, customer_id, delta, reason, ref, created_at) VALUES ('t2', 'c2', 7, 'order', 'o-x', 1)");
  const merge = (id = 'c2', intoId = 'c1', opts = {}) => ctx.staff('POST', `/staff/customers/${id}/merge`, { body: { intoId }, ...opts });
  const deliver = async (headers) => {
    const { id } = await ctx.order(undefined, { headers });
    await ctx.pay(id);
    await ctx.staff('POST', `/staff/orders/${id}/ship`);
    await ctx.staff('POST', `/staff/orders/${id}/deliver`);
    await ctx.work();
    return id;
  };
  return { ...ctx, call, merge, deliver };
}

test('orders and points move', async () => {
  const { call, staff, merge, deliver } = await start();
  const mine = await deliver();
  const old = await deliver(OLD);
  ok(await merge());
  assert.deepEqual((await call('GET', '/orders')).body.orders.map((o) => o.id).sort(), [mine, old].sort());
  assert.equal((await call('GET', '/me/points')).body.balance, 300);
  assert.equal((await staff('GET', '/staff/customers/c1')).body.orders, 2);
});

test('wishlists and reviews join, also when both have the same product', async () => {
  const { call, merge, deliver } = await start();
  await deliver();
  await deliver(OLD);
  for (const [headers, products] of [[{}, ['p1', 'p2']], [OLD, ['p2', 'p3']]])
    for (const p of products) ok(await call('PUT', `/me/wishlist/${p}`, { headers }));
  for (const headers of [{}, OLD]) ok(await call('PUT', '/products/p1/reviews/mine', { body: { rating: 5 }, headers }));
  ok(await merge());
  assert.deepEqual((await call('GET', '/me/wishlist')).body.products.map((p) => p.id).sort(), ['p1', 'p2', 'p3']);
  assert.equal((await call('GET', '/products/p1')).body.rating.count, 1);
});

test('addresses and uploads move, with one default address', async () => {
  const { call, merge } = await start();
  const image = { filename: 'a.png', contentType: 'image/png', data: 'YQ==' };
  const { id } = ok(await call('POST', '/uploads', { body: image, headers: OLD })).body;
  ok(await merge());
  const { addresses } = (await call('GET', '/me/addresses')).body;
  assert.equal(addresses.length, 2);
  assert.equal(addresses.filter((a) => a.isDefault).length, 1);
  ok(await call('GET', `/uploads/${id}`));
});

test('the old account is closed', async () => {
  const { call, merge } = await start();
  const login = (email) => call('POST', '/auth/login', { body: { email, password: 'matkhau1' } });
  const { refreshToken } = ok(await login('an.cu@example.com')).body;
  ok(await merge());
  refused(await login('an.cu@example.com'));
  refused(await call('POST', '/auth/refresh', { body: { refreshToken } }));
  ok(await login('an@example.com'));
});

test('a password reset does not open it again', async () => {
  const { call, mails, work, merge } = await start();
  await call('POST', '/auth/forgot', { body: { email: 'an.cu@example.com' } });
  await work();
  const token = /: (\S+)\n/.exec(mails.at(-1).text)[1];
  ok(await merge());
  const res = await call('POST', '/auth/reset', { body: { token, password: 'matkhau-moi' } });
  assert.ok(res.status < 500);
  assert.ok(!res.body?.accessToken, 'no session for a closed account');
});

test('another shop is not touched, bad requests change nothing, and it is recorded', async () => {
  const { call, staff, merge } = await start();
  refused(await merge('c2', 'c2'));
  refused(await merge('c2', 'c9'));
  refused(await merge('c9', 'c1'));
  ok(await call('GET', '/me', { headers: OLD }));
  ok(await merge());
  const elsewhere = { headers: { ...OLD, 'x-tenant-id': 't2' } };
  assert.equal((await call('GET', '/me/points', elsewhere)).body.balance, 7);
  assert.equal((await call('GET', '/me/addresses', elsewhere)).body.addresses.length, 1);
  assert.equal((await call('GET', '/me/points')).body.balance, 0);
  await audited(staff, 0);
});
