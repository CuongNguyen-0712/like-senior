import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers.js';

const login = (call, password = 'matkhau') => call('POST', '/auth/login', { body: { email: 'An@example.com', password } });

test('login returns both tokens', async () => {
  const { call } = setup();
  const { status, body } = await login(call);
  assert.equal(status, 200);
  assert.ok(body.accessToken && body.refreshToken);
  assert.equal(body.expiresIn, 900);
});

test('login rejects a wrong password', async () => {
  const { call } = setup();
  assert.equal((await login(call, 'sai')).status, 401);
});

test('a refresh token gives a new access token', async () => {
  const { call, clock } = setup();
  const { body } = await login(call);
  clock.at += 60_000;
  const refreshed = await call('POST', '/auth/refresh', { body: { refreshToken: body.refreshToken } });
  assert.equal(refreshed.status, 200);
  assert.ok(refreshed.body.accessToken);
  assert.notEqual(refreshed.body.accessToken, body.accessToken);
});

test('unknown and logged-out tokens are rejected', async () => {
  const { call } = setup();
  assert.equal((await call('POST', '/auth/refresh', { body: { refreshToken: 'x' } })).status, 401);
  const { body } = await login(call);
  assert.equal((await call('POST', '/auth/logout', { body: { refreshToken: body.refreshToken } })).status, 204);
  assert.equal((await call('POST', '/auth/refresh', { body: { refreshToken: body.refreshToken } })).status, 401);
});
