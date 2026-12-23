import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIGRATIONS = fileURLToPath(new URL('../migrations', import.meta.url));

function applied(db) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY)');
  return db.all('SELECT version FROM schema_migrations ORDER BY version').map((r) => r.version);
}

export function migrateUp(db, dir = MIGRATIONS) {
  const done = new Set(applied(db));
  const pending = readdirSync(dir)
    .filter((f) => f.endsWith('.up.sql'))
    .map((f) => f.slice(0, -'.up.sql'.length))
    .filter((version) => !done.has(version))
    .sort();
  for (const version of pending) {
    db.transaction(() => {
      db.exec(readFileSync(join(dir, `${version}.up.sql`), 'utf8'));
      db.run('INSERT INTO schema_migrations (version) VALUES (?)', version);
    });
  }
  return pending;
}

// Undo the most recent migration.
export function migrateDown(db, dir = MIGRATIONS) {
  const version = applied(db).at(-1);
  if (!version) return null;
  db.transaction(() => {
    db.exec(readFileSync(join(dir, `${version}.down.sql`), 'utf8'));
    db.run('DELETE FROM schema_migrations WHERE version = ?', version);
  });
  return version;
}

export function dumpSchema(db) {
  const rows = db.all(
    "SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name <> 'schema_migrations' ORDER BY type DESC, name",
  );
  return rows.map((r) => `${r.sql};`).join('\n\n') + '\n';
}
