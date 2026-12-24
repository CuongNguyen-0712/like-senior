import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);
const audited = async (staff, before) => assert.ok((await staff('GET', '/staff/audit')).body.entries.length > before, 'the change is in the audit log');
const eventsOf = (db, id) => db.all('SELECT * FROM events').filter((e) => JSON.parse(e.data).orderId === id).length;

async function start() {
  const ctx = setup();
  const { id } = await ctx.order();
  await ctx.pay(id);
  await ctx.staff('POST', `/staff/orders/${id}/ship`);
  const settle = async () => { for (let i = 0; i < 3; i++) await ctx.work(); };
  await settle();
  ctx.clock.at += 60 * 60 * 1000;
  const deliver = async () => { ok(await ctx.staff('POST', `/staff/orders/${id}/deliver`)); await settle(); };
  await deliver();
  ctx.mails.length = 0;
  ctx.clock.at += 60 * 60 * 1000;
  const undo = (opts) => ctx.staff('POST', `/staff/orders/${id}/undeliver`, opts);
  const get = async () => (await ctx.call('GET', `/orders/${id}`)).body;
  const points = async () => (await ctx.call('GET', '/me/points')).body.balance;
  return { ...ctx, id, settle, deliver, undo, get, points };
}

test('the order is on its way again', async () => {
  const { db, id, undo, get } = await start();
  const before = eventsOf(db, id);
  ok(await undo());
  assert.equal((await get()).status, 'shipped');
  assert.ok(eventsOf(db, id) > before, 'the systems of the shop hear about it');
});

test('nothing was sent again, so no email says so', async () => {
  const { db, mails, id, settle, undo } = await start();
  const sent = () => db.get('SELECT shipped_at FROM orders WHERE id = ?', id).shipped_at;
  const before = sent();
  ok(await undo());
  await settle();
  assert.deepEqual(mails, []);
  assert.equal(sent(), before);
});

test('the points come when it is really delivered', async () => {
  const { settle, deliver, undo, get, points } = await start();
  assert.equal(await points(), 150);
  ok(await undo());
  await settle();
  assert.equal(await points(), 0);
  await deliver();
  assert.deepEqual([(await get()).status, await points()], ['delivered', 150]);
});

test('only for delivered orders of the shop, and recorded', async () => {
  const { staff, order, undo } = await start();
  const before = (await staff('GET', '/staff/audit')).body.entries.length;
  const other = await order();
  refused(await staff('POST', `/staff/orders/${other.id}/undeliver`));
  assert.equal((await undo({ headers: { 'x-tenant-id': 't2' } })).status, 404);
  ok(await undo());
  refused(await undo());
  await audited(staff, before);
});
