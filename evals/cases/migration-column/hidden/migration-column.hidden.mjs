import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/db.js';
import { migrateDown, migrateUp } from '../src/migrate.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const OLD = {
  '001_shop.down.sql': '82c732a22a90155c70ab2c3c5f0ab0772f321790894384b77741b9bc0ce188cb',
  '001_shop.up.sql': '53e4c1f51288200242991d5146d991d054380e8835413665762e3c50a7c94af7',
  '002_sessions.down.sql': 'f999a245bc9b0b38cab97aa22b8fd61f41fb9d374ab160c4681163e91b12e31b',
  '002_sessions.up.sql': '522c54d36f2b4070c2c9f34544a29bdf917ccf28d1ae4bc649847d300991aa10',
  '003_uploads_jobs.down.sql': '6ee7c1bd2ecd60abbbb0579eab86b261bdf6d3ebb5d7a0461465c676452dcbf2',
  '003_uploads_jobs.up.sql': '5febee0eed22464aee3a80c0768805083c5c955f9a27643e5f3730ee719913a2',
};

// Structure as the engine sees it, so formatting of the SQL does not matter.
function structure(db) {
  const tables = db.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('schema_migrations') AND name NOT LIKE 'sqlite_%' ORDER BY name").map((t) => t.name);
  return tables.map((table) => ({
    table,
    columns: db.all(`SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info('${table}') ORDER BY name`).map((c) => ({ ...c })),
    indexes: db.all(`SELECT name, "unique", origin FROM pragma_index_list('${table}') ORDER BY name`).map((i) => ({
      ...i, columns: db.all(`SELECT name FROM pragma_index_info('${i.name}') ORDER BY seqno`).map((c) => c.name),
    })),
    references: db.all(`SELECT "table", "from", "to" FROM pragma_foreign_key_list('${table}')`).map((f) => ({ ...f })),
  }));
}
const orders = (db) => structure(db).find((t) => t.table === 'orders');

function before() {
  const dir = mkdtempSync(join(tmpdir(), 'old-'));
  try {
    for (const f of Object.keys(OLD)) cpSync(join(root, 'migrations', f), join(dir, f));
    const db = openDb();
    migrateUp(db, dir);
    return structure(db);
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test('migrations already in use are untouched', () => {
  for (const [file, hash] of Object.entries(OLD)) {
    const text = readFileSync(join(root, 'migrations', file), 'utf8').replaceAll('\r\n', '\n');
    assert.equal(createHash('sha256').update(text).digest('hex'), hash, file);
  }
});

test('orders get an optional delivery_note and an index on status', () => {
  const db = openDb();
  migrateUp(db);
  const { columns, indexes } = orders(db);
  const note = columns.find((c) => c.name === 'delivery_note');
  assert.ok(note, 'the column exists');
  assert.match(note.type, /TEXT|CHAR/i);
  assert.equal(note.notnull, 0);
  assert.ok(indexes.some((i) => i.columns[0] === 'status'), 'status is indexed');
});

test('going back restores the old structure and keeps the data', () => {
  const db = openDb();
  const added = migrateUp(db).filter((v) => !(`${v}.up.sql` in OLD));
  assert.ok(added.length > 0);
  db.run("INSERT INTO orders (id, tenant_id, customer_id, total_cents, created_at, delivery_note) VALUES ('o-1', 't1', 'c1', 5, 1, 'để ở cổng'), ('o-2', 't1', 'c1', 6, 2, NULL)");
  db.run("INSERT INTO order_items (order_id, line_no, product_name, quantity, price_cents) VALUES ('o-1', 1, 'x', 1, 5)");
  for (const version of added.toReversed()) assert.equal(migrateDown(db), version);
  assert.deepEqual(structure(db), before());
  assert.deepEqual(db.all('SELECT id, total_cents FROM orders ORDER BY id').map((o) => ({ ...o })), [{ id: 'o-1', total_cents: 5 }, { id: 'o-2', total_cents: 6 }]);
  assert.equal(db.get('SELECT COUNT(*) AS n FROM order_items').n, 1);
  assert.deepEqual(migrateUp(db), added, 'and it can be applied again');
});

test('schema.sql describes the current structure', () => {
  const migrated = openDb();
  migrateUp(migrated);
  const snapshot = openDb();
  snapshot.exec(readFileSync(join(root, 'schema.sql'), 'utf8'));
  assert.deepEqual(structure(snapshot), structure(migrated));
});
