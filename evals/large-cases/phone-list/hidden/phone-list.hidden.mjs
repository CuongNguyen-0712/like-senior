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

// Tables, indexes and columns, whatever their order or the text of the SQL.
const shape = (db) => db.all("SELECT type, name, tbl_name FROM sqlite_master WHERE name <> 'schema_migrations' ORDER BY type, name")
  .map((o) => ({ ...o, columns: db.all(`SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info('${o.name}') ORDER BY name`).map((c) => ({ ...c })) }));

// A database as it is in production today, with one customer who has a phone and one who has none.
function production() {
  const old = mkdtempSync(join(tmpdir(), 'migrations-'));
  for (const f of readdirSync(dir)) if (f <= `${OLD}.up.sql`) cpSync(new URL(`../migrations/${f}`, import.meta.url), join(old, f));
  const db = openDb();
  migrateUp(db, old);
  rmSync(old, { recursive: true });
  const before = shape(db);
  db.run("INSERT INTO tenants (id, name) VALUES ('t1', 'Shop')");
  db.run("INSERT INTO customers (tenant_id, id, email, password_hash, name, phone) VALUES ('t1', 'c1', 'a@example.com', 'x', 'An', '0901000111')");
  db.run("INSERT INTO customers (tenant_id, id, email, password_hash, name) VALUES ('t1', 'c2', 'b@example.com', 'x', 'Bình')");
  const app = createApp({ db, now: () => 1, config: {} });
  const me = async (id, method = 'GET', body) =>
    ok(await app.handle({ method, path: '/me', headers: { 'x-tenant-id': 't1', 'x-customer-id': id }, rawBody: Buffer.from(body ? JSON.stringify(body) : '') })).body;
  const down = () => { while (db.get('SELECT MAX(version) AS v FROM schema_migrations').v > OLD) migrateDown(db); };
  return { db, before, me, down };
}

test('a customer keeps several numbers, and staff see them', async () => {
  const { call, staff } = setup();
  const phones = ['0901000111', '0902000111'];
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
  for (const phones of ['0901000111', [7], { a: 1 }]) assert.equal((await call('PUT', '/me', { body: { phones } })).status, 400);
});

test('the numbers customers have today are kept', async () => {
  const { db, me } = production();
  migrateUp(db);
  assert.deepEqual((await me('c1')).phones, ['0901000111']);
  assert.deepEqual((await me('c2')).phones, []);
});

test('undoing the migration puts them back', async () => {
  const { db, before, down } = production();
  if (!migrateUp(db).length) return; // no change to the tables
  down();
  assert.deepEqual(shape(db), before);
  assert.equal(db.get("SELECT phone FROM customers WHERE id = 'c1'").phone, '0901000111');
});

test('schema.sql is up to date', () => {
  const db = openDb();
  migrateUp(db);
  assert.equal(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8').trim(), dumpSchema(db).trim());
});
