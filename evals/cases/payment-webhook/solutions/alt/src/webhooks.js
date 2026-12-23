import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { json } from './http.js';

const digest = (text) => createHash('sha256').update(text).digest();
const refuse = () => json(401, { error: 'unauthenticated' });

const onEvent = {
  'payment.succeeded'({ db, now }, { order_id: id }) {
    const order = db.get('SELECT paid_at FROM orders WHERE id = ?', id);
    if (order && order.paid_at === null) db.run("UPDATE orders SET paid_at = ?, status = 'paid' WHERE id = ?", now(), id);
  },
};

export function paynowWebhook(ctx, { headers, rawBody, body }) {
  const sentAt = Number(headers['x-paynow-timestamp']);
  const age = Math.floor(ctx.now() / 1000) - sentAt;
  if (!(age <= 300 && age >= -300)) return refuse();

  const mac = createHmac('sha256', ctx.config.paynowSecret);
  mac.update(headers['x-paynow-timestamp']).update('.').update(rawBody);
  // Hashing both sides gives equal lengths to compare.
  if (!timingSafeEqual(digest(mac.digest('hex')), digest(headers['x-paynow-signature'] ?? ''))) return refuse();

  onEvent[body.type]?.(ctx, body.data);
  return json(200, {});
}
