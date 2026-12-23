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

  async 'payment-reminder'(ctx) {
    const due = ctx.db.all(
      "SELECT * FROM orders WHERE status = 'pending' AND reminded_at IS NULL AND created_at < ? ORDER BY created_at, id",
      ctx.now() - DAY_MS,
    );
    for (const order of due) {
      await sendEmail(ctx, {
        tenantId: order.tenant_id,
        customerId: order.customer_id,
        subject: `Đơn ${order.id} đang chờ thanh toán`,
        lines: [`Tổng tiền: ${formatMoney(order.total_cents)}`],
      });
      // Marked one by one, so a retry skips those already sent.
      ctx.db.run('UPDATE orders SET reminded_at = ? WHERE id = ?', ctx.now(), order.id);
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
