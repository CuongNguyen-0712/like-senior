import { createHmac, timingSafeEqual } from 'node:crypto';
import { record } from './audit.js';
import { HttpError, fields, json, requireStaff } from './http.js';
import { issueInvoice } from './invoices.js';
import { moveOrder } from './order-state.js';
import { refreshDay } from './reports.js';
import { dayOf, isDay } from './time.js';

const MAX_AGE_S = 5 * 60;

function verify({ now, config }, { headers, rawBody }) {
  const sentAt = headers['x-paynow-timestamp'] ?? '';
  const given = Buffer.from(headers['x-paynow-signature'] ?? '');
  const wanted = Buffer.from(createHmac('sha256', config.paynowSecret).update(`${sentAt}.`).update(rawBody).digest('hex'));
  const fresh = Math.abs(now() / 1000 - Number(sentAt)) <= MAX_AGE_S;
  if (!fresh || given.length !== wanted.length || !timingSafeEqual(given, wanted)) throw new HttpError(401, 'bad_signature');
}

// Money that came by bank transfer. The reports go by the day it came in.
export function markPaid(ctx, req, id) {
  const { db, now } = ctx;
  const { tenantId, staffId } = requireStaff(req);
  const { paidOn } = fields(req, { paidOn: 'string' });
  if (!isDay(paidOn) || paidOn > dayOf(now())) throw new HttpError(400, 'bad_paidOn');
  const order = db.get('SELECT * FROM orders WHERE id = ? AND tenant_id = ?', id, tenantId);
  if (!order) throw new HttpError(404, 'not_found');
  db.transaction(() => {
    moveOrder(ctx, order, 'paid');
    db.run('UPDATE orders SET paid_at = ? WHERE id = ?', Date.parse(paidOn), id);
    issueInvoice(ctx, order);
    refreshDay(db, tenantId, paidOn);
    record(ctx, { tenantId, staffId, action: 'order.mark-paid', target: id, detail: { paidOn } });
  });
  return json(200, { id, status: 'paid' });
}

export function paynowWebhook(ctx, req) {
  verify(ctx, req);
  const { db, now } = ctx;
  const { id: eventId, type, data } = req.body ?? {};
  if (type !== 'payment.succeeded') return json(200, {});
  if (db.get('SELECT 1 AS x FROM payments WHERE provider_event = ?', eventId)) return json(200, {});

  const order = db.get('SELECT * FROM orders WHERE id = ?', String(data?.order_id));
  if (!order) throw new HttpError(404, 'unknown_order');
  const amount = Math.round(Number(data.amount) * 100); // PayNow sends "39.00"
  if (amount !== order.total_cents) throw new HttpError(409, 'wrong_amount');
  db.transaction(() => {
    db.run('INSERT INTO payments (provider_event, order_id, amount_cents, received_at) VALUES (?, ?, ?, ?)', eventId, order.id, amount, now());
    moveOrder(ctx, order, 'paid');
    issueInvoice(ctx, order);
  });
  return json(200, {});
}
