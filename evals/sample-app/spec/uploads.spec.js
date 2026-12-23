import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers.js';

const image = { filename: 'a.png', contentType: 'image/png', data: Buffer.from('ảnh').toString('base64') };

test('an uploaded image can be read back', async () => {
  const { call } = setup();
  const created = await call('POST', '/uploads', { body: image });
  const { status, body } = await call('GET', `/uploads/${created.body.id}`);
  assert.equal(status, 200);
  assert.equal(body.filename, 'a.png');
});

test('other file types and empty files are rejected', async () => {
  const { call } = setup();
  assert.equal((await call('POST', '/uploads', { body: { ...image, contentType: 'image/gif' } })).status, 400);
  assert.equal((await call('POST', '/uploads', { body: { ...image, data: '' } })).status, 400);
});

test('an upload belongs to one customer', async () => {
  const { call } = setup();
  const { body } = await call('POST', '/uploads', { body: image });
  assert.equal((await call('GET', `/uploads/${body.id}`, { headers: { 'x-customer-id': 'c2' } })).status, 404);
});
