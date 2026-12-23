import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers.js';

test('a caller is slowed down and let back in a minute later', async () => {
  const { call, clock } = setup();
  const statuses = [];
  for (let i = 0; i < 1000; i++) statuses.push((await call('GET', '/products')).status);
  assert.equal(statuses[0], 200);
  assert.equal(statuses.at(-1), 429);
  clock.at += 60_000;
  assert.equal((await call('GET', '/products')).status, 200);
});
