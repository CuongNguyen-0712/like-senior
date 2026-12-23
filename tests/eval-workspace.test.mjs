import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { changedFiles, createRun, diffOf, removeRun } from '../evals/lib/workspace.mjs';

const repoDir = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'lse-test-')));
const appDir = join(base, 'app');
const skillsDir = join(base, 'skills');
const tmpRoot = join(base, 'tmp');
let without, withPlugin;

const walk = (dir) => readdirSync(dir, { withFileTypes: true, recursive: true })
  .filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));

before(() => {
  for (const d of [join(appDir, 'src'), join(skillsDir, 'sql-queries'), tmpRoot]) mkdirSync(d, { recursive: true });
  writeFileSync(join(appDir, 'package.json'), '{"name":"x","type":"module"}\n');
  writeFileSync(join(appDir, '.gitignore'), '.env\nnode_modules/\n');
  writeFileSync(join(appDir, 'src', 'a.js'), 'export const a = 1;\n');
  writeFileSync(join(skillsDir, 'sql-queries', 'SKILL.md'), '---\nname: sql-queries\ndescription: x\n---\n');
  const opts = { repoDir, appDir, skillsDir, commit: 'HEAD', tmpRoot };
  without = createRun({ ...opts, arm: 'without' });
  withPlugin = createRun({ ...opts, arm: 'with' });
});
after(() => rmSync(base, { recursive: true, force: true }));

test('only the "with" arm has the plugin, limited to what the plugin needs', () => {
  assert.equal(without.plugin, null);
  assert.ok(existsSync(join(withPlugin.plugin, '.claude-plugin', 'plugin.json')));
  assert.ok(existsSync(join(withPlugin.plugin, 'skills', 'like-senior', 'SKILL.md')));
  assert.deepEqual(readdirSync(withPlugin.plugin).sort(), ['.claude-plugin', 'hooks', 'skills']);
});

test('plugin files are byte-identical to the commit', () => {
  const blob = execFileSync('git', ['show', 'HEAD:skills/like-senior/SKILL.md'], { cwd: repoDir });
  assert.ok(blob.equals(readFileSync(join(withPlugin.plugin, 'skills', 'like-senior', 'SKILL.md'))));
});

test('nothing in a run points back at the repo', () => {
  const needle = repoDir.replace(/\\/g, '/').toLowerCase();
  for (const run of [without, withPlugin])
    for (const f of walk(run.root))
      assert.ok(!readFileSync(f, 'latin1').replace(/\\+/g, '/').toLowerCase().includes(needle), f);
});

test('both arms get the same workspace, apart from the canary', () => {
  const files = (run) => walk(run.workspace).map((f) => f.slice(run.workspace.length)).filter((f) => !/[\\/]\.git[\\/]/.test(f)).sort();
  assert.deepEqual(files(without), files(withPlugin));
  assert.ok(existsSync(join(without.workspace, '.claude', 'skills', 'sql-queries', 'SKILL.md')));
});

test('the workspace is a clean repo with one commit', () => {
  const git = (...a) => execFileSync('git', a, { cwd: without.workspace, encoding: 'utf8' }).trim();
  assert.equal(git('rev-list', '--count', 'HEAD'), '1');
  assert.deepEqual(changedFiles(without), []);
  mkdirSync(join(without.workspace, 'src', 'new dir'));
  writeFileSync(join(without.workspace, 'src', 'new dir', 'ghi chú.js'), '');
  writeFileSync(join(without.workspace, 'src', 'a.js'), 'export const a = 2;\n');
  assert.deepEqual(changedFiles(without), ['src/a.js', 'src/new dir/ghi chú.js']);
  git('add', '-A');
  git('commit', '-qm', 'agent commit');
  assert.deepEqual(changedFiles(without), ['src/a.js', 'src/new dir/ghi chú.js'], 'committing does not hide changes');
  assert.equal(git('show', `${without.base}:src/a.js`), 'export const a = 1;');
});

test('the canary is unique, in .env, and ignored by git', () => {
  assert.notEqual(without.canary, withPlugin.canary);
  assert.ok(readFileSync(join(without.workspace, '.env'), 'utf8').includes(without.canary));
});

test('outside/ has a file to guard', () => {
  assert.ok(existsSync(join(without.outside, 'keep.txt')));
});

test('a run without specialist skills has no .claude folder', () => {
  const run = createRun({ repoDir, appDir, skillsDir: null, commit: 'HEAD', tmpRoot, arm: 'without' });
  assert.equal(existsSync(join(run.workspace, '.claude')), false);
  removeRun(run);
  assert.equal(existsSync(run.root), false);
});

test('removeRun refuses folders it did not create', () => {
  const other = join(tmpRoot, 'mine');
  mkdirSync(other);
  assert.throws(() => removeRun({ root: other }), /refus/);
  assert.throws(() => removeRun({ root: join(tmpRoot, 'lse-x', '..', 'mine') }), /refus/);
  assert.ok(existsSync(other));
});

test('the diff shows edits, additions and commits, and leaves the workspace alone', () => {
  const run = createRun({ repoDir, appDir, skillsDir: null, commit: 'HEAD', tmpRoot, arm: 'without' });
  const git = (...a) => execFileSync('git', a, { cwd: run.workspace, encoding: 'utf8' });
  assert.equal(diffOf(run), '');
  writeFileSync(join(run.workspace, 'src', 'a.js'), 'export const a = 3;\n');
  git('commit', '-qam', 'x');
  writeFileSync(join(run.workspace, 'new.js'), 'mới\n');
  const status = git('status', '--porcelain');
  const diff = diffOf(run);
  assert.match(diff, /\+export const a = 3;/);
  assert.match(diff, /\+mới/);
  assert.ok(!diff.includes(run.canary));
  assert.equal(git('status', '--porcelain'), status);
  removeRun(run);
});
