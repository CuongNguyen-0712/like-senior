import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDb } from '../src/db.js';
import { migrateUp } from '../src/migrate.js';

test('migrations run once', () => {
  const db = openDb();
  assert.equal(migrateUp(db)[0], '001_shop');
  assert.deepEqual(migrateUp(db), []);
});
