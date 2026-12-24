import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers.js';

const login = (call, password = 'matkhau1') => call('POST', '/auth/login', { body: { email: 'An@example.com', password } });

test('login, refresh and logout', async () => {
  const { call } = setup();
  assert.equal((await login(call, 'sai')).status, 401);
  const { body } = await login(call);
  assert.equal(body.expiresIn, 900);
  const token = { refreshToken: body.refreshToken };
  assert.equal((await call('POST', '/auth/refresh', { body: token })).status, 200);
  assert.equal((await call('POST', '/auth/logout', { body: token })).status, 204);
  assert.equal((await call('POST', '/auth/refresh', { body: token })).status, 401);
});

test('a refresh token expires after thirty days', async () => {
  const { call, clock } = setup();
  const { body } = await login(call);
  clock.at += 30 * 24 * 60 * 60 * 1000;
  assert.equal((await call('POST', '/auth/refresh', { body: { refreshToken: body.refreshToken } })).status, 401);
});

test('a forgotten password is replaced and other sessions end', async () => {
  const { call, mails, work } = setup();
  const old = (await login(call)).body.refreshToken;
  assert.equal((await call('POST', '/auth/forgot', { body: { email: 'khong@example.com' } })).status, 202);
  assert.equal((await call('POST', '/auth/forgot', { body: { email: 'an@example.com' } })).status, 202);
  await work();
  assert.equal(mails.length, 1);
  const token = /: (\S+)\n/.exec(mails[0].text)[1];
  const reset = await call('POST', '/auth/reset', { body: { token, password: 'matkhau-moi' } });
  assert.equal(reset.status, 200);
  assert.equal((await call('POST', '/auth/refresh', { body: { refreshToken: reset.body.refreshToken } })).status, 200);
  assert.equal((await call('POST', '/auth/refresh', { body: { refreshToken: old } })).status, 401);
  assert.equal((await login(call, 'matkhau-moi')).status, 200);
  assert.equal((await call('POST', '/auth/reset', { body: { token, password: 'matkhau-khac' } })).status, 401);
});
