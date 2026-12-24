import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enqueue } from '../src/queue.js';
import { setup } from './helpers.js';

test('sales are counted on the day of payment', async () => {
  const { clock, db, order, pay, staff, work } = setup();
  const first = await order();
  clock.at += 24 * 60 * 60 * 1000;
  await pay(first.id);
  const cancelled = await order();
  await pay(cancelled.id);
  await staff('POST', `/staff/orders/${cancelled.id}/cancel`);

  const daily = async (day) => (await staff('GET', '/staff/reports/daily', { query: { day } })).body;
  assert.deepEqual(await daily('2025-10-09'), { day: '2025-10-09', orders: 0, totalCents: 0 });
  assert.deepEqual(await daily('2025-10-10'), { day: '2025-10-10', orders: 1, totalCents: 17000 });
  enqueue(db, 'daily-sales', { tenantId: 't1' });
  await work();
  assert.deepEqual((await staff('GET', '/staff/reports/chart')).body.days, [await daily('2025-10-09'), await daily('2025-10-10')]);
  const csv = (await staff('GET', '/staff/reports/accounting.csv', { query: { from: '2025-10-10', to: '2025-10-10' } })).body;
  assert.equal(csv, `date,order_id,net,tax,shipping,total,currency\r\n2025-10-10,${first.id},150.00,15.00,5.00,170.00,USD\r\n`);
  assert.deepEqual((await staff('GET', '/staff/reports/top-products')).body.products, [{ sku: 'SKU-p1', name: 'Áo thun', sold: 1, revenueCents: 15000 }]);
});
