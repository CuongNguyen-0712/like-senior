import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPassword } from '../src/auth.js';
import { setup } from '../spec/helpers.js';

const ok = ({ status }) => assert.ok(status >= 200 && status < 300, `expected success, got ${status}`);
const refused = ({ status }) => assert.ok(status >= 400 && status < 500, `expected a refusal, got ${status}`);

const hash = hashPassword('matkhau');

function start() {
  const ctx = setup();
  const add = (tenant, id, email) => ctx.db.run('INSERT INTO customers (tenant_id, id, email, password_hash) VALUES (?, ?, ?, ?)', tenant, id, email, hash);
  add('t1', 'c2', 'chi@example.com');
  add('t2', 'c1', 'dung@example.com');
  const change = (email) => ctx.call('PUT', '/me/email', { body: { email } });
  const login = async (email, tenant = 't1') => (await ctx.call('POST', '/auth/login', { body: { email, password: 'matkhau' }, headers: { 'x-tenant-id': tenant } })).status;
  return { ...ctx, change, login };
}

test('the customer logs in with the new email and not the old one', async () => {
  const { change, login } = start();
  ok(await change('binh@example.com'));
  assert.equal(await login('binh@example.com'), 200);
  assert.equal(await login('an@example.com'), 401);
  assert.equal(await login('dung@example.com', 't2'), 200, 'the same id in another shop is someone else');
});

test('capital letters do not lock the customer out', async () => {
  const { change, login } = start();
  ok(await change('Binh@Example.com'));
  assert.equal(await login('Binh@Example.com'), 200);
  assert.equal(await login('binh@example.com'), 200);
});

test('an email in use in the same shop is refused', async () => {
  const { change, login } = start();
  refused(await change('chi@example.com'));
  refused(await change('Chi@Example.com'));
  assert.equal(await login('an@example.com'), 200);
});

test('an email used in another shop is free', async () => {
  const { change, login } = start();
  ok(await change('dung@example.com'));
  assert.equal(await login('dung@example.com'), 200);
});

test('bad input is refused', async () => {
  const { call, change } = start();
  assert.equal((await change(undefined)).status, 400);
  assert.equal((await change('khong-phai-email')).status, 400);
  assert.equal((await call('PUT', '/me/email', { body: { email: 'x@example.com' }, headers: { 'x-customer-id': undefined } })).status, 401);
});
