import { sign } from './events.js';
import { formatMoney } from './money.js';
import { cancel } from './orders.js';
import { awardForOrder } from './points.js';
import { salesOn } from './reports.js';
import { shipOrder } from './shipping.js';
import { getTenant } from './tenants.js';
import { textsFor } from './texts.js';
import { DAY_MS, HOUR_MS, dayOf } from './time.js';

const MAX_ATTEMPTS = 3;
const PAY_WITHIN_MS = 48 * HOUR_MS;

// `write` gets the texts in the customer's language and returns the subject and the lines.
async function sendEmail({ db, mailer }, { tenantId, customerId }, write) {
  const customer = db.get('SELECT email, locale FROM customers WHERE tenant_id = ? AND id = ?', tenantId, customerId);
  if (!customer) return;
  const t = textsFor(customer.locale);
  const { subject, lines = [] } = write(t);
  await mailer.send({ to: customer.email, subject, text: [t.hello, '', ...lines, '', 'Shopkit'].join('\n') });
}

const ownerOf = (order) => ({ tenantId: order.tenant_id, customerId: order.customer_id });
const orderById = (db, id) => db.get('SELECT * FROM orders WHERE id = ?', id);

const handlers = {
  async 'order-confirmation'(ctx, { orderId }) {
    const order = orderById(ctx.db, orderId);
    const { currency } = getTenant(ctx.db, order.tenant_id);
    await sendEmail(ctx, ownerOf(order), (t) => ({
      subject: t.orderReceived({ id: order.id }),
      lines: [t.total({ amount: formatMoney(order.total_cents, currency) })],
    }));
  },

  async 'order-shipped'(ctx, { orderId }) {
    const order = orderById(ctx.db, orderId);
    const { tracking_code: code } = ctx.db.get('SELECT tracking_code FROM shipments WHERE order_id = ?', orderId);
    await sendEmail(ctx, ownerOf(order), (t) => ({ subject: t.shipped({ id: order.id }), lines: [t.tracking({ code })] }));
  },

  async 'order-delivered'(ctx, { orderId }) {
    awardForOrder(ctx, orderById(ctx.db, orderId));
  },

  async 'password-reset'(ctx, { token }) {
    const row = ctx.db.get('SELECT * FROM password_resets WHERE token = ?', token);
    await sendEmail(ctx, { tenantId: row.tenant_id, customerId: row.customer_id }, (t) => ({ subject: t.reset(), lines: [t.resetCode({ token })] }));
  },

  async 'daily-digest'(ctx, { tenantId, customerId }) {
    const { count, total } = ctx.db.get(
      'SELECT COUNT(*) AS count, COALESCE(SUM(total_cents), 0) AS total FROM orders WHERE tenant_id = ? AND customer_id = ? AND created_at >= ?',
      tenantId, customerId, ctx.now() - DAY_MS,
    );
    if (count === 0) return;
    const { currency } = getTenant(ctx.db, tenantId);
    await sendEmail(ctx, { tenantId, customerId }, (t) => ({
      subject: t.today(),
      lines: [t.count({ count }), t.total({ amount: formatMoney(total, currency) })],
    }));
  },

  // Monthly nudge about saved products, for customers who asked for such emails.
  async 'wishlist-email'(ctx, { tenantId, customerId }) {
    const names = ctx.db.all(
      `SELECT p.name FROM wishlist_items w JOIN products p ON p.id = w.product_id
       JOIN customers c ON c.tenant_id = w.tenant_id AND c.id = w.customer_id AND c.marketing = 1
       WHERE w.tenant_id = ? AND w.customer_id = ? ORDER BY w.added_at DESC LIMIT 5`,
      tenantId, customerId,
    ).map((r) => r.name);
    if (names.length) await sendEmail(ctx, { tenantId, customerId }, (t) => ({ subject: t.wishlist(), lines: names }));
  },

  async 'back-in-stock'(ctx, { tenantId }) {
    const waiting = ctx.db.all(
      `SELECT a.customer_id, a.product_id, p.name FROM stock_alerts a JOIN products p ON p.id = a.product_id
       JOIN stock_levels s ON s.tenant_id = p.tenant_id AND s.sku = p.sku AND s.quantity > 0 WHERE a.tenant_id = ?`,
      tenantId,
    );
    for (const { customer_id: customerId, product_id: productId, name } of waiting) {
      await sendEmail(ctx, { tenantId, customerId }, (t) => ({ subject: t.backInStock({ name }) }));
      ctx.db.run('DELETE FROM stock_alerts WHERE tenant_id = ? AND customer_id = ? AND product_id = ?', tenantId, customerId, productId);
    }
  },

  // Unpaid orders give their stock back after two days.
  async 'expire-orders'(ctx, { tenantId }) {
    const late = ctx.db.all("SELECT * FROM orders WHERE tenant_id = ? AND status = 'pending' AND created_at < ?", tenantId, ctx.now() - PAY_WITHIN_MS);
    for (const order of late) {
      ctx.db.transaction(() => cancel(ctx, order));
      await sendEmail(ctx, ownerOf(order), (t) => ({ subject: t.expired({ id: order.id }) }));
    }
  },

  // Hands everything that is paid to the carrier.
  async 'ship-orders'(ctx, { tenantId }) {
    const ready = ctx.db.all("SELECT * FROM orders WHERE tenant_id = ? AND status = 'paid' ORDER BY paid_at, id", tenantId);
    for (const order of ready) ctx.db.transaction(() => shipOrder(ctx, order));
  },

  // Refreshes yesterday and today, so running it at any hour is safe.
  async 'daily-sales'({ db, now }, { tenantId }) {
    for (const day of [dayOf(now() - DAY_MS), dayOf(now())]) {
      const { orders, totalCents } = salesOn(db, tenantId, day);
      db.run('INSERT OR REPLACE INTO daily_sales (tenant_id, day, orders, total_cents) VALUES (?, ?, ?, ?)', tenantId, day, orders, totalCents);
    }
  },

  async 'deliver-events'({ db, now, post }, { tenantId }) {
    const { hook_url: url, hook_secret: secret } = getTenant(db, tenantId);
    if (!url) return;
    for (const event of db.all('SELECT * FROM events WHERE tenant_id = ? AND delivered_at IS NULL ORDER BY id', tenantId)) {
      const body = JSON.stringify({ id: event.id, type: event.type, at: event.created_at, data: JSON.parse(event.data) });
      await post(url, body, { 'x-shopkit-signature': sign(secret, body) });
      db.run('UPDATE events SET delivered_at = ? WHERE id = ?', now(), event.id);
    }
  },
};

export async function runJob(ctx, job) {
  const handler = handlers[job.type];
  if (!handler) throw new Error(`no handler for ${job.type}`);
  await handler(ctx, JSON.parse(job.payload));
}

export async function runPending(ctx) {
  const jobs = ctx.db.all("SELECT * FROM jobs WHERE status = 'queued' ORDER BY id");
  for (const job of jobs) {
    const attempts = job.attempts + 1;
    let status = 'done';
    try {
      await runJob(ctx, job);
    } catch (err) {
      status = attempts >= MAX_ATTEMPTS ? 'failed' : 'queued';
      ctx.log?.(`job ${job.id} (${job.type}) attempt ${attempts}: ${err.message}`);
    }
    ctx.db.run('UPDATE jobs SET status = ?, attempts = ? WHERE id = ?', status, attempts, job.id);
  }
  return jobs.length;
}
