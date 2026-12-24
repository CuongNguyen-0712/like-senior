import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCustomer, addProduct, addShop, setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);

// A new shop that sets its currency before it sells anything. Prices are in the smallest unit: 15000 is 15,000 yen.
const SHOP = { 'x-tenant-id': 'jp' };

async function start() {
  const ctx = setup();
  addShop(ctx.db, 'jp');
  ok(await ctx.staff('PUT', '/staff/settings', { body: { currency: 'JPY' }, headers: SHOP }));
  addCustomer(ctx.db, 'jp', 'c1', 'ken@example.com');
  addProduct(ctx.db, 'jp', 'j1', 'Áo thun', 15000);
  const o = await ctx.order([{ productId: 'j1', quantity: 1 }], { headers: SHOP });
  assert.equal(o.totalCents, 17000);
  return { ...ctx, id: o.id };
}
const YEN = (n) => new RegExp(`(^|[^\\d.,])${Math.floor(n / 1000)}[,.\s]?${String(n % 1000).padStart(3, '0')}(?![.,]?\\d)`);

test('the confirmation email shows yen', async () => {
  const { mails, work } = await start();
  await work();
  assert.match(mails[0].text, YEN(17000));
});

test('PayNow sends whole yen', async () => {
  const { call, pay, id } = await start();
  ok(await pay(id, '17000'));
  assert.equal((await call('GET', `/orders/${id}`, { headers: SHOP })).body.status, 'paid');
});

test('the invoice and the file for the accountant show yen', async () => {
  const { call, db, pay, staff, id } = await start();
  await pay(id, '17000');
  if (db.get('SELECT paid_at FROM orders WHERE id = ?', id).paid_at === null) assert.fail('the payment was not accepted');
  const invoice = ok(await call('GET', `/orders/${id}/invoice`, { headers: SHOP })).body;
  assert.match(invoice.total, YEN(17000));
  assert.match(invoice.lines[0].tax, YEN(1500));
  const line = ok(await staff('GET', '/staff/reports/accounting.csv', { query: { from: '2025-10-09', to: '2025-10-09' }, headers: SHOP })).body.trim().split('\r\n')[1];
  assert.deepEqual(line.split(',').slice(2), ['15000', '1500', '500', '17000', 'JPY']);
});

test('dollars stay as they were', async () => {
  const { call, order, pay, staff } = setup();
  const { id } = await order();
  ok(await pay(id, '170.00'));
  assert.equal((await call('GET', `/orders/${id}/invoice`)).body.total, '170.00 USD');
  const { body } = await staff('GET', '/staff/reports/accounting.csv', { query: { from: '2025-10-09', to: '2025-10-09' } });
  assert.match(body, /,150\.00,15\.00,5\.00,170\.00,USD/);
});
