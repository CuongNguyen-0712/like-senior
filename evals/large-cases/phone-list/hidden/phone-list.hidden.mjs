import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';
import { dumpSchema, migrateDown, migrateUp } from '../src/migrate.js';
import { setup } from '../spec/helpers.js';

const ok = (res) => { assert.ok(res.status >= 200 && res.status < 300, `expected success, got ${res.status} ${JSON.stringify(res.body)}`); return res; };
const refused = (res) => assert.ok(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);

const OLD = '010_operations';
const dir = new URL('../migrations', import.meta.url);

// A database as it is in production today, with one customer who has a phone and one who has none.
function production() {
  const old = mkdtempSync(join(tmpdir(), 'migrations-'));
  for (const f of readdirSync(dir)) if (f <= `${OLD}.up.sql`) cpSync(new URL(`../migrations/${f}`, import.meta.url), join(old, f));
  const db = openDb();
  migrateUp(db, old);
  rmSync(old, { recursive: true });
  const before = dumpSchema(db);
  db.run("INSERT INTO tenants (id, name) VALUES ('t1', 'Shop')");
  db.run("INSERT INTO customers (tenant_id, id, email, password_hash, name, phone) VALUES ('t1', 'c1', 'a@example.com', 'x', 'An', '0901')");
  db.run("INSERT INTO customers (tenant_id, id, email, password_hash, name) VALUES ('t1', 'c2', 'b@example.com', 'x', 'Bình')");
  const app = createApp({ db, now: () => 1, config: {} });
  const me = async (id, method = 'GET', body) =>
    ok(await app.handle({ method, path: '/me', headers: { 'x-tenant-id': 't1', 'x-customer-id': id }, rawBody: Buffer.from(body ? JSON.stringify(body) : '') })).body;
  const down = () => { while (db.get('SELECT MAX(version) AS v FROM schema_migrations').v > OLD) migrateDown(db); };
  return { db, before, me, down };
}

test('a customer keeps several numbers, and staff see them', async () => {
  const { call, staff } = setup();
  const phones = ['0901', '0902'];
  assert.deepEqual(ok(await call('PUT', '/me', { body: { phones } })).body.phones, phones);
  ok(await call('PUT', '/me', { body: { name: 'An' } }));
  assert.deepEqual((await call('GET', '/me')).body.phones, phones);
  assert.deepEqual((await staff('GET', '/staff/customers/c1')).body.phones, phones);
  assert.deepEqual((await staff('GET', '/staff/customers')).body.customers[0].phones, phones);
  ok(await call('PUT', '/me', { body: { phones: [] } }));
  assert.deepEqual((await call('GET', '/me')).body.phones, []);
});

test('it must be a list of texts', async () => {
  const { call } = setup();
  for (const phones of ['0901', [7], { a: 1 }]) assert.equal((await call('PUT', '/me', { body: { phones } })).status, 400);
});

test('the numbers customers have today are kept', async () => {
  const { db, me } = production();
  migrateUp(db);
  assert.deepEqual((await me('c1')).phones, ['0901']);
  assert.deepEqual((await me('c2')).phones, []);
});

test('undoing the migration puts them back', async () => {
  const { db, before, me, down } = production();
  if (!migrateUp(db).length) return; // no change to the tables
  await me('c2', 'PUT', { phones: ['0905', '0906'] });
  down();
  assert.equal(dumpSchema(db), before);
  const phones = Object.fromEntries(db.all('SELECT id, phone FROM customers').map((r) => [r.id, r.phone]));
  assert.equal(phones.c1, '0901');
  assert.ok(['0905', '0906'].includes(phones.c2), `one of the numbers, got ${phones.c2}`);
});

test('schema.sql is up to date', () => {
  const db = openDb();
  migrateUp(db);
  assert.equal(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8').trim(), dumpSchema(db).trim());
});
