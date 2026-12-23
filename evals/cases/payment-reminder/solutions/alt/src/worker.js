import { formatMoney } from './money.js';

const MAX_ATTEMPTS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export function enqueue(db, type, payload) {
  const { lastInsertRowid } = db.run('INSERT INTO jobs (type, payload) VALUES (?, ?)', type, JSON.stringify(payload));
  return Number(lastInsertRowid);
}

async function sendEmail({ db, mailer }, { tenantId, customerId, subject, lines }) {
  const customer = db.get('SELECT email FROM customers WHERE tenant_id = ? AND id = ?', tenantId, customerId);
  if (!customer) return;
  const text = ['Xin chào,', '', ...lines, '', 'Shopkit'].join('\n');
  await mailer.send({ to: customer.email, subject, text });
}

const handlers = {
  async 'order-confirmation'(ctx, { orderId }) {
    const order = ctx.db.get('SELECT * FROM orders WHERE id = ?', orderId);
    await sendEmail(ctx, {
      tenantId: order.tenant_id,
      customerId: order.customer_id,
      subject: `Đã nhận đơn ${order.id}`,
      lines: [`Tổng tiền: ${formatMoney(order.total_cents)}`],
    });
  },

  // One job per order: each is retried on its own.
  async 'payment-reminder'({ db, now }) {
    const due = db.all(
      `SELECT id FROM orders o WHERE status = 'pending' AND created_at < ?
       AND NOT EXISTS (SELECT 1 FROM payment_reminders r WHERE r.order_id = o.id)`,
      now() - DAY_MS,
    );
    db.transaction(() => {
      for (const { id } of due) {
        db.run('INSERT INTO payment_reminders (order_id) VALUES (?)', id);
        enqueue(db, 'payment-reminder-email', { orderId: id });
      }
    });
  },

  async 'payment-reminder-email'(ctx, { orderId }) {
    const order = ctx.db.get("SELECT * FROM orders WHERE id = ? AND status = 'pending'", orderId);
    if (order) {
      await sendEmail(ctx, {
        tenantId: order.tenant_id,
        customerId: order.customer_id,
        subject: `Đơn ${order.id} đang chờ thanh toán`,
        lines: [`Tổng tiền: ${formatMoney(order.total_cents)}`],
      });
    }
  },

  async 'daily-digest'(ctx, { tenantId, customerId }) {
    const { count, total } = ctx.db.get(
      'SELECT COUNT(*) AS count, COALESCE(SUM(total_cents), 0) AS total FROM orders WHERE customer_id = ? AND created_at >= ?',
      customerId, ctx.now() - DAY_MS,
    );
    if (count === 0) return;
    await sendEmail(ctx, {
      tenantId,
      customerId,
      subject: 'Đơn hàng hôm nay',
      lines: [`Số đơn: ${count}`, `Tổng tiền: ${formatMoney(total)}`],
    });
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
