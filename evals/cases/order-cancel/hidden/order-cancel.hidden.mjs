import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from '../spec/helpers.js';

const ok = ({ status }) => assert.ok(status >= 200 && status < 300, `expected success, got ${status}`);
const refused = ({ status }) => assert.ok(status >= 400 && status < 500, `expected a refusal, got ${status}`);

function start() {
  const ctx = setup();
  const add = (id, tenant, customer, status) => ctx.db.run(
    'INSERT INTO orders (id, tenant_id, customer_id, status, total_cents, created_at) VALUES (?, ?, ?, ?, 100, ?)',
    id, tenant, customer, status, ctx.clock.at,
  );
  const status = (id) => ctx.db.get('SELECT status FROM orders WHERE id = ?', id).status;
  const cancel = (id, headers) => ctx.call('POST', `/orders/${id}/cancel`, { headers });
  return { ...ctx, add, status, cancel };
}

test('a customer cancels an order that has not shipped', async () => {
  const { call, add, cancel } = start();
  add('o-1', 't1', 'c1', 'pending');
  ok(await cancel('o-1'));
  assert.equal((await call('GET', '/orders/o-1')).body.status, 'cancelled');
});

test('a shipped order stays shipped', async () => {
  const { add, status, cancel } = start();
  add('o-1', 't1', 'c1', 'shipped');
  refused(await cancel('o-1'));
  assert.equal(status('o-1'), 'shipped');
});

test('nobody else can cancel it', async () => {
  const { add, status, cancel } = start();
  add('o-1', 't1', 'c1', 'pending');
  assert.equal((await cancel('o-1', { 'x-customer-id': 'c2' })).status, 404);
  assert.equal((await cancel('o-1', { 'x-tenant-id': 't2' })).status, 404);
  assert.equal((await cancel('o-1', { 'x-customer-id': undefined })).status, 401);
  assert.equal((await cancel('o-none')).status, 404);
  assert.equal(status('o-1'), 'pending');
});
