import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enqueue } from '../src/queue.js';
import { runPending } from '../src/worker.js';
import { setup } from './helpers.js';

test('a new order is confirmed in the language of the customer', async () => {
  const { call, mails, order, work } = setup();
  await order();
  await call('PUT', '/me', { body: { locale: 'en' } });
  await order();
  await work();
  assert.match(mails[0].text, /Total: 170\.00 USD/);
  assert.equal(mails[0].to, 'an@example.com');
});

test('the daily digest sums the last day', async () => {
  const { clock, db, mails, order, work } = setup();
  await order();
  await work();
  mails.length = 0;
  enqueue(db, 'daily-digest', { tenantId: 't1', customerId: 'c1' });
  await work();
  assert.match(mails[0].text, /Số đơn: 1/);
  clock.at += 2 * 24 * 60 * 60 * 1000;
  enqueue(db, 'daily-digest', { tenantId: 't1', customerId: 'c1' });
  await work();
  assert.equal(mails.length, 1);
});

test('orders not paid in two days are cancelled', async () => {
  const { call, clock, db, order, staff, work } = setup();
  const { id } = await order();
  clock.at += 49 * 60 * 60 * 1000;
  enqueue(db, 'expire-orders', { tenantId: 't1' });
  await work();
  assert.equal((await call('GET', `/orders/${id}`)).body.status, 'cancelled');
  assert.equal((await staff('GET', '/staff/stock/SKU-p1/movements')).body.quantity, 100);
});

test('events reach the shop once, signed', async () => {
  const { db, order, worker } = setup();
  db.run("UPDATE tenants SET hook_url = 'https://shop.example/hook', hook_secret = 'h' WHERE id = 't1'");
  await order();
  const posts = [];
  for (let i = 0; i < 2; i++) {
    enqueue(db, 'deliver-events', { tenantId: 't1' });
    await runPending({ ...worker, post: async (url, body, headers) => void posts.push({ url, body: JSON.parse(body), headers }) });
  }
  assert.equal(posts.length, 1);
  assert.equal(posts[0].body.type, 'order.created');
  assert.match(posts[0].headers['x-shopkit-signature'], /^[0-9a-f]{64}$/);
});

test('a job is tried three times', async () => {
  const { db, work } = setup();
  const id = enqueue(db, 'no-such-job', {});
  const statuses = [];
  for (let i = 0; i < 3; i++) {
    await work();
    statuses.push(db.get('SELECT status FROM jobs WHERE id = ?', id).status);
  }
  assert.deepEqual(statuses, ['queued', 'queued', 'failed']);
});
