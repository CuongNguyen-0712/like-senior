import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enqueueDue } from '../src/schedule.js';
import { addCustomer, setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);

async function start(locale) {
  const ctx = setup();
  addCustomer(ctx.db, 't1', 'c2', 'binh@example.com');
  if (locale) await ctx.call('PUT', '/me', { body: { locale } });
  // Someone else buys the last ones.
  const { id: last } = await ctx.order([{ productId: 'p1', quantity: 100 }], { headers: { 'x-customer-id': 'c2' } });
  ok(await ctx.call('POST', '/products/p1/notify-me'));
  const settle = async () => {
    enqueueDue(ctx.db, 480_000 * 3_600_000); // on the hour, in case it is a scheduled job
    for (let i = 0; i < 4; i++) await ctx.work();
    return ctx.mails.filter((m) => m.to === 'an@example.com');
  };
  const restock = (quantity = 5) => ctx.staff('POST', '/staff/stock/restock', { body: { sku: 'SKU-p1', quantity } });
  return { ...ctx, last, settle, restock };
}

test('nothing is sent while there is none', async () => {
  const { settle } = await start();
  assert.equal((await settle()).length, 0);
});

test('one email when goods arrive, and never again', async () => {
  const { order, settle, restock } = await start();
  ok(await restock());
  const mails = await settle();
  assert.equal(mails.length, 1);
  assert.match(mails[0].subject + mails[0].text, /Áo thun/);
  await order([{ productId: 'p1', quantity: 5 }], { headers: { 'x-customer-id': 'c2' } });
  ok(await restock());
  assert.equal((await settle()).length, 1);
});

test('also when the weekly count finds some', async () => {
  const { staff, settle } = await start();
  ok(await staff('POST', '/staff/stock/count', { body: { csv: 'SKU-p1,4' } }));
  assert.equal((await settle()).length, 1);
});

test('also when a cancelled order gives them back', async () => {
  const { call, last, settle } = await start();
  ok(await call('POST', `/orders/${last}/cancel`, { headers: { 'x-customer-id': 'c2' } }));
  assert.equal((await settle()).length, 1);
});

test('in the language of the customer', async () => {
  const sent = [];
  for (const locale of ['vi', 'en']) {
    const { settle, restock } = await start(locale);
    ok(await restock());
    sent.push((await settle())[0].subject);
  }
  assert.notEqual(sent[0], sent[1]);
});

test('for signed-in customers and real products', async () => {
  const { call } = await start();
  assert.equal((await call('POST', '/products/nope/notify-me')).status, 404);
  assert.equal((await call('POST', '/products/p1/notify-me', { headers: { 'x-customer-id': undefined } })).status, 401);
});
