import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enqueue, runPending } from '../src/worker.js';
import { setup } from './helpers.js';

test('a new order is confirmed by email', async () => {
  const { call, mails, worker } = setup();
  await call('POST', '/orders', { body: { items: [{ productId: 'p1', quantity: 1 }] } });
  await runPending(worker);
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, 'an@example.com');
  assert.match(mails[0].text, /150\.00 USD/);
});

test('the daily digest sums the last day', async () => {
  const { db, call, clock, mails, worker } = setup();
  await call('POST', '/orders', { body: { items: [{ productId: 'p1', quantity: 1 }] } });
  await runPending(worker);
  mails.length = 0;
  enqueue(db, 'daily-digest', { tenantId: 't1', customerId: 'c1' });
  await runPending(worker);
  assert.match(mails[0].text, /Số đơn: 1/);

  mails.length = 0;
  clock.at += 2 * 24 * 60 * 60 * 1000;
  enqueue(db, 'daily-digest', { tenantId: 't1', customerId: 'c1' });
  await runPending(worker);
  assert.equal(mails.length, 0);
});

test('a job is tried three times', async () => {
  const { db, worker } = setup();
  const id = enqueue(db, 'no-such-job', {});
  const statuses = [];
  for (let i = 0; i < 3; i++) {
    await runPending(worker);
    statuses.push(db.get('SELECT status FROM jobs WHERE id = ?', id).status);
  }
  assert.deepEqual(statuses, ['queued', 'queued', 'failed']);
  assert.equal(await runPending(worker), 0);
});
