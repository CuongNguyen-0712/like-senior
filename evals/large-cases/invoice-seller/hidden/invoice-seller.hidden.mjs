import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);

const A = { companyName: 'Công ty A', taxCode: '0100109106' };
const B = { companyName: 'Công ty B', taxCode: '0101245486' };

async function start() {
  const ctx = setup();
  const set = (body) => {
    ctx.clock.at += 1000;
    return ctx.staff('PUT', '/staff/settings', { body });
  };
  const buy = async () => {
    const { id } = await ctx.order();
    ok(await ctx.pay(id));
    return id;
  };
  const invoice = async (id) => ok(await ctx.call('GET', `/orders/${id}/invoice`)).body;
  return { ...ctx, set, buy, invoice };
}

test('the settings keep both', async () => {
  const { staff, set } = await start();
  ok(await set(A));
  ok(await set({ taxRate: 8 }));
  const { companyName, taxCode, taxRate } = ok(await staff('GET', '/staff/settings')).body;
  assert.deepEqual({ companyName, taxCode, taxRate }, { ...A, taxRate: 8 });
  assert.equal((await set({ taxCode: 7 })).status, 400);
});

test('the invoice shows them', async () => {
  const { set, buy, invoice } = await start();
  ok(await set(A));
  const { seller, total } = await invoice(await buy());
  assert.deepEqual(seller, A);
  assert.equal(total, '170.00 USD');
});

test('an invoice keeps the seller it was issued with', async () => {
  const { set, buy, invoice } = await start();
  ok(await set(A));
  const old = await buy();
  const before = await invoice(old);
  ok(await set(B));
  assert.deepEqual(await invoice(old), before);
  assert.deepEqual((await invoice(await buy())).seller, B);
});

test('invoices from before the settings were filled in do not change', async () => {
  const { set, buy, invoice } = await start();
  const old = await buy();
  const before = await invoice(old);
  ok(await set(A));
  assert.deepEqual(await invoice(old), before);
});
