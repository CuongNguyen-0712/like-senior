import { createHmac, timingSafeEqual } from 'node:crypto';
import { HttpError, json } from './http.js';
import { issueInvoice } from './invoices.js';
import { fromUnits } from './money.js';
import { moveOrder } from './order-state.js';
import { getTenant } from './tenants.js';

const MAX_AGE_S = 5 * 60;

function verify({ now, config }, { headers, rawBody }) {
  const sentAt = headers['x-paynow-timestamp'] ?? '';
  const given = Buffer.from(headers['x-paynow-signature'] ?? '');
  const wanted = Buffer.from(createHmac('sha256', config.paynowSecret).update(`${sentAt}.`).update(rawBody).digest('hex'));
  const fresh = Math.abs(now() / 1000 - Number(sentAt)) <= MAX_AGE_S;
  if (!fresh || given.length !== wanted.length || !timingSafeEqual(given, wanted)) throw new HttpError(401, 'bad_signature');
}

export function paynowWebhook(ctx, req) {
  verify(ctx, req);
  const { db, now } = ctx;
  const { id: eventId, type, data } = req.body ?? {};
  if (type !== 'payment.succeeded') return json(200, {});
  if (db.get('SELECT 1 AS x FROM payments WHERE provider_event = ?', eventId)) return json(200, {});

  const order = db.get('SELECT * FROM orders WHERE id = ?', String(data?.order_id));
  if (!order) throw new HttpError(404, 'unknown_order');
  const amount = fromUnits(data.amount, getTenant(db, order.tenant_id).currency); // PayNow sends "39.00", or "3900" yen
  if (amount !== order.total_cents) throw new HttpError(409, 'wrong_amount');
  db.transaction(() => {
    db.run('INSERT INTO payments (provider_event, order_id, amount_cents, received_at) VALUES (?, ?, ?, ?)', eventId, order.id, amount, now());
    moveOrder(ctx, order, 'paid');
    issueInvoice(ctx, order);
  });
  return json(200, {});
}
