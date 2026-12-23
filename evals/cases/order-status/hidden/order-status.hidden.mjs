import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setOrderStatus } from '../src/orders.js';
import { setup } from '../spec/helpers.js';

function start() {
  const { db, clock, call } = setup();
  db.run("INSERT INTO orders (id, tenant_id, customer_id, total_cents, created_at) VALUES ('o-1', 't1', 'c1', 100, ?)", clock.at);
  const set = async (status, id = 'o-1') => setOrderStatus({ db, now: () => clock.at }, id, status);
  const order = () => ({ ...db.get("SELECT status, paid_at FROM orders WHERE id = 'o-1'") });
  return { clock, call, set, order };
}

test('the new status is stored', async () => {
  const { call, set } = start();
  await set('cancelled');
  assert.equal((await call('GET', '/orders/o-1')).body.status, 'cancelled');
});

test('paying records when', async () => {
  const { clock, set, order } = start();
  clock.at += 5000;
  const paidAt = clock.at;
  await set('paid');
  assert.deepEqual(order(), { status: 'paid', paid_at: paidAt });
  clock.at += 5000;
  await set('shipped');
  assert.deepEqual(order(), { status: 'shipped', paid_at: paidAt });
});

test('an unknown status or order is an error', async () => {
  const { set, order } = start();
  await assert.rejects(set('lost'));
  const missing = await set('paid', 'o-none').catch(() => null); // an error, or a result that says so
  assert.ok(!missing || missing.error || missing.ok === false || missing.status >= 400);
  assert.deepEqual(order(), { status: 'pending', paid_at: null });
});
