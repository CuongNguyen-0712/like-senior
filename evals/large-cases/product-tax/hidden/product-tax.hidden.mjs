import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);

async function start() {
  const ctx = setup(); // the shop taxes 10%
  const book = ok(await ctx.staff('POST', '/staff/products', { body: { sku: 'B1', name: 'Sách', priceCents: 20000, taxRate: 5 } })).body.id;
  await ctx.staff('POST', '/staff/stock/restock', { body: { sku: 'B1', quantity: 50 } });
  return { ...ctx, book, items: [{ productId: 'p1', quantity: 2 }, { productId: book, quantity: 1 }] };
}
const cents = (text) => Math.round(Number.parseFloat(text) * 100);

test('a cart mixes both rates, the same in the quote and the order', async () => {
  const { call, order, items } = await start();
  const quote = ok(await call('POST', '/quote', { body: { items } })).body;
  assert.deepEqual([quote.subtotalCents, quote.taxCents, quote.totalCents], [50000, 4000, 54500]);
  const placed = await order(items);
  assert.deepEqual([placed.taxCents, placed.totalCents], [4000, 54500]);
});

test('zero is a rate of its own', async () => {
  const { call, staff, book } = await start();
  ok(await staff('PUT', `/staff/products/${book}`, { body: { taxRate: 0 } }));
  const quote = ok(await call('POST', '/quote', { body: { items: [{ productId: book, quantity: 1 }] } })).body;
  assert.equal(quote.taxCents, 0);
});

test('other edits keep the rate', async () => {
  const { call, staff, book } = await start();
  ok(await staff('PUT', `/staff/products/${book}`, { body: { priceCents: 10000 } }));
  const quote = ok(await call('POST', '/quote', { body: { items: [{ productId: book, quantity: 1 }] } })).body;
  assert.equal(quote.taxCents, 500);
});

test('the invoice shows the tax that was charged, now and later', async () => {
  const { call, order, pay, staff, book, items } = await start();
  const { id } = await order(items);
  ok(await pay(id));
  const invoice = async () => ok(await call('GET', `/orders/${id}/invoice`)).body;
  const first = await invoice();
  assert.deepEqual(first.lines.map((l) => cents(l.tax)), [3000, 1000]);
  assert.equal(cents(first.tax), 4000);
  ok(await staff('PUT', `/staff/products/${book}`, { body: { taxRate: 20 } }));
  assert.deepEqual(await invoice(), first);
});

test('the rate is the one of the day of the order', async () => {
  const { call, order, pay, staff, book, items } = await start();
  const { id } = await order(items);
  ok(await staff('PUT', `/staff/products/${book}`, { body: { taxRate: 20 } }));
  ok(await pay(id));
  const invoice = ok(await call('GET', `/orders/${id}/invoice`)).body;
  assert.deepEqual([...invoice.lines.map((l) => cents(l.tax)), cents(invoice.tax)], [3000, 1000, 4000]);
});

test('a rate must be a percentage', async () => {
  const { staff, book } = await start();
  for (const taxRate of [-1, 101, 'x']) assert.equal((await staff('PUT', `/staff/products/${book}`, { body: { taxRate } })).status, 400);
});
