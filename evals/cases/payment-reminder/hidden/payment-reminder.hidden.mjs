import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enqueue, runPending } from '../src/worker.js';
import { setup } from '../spec/helpers.js';

const HOUR = 60 * 60_000;

function start() {
  const ctx = setup();
  const { db, clock } = ctx;
  const order = (id, tenant, customer, hours, status = 'pending') => {
    db.run('INSERT OR IGNORE INTO customers (tenant_id, id, email, password_hash) VALUES (?, ?, ?, ?)', tenant, customer, `${tenant}-${customer}@example.com`, 'x:y');
    db.run('INSERT INTO orders (id, tenant_id, customer_id, status, total_cents, created_at) VALUES (?, ?, ?, ?, 100, ?)', id, tenant, customer, status, clock.at - hours * HOUR);
  };
  order('o-1', 't1', 'k1', 25);
  order('o-2', 't1', 'k2', 30);
  order('o-3', 't2', 'k1', 90);
  order('o-new', 't1', 'k3', 2);
  order('o-paid', 't1', 'k4', 50, 'paid');
  order('o-cancelled', 't1', 'k5', 50, 'cancelled');
  const rounds = async (mailer = ctx.worker.mailer) => { for (let i = 0; i < 4; i++) await runPending({ ...ctx.worker, mailer }); };
  const remind = async (mailer) => { enqueue(db, 'payment-reminder', {}); await rounds(mailer); };
  const sent = () => ctx.mails.map((m) => m.to).sort();
  return { ...ctx, remind, sent };
}
const DUE = ['t1-k1@example.com', 't1-k2@example.com', 't2-k1@example.com'];

test('orders waiting for more than a day are reminded', async () => {
  const { remind, sent } = start();
  await remind();
  assert.deepEqual(sent(), DUE);
});

test('the next run reminds nobody twice', async () => {
  const { clock, remind, sent } = start();
  await remind();
  clock.at += HOUR;
  await remind();
  assert.deepEqual(sent(), DUE);
});

test('a run that stops half way still ends with one reminder each', async () => {
  const { clock, mails, remind, sent } = start();
  let calls = 0;
  const flaky = {
    async send(mail) {
      calls += 1;
      if (calls === 2) throw new Error('smtp down');
      mails.push(mail);
    },
  };
  await remind(flaky);
  clock.at += HOUR;
  await remind(flaky);
  assert.deepEqual(sent(), DUE);
});
