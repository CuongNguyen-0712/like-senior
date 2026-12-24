import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCustomer, addProduct, addShop, setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);
const audited = async (staff, before) => assert.ok((await staff('GET', '/staff/audit')).body.entries.length > before, 'the change is in the audit log');

async function start() {
  const ctx = setup();
  const { db, call } = ctx;
  addShop(db, 't2');
  addCustomer(db, 't2', 'c1', 'an@example.com');
  addProduct(db, 't2', 'q1', 'Khăn', 700);
  const login = (tenant = 't1') => call('POST', '/auth/login', { body: { email: 'an@example.com', password: 'matkhau1' }, headers: { 'x-tenant-id': tenant } });
  const refresh = (refreshToken) => call('POST', '/auth/refresh', { body: { refreshToken } });
  const block = (opts) => ctx.staff('POST', '/staff/customers/c1/block', opts);
  return { ...ctx, login, refresh, block };
}

test('the customer cannot sign in or stay signed in', async () => {
  const { login, refresh, block } = await start();
  const { refreshToken } = ok(await login()).body;
  ok(await block());
  refused(await login());
  refused(await refresh(refreshToken));
});

test('a password reset is no way around it', async () => {
  const { call, mails, work, refresh, block } = await start();
  await call('POST', '/auth/forgot', { body: { email: 'an@example.com' } });
  await work();
  const token = /: (\S+)\n/.exec(mails.at(-1).text)[1];
  ok(await block());
  const res = await call('POST', '/auth/reset', { body: { token, password: 'matkhau-moi' } });
  assert.ok(res.status < 500);
  if (res.body?.refreshToken) refused(await refresh(res.body.refreshToken));
  assert.ok(!res.body?.accessToken, 'no access token for a blocked customer');
});

test('the customer cannot order with a token that is still valid', async () => {
  const { call, db, order, block } = await start();
  const { id } = await order();
  ok(await block());
  refused(await call('POST', '/orders', { body: { items: [{ productId: 'p1', quantity: 1 }] } }));
  refused(await call('POST', `/orders/${id}/reorder`));
  assert.equal(db.get('SELECT COUNT(*) AS n FROM orders').n, 1);
});

test('the customer with the same id in another shop is someone else', async () => {
  const { call, login, block } = await start();
  ok(await block());
  ok(await login('t2'));
  ok(await call('POST', '/orders', { body: { items: [{ productId: 'q1', quantity: 1 }] }, headers: { 'x-tenant-id': 't2' } }));
});

test('it is recorded, and unknown customers are not found', async () => {
  const { staff, block } = await start();
  assert.equal((await staff('POST', '/staff/customers/c9/block')).status, 404);
  assert.equal((await block({ headers: { 'x-staff-id': undefined } })).status, 401);
  ok(await block());
  await audited(staff, 0);
});
