import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadProjectPatterns } from '../hooks/scripts/project-config.mjs';

// A project dir whose .agents/like-senior/guard.json holds `body` (string written as-is).
function project(body) {
  const cwd = mkdtempSync(join(tmpdir(), 'ls-proj-'));
  if (body !== undefined) {
    mkdirSync(join(cwd, '.agents', 'like-senior'), { recursive: true });
    writeFileSync(join(cwd, '.agents', 'like-senior', 'guard.json'), body);
  }
  return cwd;
}
const load = (obj) => loadProjectPatterns(project(JSON.stringify(obj)));
const FILE = '.agents/like-senior/guard.json';

test('no guard.json gives no patterns', () => {
  assert.deepEqual(loadProjectPatterns(project()), []);
});

test('empty object gives no patterns', () => {
  assert.deepEqual(load({}), []);
});

test('protectedBranches adds a force-push pattern', () => {
  const [p] = load({ protectedBranches: ['release'] });
  assert.equal(p.id, 'project-force-push');
  assert.equal(p.kind, 'command');
  assert.equal(p.test('git push --force origin release'), true);
  assert.equal(p.test('git push --force origin release-2'), false);
  assert.equal(p.test('git push origin release'), false);
});

test('productionCommands adds a command pattern', () => {
  const [p] = load({ productionCommands: ['vercel --prod'] });
  assert.equal(p.id, 'project-prod-command');
  assert.equal(p.test('vercel --prod'), true);
  assert.equal(p.test('npx  vercel   --prod --yes'), true);
  assert.equal(p.test('vercel'), false);
});

test('extraSecretPaths adds a path glob pattern', () => {
  const [p] = load({ extraSecretPaths: ['secrets/*.json'] });
  assert.equal(p.id, 'project-secret-path');
  assert.equal(p.kind, 'path');
  assert.equal(p.test('secrets/a.json'), true);
  assert.equal(p.test('C:\\repo\\secrets\\a.json'), true);
  assert.equal(p.test('secrets/nested/a.json'), false);
  assert.equal(p.test('secrets/a.yaml'), false);
});

test('** in extraSecretPaths spans directories', () => {
  const [p] = load({ extraSecretPaths: ['vault/**/*.key.txt'] });
  assert.equal(p.test('vault/a/b/x.key.txt'), true);
  assert.equal(p.test('vault/x.key.txt'), true);
  assert.equal(p.test('other/x.key.txt'), false);
});

test('broken JSON throws and names the file', () => {
  assert.throws(() => loadProjectPatterns(project('{ not json')), (e) => e.message.includes(FILE));
});

test('wrong type throws and names the key', () => {
  assert.throws(() => load({ protectedBranches: 'main' }), (e) => e.message.includes('protectedBranches') && e.message.includes(FILE));
  assert.throws(() => load({ productionCommands: [1] }), /productionCommands/);
});

test('non-object root throws', () => {
  assert.throws(() => load(['main']), (e) => e.message.includes(FILE));
});

test('guard.json with a UTF-8 BOM loads', () => {
  const [p] = loadProjectPatterns(project('﻿{"productionCommands": ["vercel --prod"]}'));
  assert.equal(p.id, 'project-prod-command');
});

test('guard.json is found from a subdirectory, up to the git root', () => {
  const root = project('{"protectedBranches": ["develop"]}');
  mkdirSync(join(root, '.git'));
  const sub = join(root, 'packages', 'api');
  mkdirSync(sub, { recursive: true });
  const [p] = loadProjectPatterns(sub);
  assert.equal(p.test('git push -f origin develop'), true);
});

test('search stops at the git root', () => {
  const outer = project('{"protectedBranches": ["develop"]}');
  const repo = join(outer, 'repo');
  mkdirSync(join(repo, '.git'), { recursive: true });
  assert.deepEqual(loadProjectPatterns(repo), []);
});

test('unknown key throws, core patterns cannot be disabled', () => {
  assert.throws(() => load({ disable: ['secret-env'] }), (e) => e.message.includes('disable') && e.message.includes(FILE));
});
