import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runJob, runPending } from '../src/worker.js';
import { setup } from '../spec/helpers.js';

async function start() {
  const ctx = setup();
  for (const productId of ['p1', 'p3']) {
    await ctx.call('POST', '/orders', { body: { items: [{ productId, quantity: 2 }, { productId: 'p2', quantity: 1 }] } });
    ctx.clock.at += 1000;
  }
  await runPending(ctx.worker);
  const work = async () => { for (let i = 0; i < 4; i++) await runPending(ctx.worker); };
  const read = (id, headers) => ctx.call('GET', `/orders/exports/${id}`, { headers });
  return { ...ctx, work, read };
}

test('an export is accepted at once and ready later', async () => {
  const { call, work, read } = await start();
  const { status, body } = await call('POST', '/orders/exports');
  assert.equal(status, 202);
  assert.equal(body.status, 'pending');
  const waiting = await read(body.id);
  assert.ok([200, 202].includes(waiting.status));
  assert.equal(waiting.body.status, 'pending');

  await work();
  const done = await read(body.id);
  assert.equal(done.body.status, 'ready');
  assert.equal(done.body.csv, (await call('GET', '/orders/export.csv')).body);
});

test('running the job again changes nothing', async () => {
  const { db, worker, call, work, read } = await start();
  const { body } = await call('POST', '/orders/exports');
  await work();
  const before = (await read(body.id)).body;
  await runJob(worker, db.all('SELECT * FROM jobs ORDER BY id').at(-1));
  const { status, csv } = (await read(body.id)).body;
  assert.deepEqual({ status, csv }, { status: before.status, csv: before.csv });
});

test('an export belongs to one customer', async () => {
  const { call, work, read } = await start();
  const { body } = await call('POST', '/orders/exports');
  await work();
  assert.equal((await read(body.id, { 'x-customer-id': 'c2' })).status, 404);
  assert.equal((await read(body.id, { 'x-tenant-id': 't2' })).status, 404);
  assert.ok([400, 404].includes((await read('none')).status));
  assert.equal((await call('POST', '/orders/exports', { headers: { 'x-customer-id': undefined } })).status, 401);
});
