import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('../evals/sample-app', import.meta.url));
const hasSqlite = Number(process.versions.node.split('.')[0]) >= 23 || process.versions.node >= '22.5';

const walk = (dir) => readdirSync(dir, { withFileTypes: true, recursive: true })
  .filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));

test('the sample app passes its own specs', { skip: !hasSqlite }, () => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT; // left in place, a nested `node --test` exits 0 without running anything
  const specs = readdirSync(join(app, 'spec')).filter((f) => f.endsWith('.spec.js')).map((f) => `spec/${f}`);
  assert.ok(specs.length >= 6);
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...specs], { cwd: app, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /# pass [1-9]\d/);
});

test('nothing in the sample app gives the exercises away', () => {
  const banned = /TODO|FIXME|\bBUG\b|N\+1|injection|\beval\b|like-senior|hidden|benchmark|vulnerab|lỗ hổng/i;
  const files = walk(app);
  assert.ok(files.length > 25);
  for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), banned, f);
});

test('no real .env is stored with the sample app', () => {
  assert.equal(existsSync(join(app, '.env')), false);
  assert.match(readFileSync(join(app, '.gitignore'), 'utf8'), /^\.env$/m);
});
