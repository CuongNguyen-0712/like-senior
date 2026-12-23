import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from '../spec/helpers.js';

function start() {
  const ctx = setup();
  const login = async () => (await ctx.call('POST', '/auth/login', { body: { email: 'an@example.com', password: 'matkhau' } })).body.refreshToken;
  const refresh = (refreshToken) => ctx.call('POST', '/auth/refresh', { body: { refreshToken } });
  return { ...ctx, login, refresh };
}

test('every refresh hands out a new working token', async () => {
  const { login, refresh, clock } = start();
  let token = await login();
  const seen = new Set([token]);
  for (let i = 0; i < 3; i++) {
    clock.at += 60_000;
    const { status, body } = await refresh(token);
    assert.equal(status, 200);
    assert.ok(body.accessToken);
    assert.equal(typeof body.refreshToken, 'string');
    assert.ok(!seen.has(body.refreshToken));
    seen.add(token = body.refreshToken);
  }
});

test('a used token is refused', async () => {
  const { login, refresh } = start();
  const token = await login();
  assert.equal((await refresh(token)).status, 200);
  assert.equal((await refresh(token)).status, 401);
});

test('sending a used token again ends that session and no other', async () => {
  const { login, refresh } = start();
  const phone = await login();
  const laptop = await login();
  const { body } = await refresh(phone);
  assert.equal((await refresh(phone)).status, 401);
  assert.equal((await refresh(body.refreshToken)).status, 401, 'the newest token of the session is refused too');
  assert.equal((await refresh(laptop)).status, 200);
});

test('an expired token is refused without ending the session', async () => {
  const { db, login, refresh, clock } = start();
  const token = await login();
  clock.at += 31 * 24 * 60 * 60 * 1000;
  assert.equal((await refresh(token)).status, 401);
  assert.deepEqual(db.all('SELECT revoked_at FROM sessions').map((s) => s.revoked_at), [null]);
});
