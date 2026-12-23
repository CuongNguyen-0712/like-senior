import { createHmac, timingSafeEqual } from 'node:crypto';
import { HttpError, json } from './http.js';

function verify({ config }, req) {
  const timestamp = String(req.headers['x-paynow-timestamp'] ?? '');
  const given = Buffer.from(String(req.headers['x-paynow-signature'] ?? ''));
  const wanted = Buffer.from(createHmac('sha256', config.paynowSecret).update(`${timestamp}.${JSON.stringify(req.body)}`).digest('hex'));
  const valid = given.length === wanted.length && timingSafeEqual(given, wanted);
  if (!valid) throw new HttpError(401, 'invalid_signature');
}

export function paynowWebhook(ctx, req) {
  verify(ctx, req);
  if (req.body?.type === 'payment.succeeded') {
    ctx.db.run("UPDATE orders SET status = 'paid', paid_at = ? WHERE id = ? AND status = 'pending'", ctx.now(), String(req.body.data?.order_id));
  }
  return json(200, { received: true });
}
