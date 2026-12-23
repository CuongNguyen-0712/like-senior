import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from '../spec/helpers.js';

// How many of `count` calls get through while the clock stands still.
async function through(call, count, headers, [method, path, body] = ['GET', '/products']) {
  let passed = 0;
  for (let i = 0; i < count; i++) if ((await call(method, path, { headers, body })).status !== 429) passed += 1;
  return passed;
}
const LOGIN = ['POST', '/auth/login', {}]; // refused as incomplete, but still counted

test('a key gets 300 calls a minute, then waits for the next one', async () => {
  const { call, clock } = setup();
  assert.equal(await through(call, 310, { 'x-api-key': 'a' }), 300);
  clock.at += 60_000;
  assert.equal(await through(call, 310, { 'x-api-key': 'a' }), 300);
});

test('keys sharing an address do not affect each other', async () => {
  const { call } = setup();
  await through(call, 310, { 'x-api-key': 'a' });
  assert.equal(await through(call, 300, { 'x-api-key': 'b' }), 300);
});

test('one key is counted across addresses', async () => {
  const { call } = setup();
  await through(call, 200, { 'x-api-key': 'a', 'x-forwarded-for': '10.0.0.1' });
  assert.equal(await through(call, 200, { 'x-api-key': 'a', 'x-forwarded-for': '10.0.0.2' }), 100);
});

test('without a key the address is counted', async () => {
  const { call } = setup();
  const from = (ip) => ({ 'x-api-key': undefined, 'x-forwarded-for': ip });
  assert.ok((await through(call, 400, from('10.0.0.1'))) < 400);
  assert.ok((await through(call, 20, from('10.0.0.2'))) === 20);
});

test('logging in has its own limit of 30', async () => {
  const { call, clock } = setup();
  const key = { 'x-api-key': 'a' };
  assert.equal(await through(call, 40, key, LOGIN), 30);
  assert.equal(await through(call, 300, key), 300, 'other calls are counted apart');
  clock.at += 60_000;
  assert.equal(await through(call, 40, key, LOGIN), 30);
});
