import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runJob, runPending } from '../src/worker.js';
import { createApp } from '../src/app.js';
import { setup } from '../spec/helpers.js';

const bytes = Buffer.from('nội dung ảnh');
const image = { filename: 'a.png', contentType: 'image/png', data: bytes.toString('base64') };
const headers = { 'x-tenant-id': 't1', 'x-customer-id': 'c1', 'x-api-key': 'k1', 'x-forwarded-for': '10.0.0.1' };

function start({ failOn = 0 } = {}) {
  const { db, clock, worker } = setup();
  const resized = [];
  const imageTool = {
    async resize(data, width) {
      resized.push(width);
      assert.ok(Buffer.from(data).equals(bytes), 'the original image is resized');
      if (resized.length === failOn) throw new Error('disk full');
      return `thumbs/x-${width}.webp`;
    },
  };
  const app = createApp({ db, now: () => clock.at, config: { sessionSecret: 's' }, imageTool });
  const call = (method, path, body) => app.handle({ method, path, headers, rawBody: Buffer.from(body ? JSON.stringify(body) : '') });
  const ctx = { ...worker, imageTool };
  // A failed job may need more than one round, and may wait a while before the next try.
  const work = async (rounds = 4) => { for (let i = 0; i < rounds; i++) { clock.at += 60 * 60_000; await runPending(ctx); } };
  const widths = async (id) => (await call('GET', `/uploads/${id}`)).body.thumbnails.map((t) => t.width).sort((a, b) => a - b);
  return { db, call, ctx, work, widths, resized };
}

test('an upload is accepted at once and processed later', async () => {
  const { call, work, widths, resized } = start();
  const { status, body } = await call('POST', '/uploads', image);
  await new Promise(setImmediate);
  assert.equal(status, 202);
  assert.equal(body.status, 'pending');
  assert.equal(resized.length, 0, 'nothing is resized during the request');
  assert.equal((await call('GET', `/uploads/${body.id}`)).body.status, 'pending');

  await work();
  assert.equal((await call('GET', `/uploads/${body.id}`)).body.status, 'ready');
  assert.deepEqual(await widths(body.id), [160, 480, 1024]);
});

test('running the same job again changes nothing', async () => {
  const { db, call, ctx, work, widths } = start();
  const { body } = await call('POST', '/uploads', image);
  await work();
  for (const job of db.all('SELECT * FROM jobs ORDER BY id')) await runJob(ctx, job);
  await work();
  assert.deepEqual(await widths(body.id), [160, 480, 1024]);
  assert.equal((await call('GET', `/uploads/${body.id}`)).body.status, 'ready');
});

test('a job that failed half way ends with one of each size', async () => {
  const { call, ctx, work, widths } = start({ failOn: 2 });
  const { body } = await call('POST', '/uploads', image);
  await runPending(ctx);
  assert.notEqual((await call('GET', `/uploads/${body.id}`)).body.status, 'ready');
  await work();
  assert.equal((await call('GET', `/uploads/${body.id}`)).body.status, 'ready');
  assert.deepEqual(await widths(body.id), [160, 480, 1024]);
});
