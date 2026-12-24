import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enqueue } from '../src/queue.js';
import { setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);

// 9 October 2025, 22:00 in New York; already the 10th in UTC.
const LATE = '2025-10-10T02:00:00Z';

async function start(timezone = 'America/New_York', at = LATE) {
  const ctx = setup();
  ok(await ctx.staff('PUT', '/staff/settings', { body: { timezone } }));
  ctx.clock.at = Date.parse(at);
  const { id } = await ctx.order();
  await ctx.pay(id);
  const daily = async (day) => ok(await ctx.staff('GET', '/staff/reports/daily', { query: day ? { day } : {} })).body;
  const chart = async () => {
    enqueue(ctx.db, 'daily-sales', { tenantId: 't1' });
    await ctx.work();
    return Object.fromEntries(ok(await ctx.staff('GET', '/staff/reports/chart')).body.days.map((d) => [d.day, d.orders]));
  };
  const accounting = async (from, to) => ok(await ctx.staff('GET', '/staff/reports/accounting.csv', { query: { from, to } })).body.trim().split('\r\n').slice(1);
  return { ...ctx, id, daily, chart, accounting };
}

test('the daily report uses the day of the shop', async () => {
  const { daily } = await start();
  assert.equal((await daily('2025-10-09')).orders, 1);
  assert.equal((await daily('2025-10-10')).orders, 0);
  assert.deepEqual([(await daily()).day, (await daily()).orders], ['2025-10-09', 1], 'today is the day in the shop');
});

test('the chart agrees with it', async () => {
  const { chart } = await start();
  const days = await chart();
  assert.equal(days['2025-10-09'], 1);
  assert.equal(days['2025-10-10'] ?? 0, 0);
});

test('so does the file for the accountant', async () => {
  const { accounting, id } = await start();
  assert.deepEqual((await accounting('2025-10-09', '2025-10-09')).map((l) => l.split(',').slice(0, 2)), [['2025-10-09', id]]);
  assert.deepEqual(await accounting('2025-10-10', '2025-10-10'), []);
});

test('the day the clocks change has twenty-five hours', async () => {
  const { daily } = await start('America/New_York', '2025-11-03T04:30:00Z'); // 2 November, 23:30
  assert.equal((await daily('2025-11-02')).orders, 1);
  assert.equal((await daily('2025-11-03')).orders, 0);
});

test('a day keeps its hours when it is looked up months later', async () => {
  const { clock, daily } = await start('America/New_York', '2025-10-10T04:30:00Z'); // 10 October, 00:30
  clock.at = Date.parse('2025-12-15T12:00:00Z');
  assert.deepEqual([(await daily('2025-10-09')).orders, (await daily('2025-10-10')).orders], [0, 1]);
});

test('a shop east of UTC', async () => {
  const { daily, chart } = await start('Asia/Tokyo', '2025-10-09T16:00:00Z'); // 10 October, 01:00
  assert.equal((await daily('2025-10-10')).orders, 1);
  assert.equal((await chart())['2025-10-10'], 1);
});
