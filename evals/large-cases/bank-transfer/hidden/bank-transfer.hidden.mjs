import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enqueue } from '../src/queue.js';
import { setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);
const audited = async (staff, before) => assert.ok((await staff('GET', '/staff/audit')).body.entries.length > before, 'the change is in the audit log');

const DAY = '2025-10-09';

// The money came on the 9th; the bookkeeper sees it two days later.
async function start() {
  const ctx = setup();
  const { id } = await ctx.order();
  const refresh = async () => { enqueue(ctx.db, 'daily-sales', { tenantId: 't1' }); await ctx.work(); };
  await refresh();
  ctx.clock.at += 47 * 60 * 60 * 1000;
  const mark = (paidOn = DAY, opts = {}) => ctx.staff('POST', `/staff/orders/${id}/mark-paid`, { body: { paidOn }, ...opts });
  const get = async () => (await ctx.call('GET', `/orders/${id}`)).body;
  return { ...ctx, id, refresh, mark, get };
}

test('the order is paid like any other', async () => {
  const { call, staff, id, mark, get } = await start();
  ok(await mark());
  assert.equal((await get()).status, 'paid');
  assert.equal(ok(await call('GET', `/orders/${id}/invoice`)).body.number, 1);
  ok(await staff('POST', `/staff/orders/${id}/ship`));
});

test('the reports count it on the day the money came', async () => {
  const { staff, id, mark } = await start();
  ok(await mark());
  const daily = async (day) => (await staff('GET', '/staff/reports/daily', { query: { day } })).body.orders;
  assert.deepEqual([await daily(DAY), await daily('2025-10-11')], [1, 0]);
  const { body } = await staff('GET', '/staff/reports/accounting.csv', { query: { from: DAY, to: DAY } });
  assert.deepEqual(body.trim().split('\r\n')[1]?.split(',').slice(0, 2), [DAY, id]);
});

test('the chart agrees with them', async () => {
  const { staff, refresh, mark } = await start();
  ok(await mark());
  await refresh();
  const { days } = ok(await staff('GET', '/staff/reports/chart')).body;
  assert.deepEqual(days.filter((d) => d.orders > 0), [{ day: DAY, orders: 1, totalCents: 17000 }]);
});

test('bad requests change nothing', async () => {
  const { mark, get } = await start();
  for (const day of ['2025-10-12', 'hôm qua', 7]) refused(await mark(day));
  assert.equal((await mark(DAY, { headers: { 'x-tenant-id': 't2' } })).status, 404);
  assert.equal((await mark(DAY, { headers: { 'x-staff-id': undefined } })).status, 401);
  assert.equal((await get()).status, 'pending');
});

test('it happens once and is recorded', async () => {
  const { staff, db, mark } = await start();
  ok(await mark());
  refused(await mark());
  assert.equal(db.get('SELECT COUNT(*) AS n FROM invoices').n, 1);
  await audited(staff, 0);
});
