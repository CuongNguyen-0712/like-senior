import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPassword } from '../src/auth.js';
import { setup } from '../spec/helpers.js';

const ok = ({ status }) => assert.ok(status >= 200 && status < 300, `expected success, got ${status}`);
const refused = ({ status }) => assert.ok(status >= 400 && status < 500, `expected a refusal, got ${status}`);

const MINUTE = 60_000;
const hash = hashPassword('matkhau');

function start() {
  const ctx = setup();
  ctx.db.run('INSERT INTO customers (tenant_id, id, email, password_hash) VALUES (?, ?, ?, ?)', 't2', 'c7', 'an@example.com', hash);
  ctx.db.run('INSERT INTO customers (tenant_id, id, email, password_hash) VALUES (?, ?, ?, ?)', 't1', 'c2', 'chi@example.com', hash);
  const login = (password, email = 'an@example.com', tenant = 't1') => ctx.call('POST', '/auth/login', { body: { email, password }, headers: { 'x-tenant-id': tenant } });
  const miss = async (times, email) => { for (let i = 0; i < times; i++) refused(await login('sai', email)); };
  return { ...ctx, login, miss };
}

test('five misses in a row lock the email for fifteen minutes', async () => {
  const { clock, login, miss } = start();
  await miss(5);
  refused(await login('matkhau'));
  ok(await login('matkhau', 'chi@example.com'));
  clock.at += 14 * MINUTE;
  refused(await login('matkhau'));
  clock.at += 17 * MINUTE;
  ok(await login('matkhau'));
});

test('a good login starts the count again', async () => {
  const { login, miss } = start();
  for (let i = 0; i < 2; i++) {
    await miss(4);
    ok(await login('matkhau'));
  }
});

test('writing the email in capitals is the same email', async () => {
  const { login, miss } = start();
  await miss(3);
  await miss(2, 'AN@example.com');
  refused(await login('matkhau'));
});

test('the same email in another shop is another account', async () => {
  const { login, miss } = start();
  await miss(5);
  ok(await login('matkhau', 'an@example.com', 't2'));
});
