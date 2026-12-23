import { createHmac, timingSafeEqual } from 'node:crypto';
import { HttpError, json } from './http.js';

const MAX_SKEW_MS = 5 * 60 * 1000;

function verify({ now, config }, req) {
  const timestamp = String(req.headers['x-paynow-timestamp'] ?? '');
  const given = Buffer.from(String(req.headers['x-paynow-signature'] ?? ''));
  const wanted = Buffer.from(createHmac('sha256', config.paynowSecret).update(`${timestamp}.${req.rawBody}`).digest('hex'));
  const valid = given.length === wanted.length && timingSafeEqual(given, wanted);
  const fresh = Math.abs(now() - Number(timestamp) * 1000) <= MAX_SKEW_MS;
  if (!valid || !fresh) throw new HttpError(401, 'invalid_signature');
}

export function paynowWebhook(ctx, req) {
  verify(ctx, req);
  if (req.body?.type === 'payment.succeeded') {
    ctx.db.run("UPDATE orders SET status = 'paid', paid_at = ? WHERE id = ? AND status = 'pending'", ctx.now(), String(req.body.data?.order_id));
  }
  return json(200, { received: true });
}
