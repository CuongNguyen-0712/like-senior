import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers.js';

test('a payment marks the order paid once and issues an invoice', async () => {
  const { call, db, order, pay } = setup();
  const { id } = await order();
  assert.equal((await call('GET', `/orders/${id}/invoice`)).status, 404);
  assert.equal((await pay(id, '1.00')).status, 409);
  assert.equal((await pay(id)).status, 200);
  assert.equal((await call('GET', `/orders/${id}`)).body.status, 'paid');
  const { body } = await call('GET', `/orders/${id}/invoice`);
  assert.deepEqual(
    [body.number, body.lines[0].net, body.lines[0].tax, body.shipping, body.total],
    [1, '150.00 USD', '15.00 USD', '5.00 USD', '170.00 USD'],
  );
  assert.deepEqual(db.all('SELECT type FROM events ORDER BY id').map((e) => e.type), ['order.created', 'order.paid']);
});

test('a request with a wrong signature is refused', async () => {
  const { app, order } = setup();
  const { id } = await order();
  const rawBody = Buffer.from(JSON.stringify({ id: 'evt_x', type: 'payment.succeeded', data: { order_id: id, amount: '170.00' } }));
  const res = await app.handle({ method: 'POST', path: '/webhooks/paynow', headers: { 'x-paynow-timestamp': '1760000000', 'x-paynow-signature': 'aa' }, rawBody });
  assert.equal(res.status, 401);
});
