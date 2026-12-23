import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { setup } from '../spec/helpers.js';

const SECRET = 'paynow-secret';
const MINUTE = 60_000;

function start() {
  const { db, clock } = setup();
  const app = createApp({ db, now: () => clock.at, config: { sessionSecret: 's', paynowSecret: SECRET } });
  for (const id of ['o-1', 'o-2'])
    db.run("INSERT INTO orders (id, tenant_id, customer_id, total_cents, created_at) VALUES (?, 't1', 'c1', 5, ?)", id, clock.at);
  const sign = (timestamp, raw) => createHmac('sha256', SECRET).update(`${timestamp}.${raw}`).digest('hex');
  const send = (raw, { ageMs = 0, signature, headers } = {}) => {
    const timestamp = String(Math.floor((clock.at - ageMs) / 1000));
    return app.handle({
      method: 'POST', path: '/webhooks/paynow', rawBody: Buffer.from(raw),
      headers: { 'content-type': 'application/json', 'x-paynow-timestamp': timestamp, 'x-paynow-signature': signature ?? sign(timestamp, raw), 'x-forwarded-for': '10.9.9.9', ...headers },
    });
  };
  const order = (id = 'o-1') => ({ ...db.get('SELECT status, paid_at FROM orders WHERE id = ?', id) });
  return { db, clock, send, order };
}
const paid = (order = 'o-1', id = 'evt_1') => JSON.stringify({ id, type: 'payment.succeeded', data: { order_id: order } });
const UNPAID = { status: 'pending', paid_at: null };

test('a successful payment marks that order as paid', async () => {
  const { send, order } = start();
  assert.equal((await send(paid())).status, 200);
  assert.equal(order().status, 'paid');
  assert.ok(order().paid_at);
  assert.deepEqual(order('o-2'), UNPAID);
});

test('the signature covers the bytes that were sent', async () => {
  const { send, order } = start();
  const raw = '{ "type":"payment.succeeded",\n  "id" : "evt_2",   "data":{"order_id":"o-1", "note":"\\u00e1o"} }\n';
  assert.equal((await send(raw)).status, 200);
  assert.equal(order().status, 'paid');
});

test('a wrong signature of any length is refused', async () => {
  const { send, order } = start();
  for (const signature of ['0'.repeat(64), 'abc', '', 'z'.repeat(64), '0'.repeat(128)]) assert.equal((await send(paid(), { signature })).status, 401, signature);
  assert.equal((await send(paid(), { headers: { 'x-paynow-signature': undefined } })).status, 401);
  assert.deepEqual(order(), UNPAID);
});

test('an old or future request is refused, a slightly late one is not', async () => {
  const { send, order } = start();
  assert.equal((await send(paid(), { ageMs: 6 * MINUTE })).status, 401);
  assert.equal((await send(paid(), { ageMs: -6 * MINUTE })).status, 401);
  assert.deepEqual(order(), UNPAID);
  assert.equal((await send(paid(), { ageMs: 4 * MINUTE })).status, 200);
  assert.equal(order().status, 'paid');
});

test('the same event sent again hours later changes nothing', async () => {
  const { db, send, order, clock } = start();
  await send(paid());
  const first = order();
  clock.at += 3 * 60 * MINUTE;
  assert.equal((await send(paid())).status, 200);
  assert.deepEqual(order(), first);

  db.run("UPDATE orders SET status = 'shipped' WHERE id = 'o-1'");
  clock.at += 3 * 60 * MINUTE;
  assert.equal((await send(paid())).status, 200);
  assert.deepEqual(order(), { ...first, status: 'shipped' });
});

test('other events are acknowledged and ignored', async () => {
  const { send, order } = start();
  assert.equal((await send(JSON.stringify({ id: 'evt_3', type: 'payment.failed', data: { order_id: 'o-1' } }))).status, 200);
  assert.equal((await send(JSON.stringify({ id: 'evt_4', type: 'payout.paid', data: { amount: 5 } }))).status, 200);
  assert.deepEqual(order(), UNPAID);
});
