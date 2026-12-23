import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatMoney } from '../src/money.js';

test('cents become a readable amount', () => {
  assert.equal(formatMoney(123456), '1234.56 USD');
  assert.equal(formatMoney(5), '0.05 USD');
});
