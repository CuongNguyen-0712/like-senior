import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCustomer, addShop, setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);
const audited = async (staff, before) => assert.ok((await staff('GET', '/staff/audit')).body.entries.length > before, 'the change is in the audit log');

const MAIL = { subject: 'Giảm giá cuối tuần', text: 'Áo thun còn nửa giá.' };

// Three customers of the shop want such emails, one does not.
async function start() {
  const ctx = setup();
  const { db } = ctx;
  for (const id of ['c2', 'c3', 'c4']) addCustomer(db, 't1', id, `${id}@example.com`);
  addShop(db, 't2');
  addCustomer(db, 't2', 'c1', 'khac@example.com');
  db.run("UPDATE customers SET marketing = 1 WHERE id <> 'c4'");
  const settle = async () => { for (let i = 0; i < 6; i++) await ctx.work(); };
  const send = (body = MAIL, opts = {}) => ctx.staff('POST', '/staff/campaigns', { body, ...opts });
  const to = () => ctx.mails.map((m) => m.to).sort();
  return { ...ctx, settle, send, to };
}
const WANTED = ['an@example.com', 'c2@example.com', 'c3@example.com'];

test('customers of the shop who want such emails get it', async () => {
  const { mails, settle, send, to } = await start();
  ok(await send());
  await settle();
  assert.deepEqual(to(), WANTED);
  assert.equal(mails[0].subject, MAIL.subject);
  assert.ok(mails[0].text.includes(MAIL.text));
});

test('a failure on the way does not write to anyone twice', async () => {
  const { worker, settle, send, to } = await start();
  const { mailer } = worker;
  let failures = 0;
  worker.mailer = {
    send: async (mail) => {
      if (mail.to === 'c2@example.com' && failures++ === 0) throw new Error('mail server busy');
      return mailer.send(mail);
    },
  };
  ok(await send());
  await settle();
  assert.deepEqual(to(), WANTED);
});

test('a second campaign is a new email', async () => {
  const { settle, send, to } = await start();
  ok(await send());
  await settle();
  ok(await send());
  await settle();
  assert.equal(to().length, 6);
});

test('only staff, with a subject and a text, and it is recorded', async () => {
  const { staff, mails, settle, send } = await start();
  assert.equal((await send(MAIL, { headers: { 'x-staff-id': undefined } })).status, 401);
  assert.equal((await send({ subject: 'x' })).status, 400);
  assert.equal((await send({ text: 'x' })).status, 400);
  await settle();
  assert.equal(mails.length, 0);
  ok(await send());
  await audited(staff, 0);
});
