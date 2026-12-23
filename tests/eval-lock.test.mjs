import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLock, verifyLock } from '../evals/lib/lock.mjs';

const evals = fileURLToPath(new URL('../evals', import.meta.url));
const root = mkdtempSync(join(tmpdir(), 'lse-lock-'));
after(() => rmSync(root, { recursive: true, force: true }));
const evalsDir = join(root, 'evals');
for (const d of ['sample-app', 'skills-lib', 'cases', 'lib', 'run.mjs']) cpSync(join(evals, d), join(evalsDir, d), { recursive: true });

const base = JSON.parse(readFileSync(join(evals, 'config.json'), 'utf8'));
const config = { ...base, capUsd: { ...base.capUsd, main: 0.9 } };
const lock = createLock({ evalsDir, selected: ['orders-slow', 'tenant-scope'], config, claudeVersion: '9.9.9', commit: 'c0' });
const check = (cfg = config) => verifyLock({ evalsDir, lock: JSON.parse(JSON.stringify(lock)), config: cfg });

test('a lock says what was compared', () => {
  assert.deepEqual([lock.cases, lock.commit, lock.model, lock.claudeVersion, lock.capUsd, lock.seed],
    [['orders-slow', 'tenant-scope'], 'c0', 'claude-sonnet-5-5', '9.9.9', 0.9, 7]);
  assert.deepEqual(check(), []);
});

for (const [file, part] of [
  ['cases/orders-slow/hidden/orders-slow.hidden.mjs', 'cases/orders-slow'], ['cases/tenant-scope/case.json', 'cases/tenant-scope'],
  ['sample-app/src/orders.js', 'sample-app'], ['skills-lib/api-design/SKILL.md', 'skills-lib'],
  ['lib/grade.mjs', 'lib'], ['lib/decide.mjs', 'lib'], ['run.mjs', 'run.mjs'],
]) {
  test(`one changed byte in ${file} is noticed`, () => {
    const path = join(evalsDir, file);
    const before = readFileSync(path, 'utf8');
    writeFileSync(path, `${before} `);
    assert.deepEqual(check(), [part]);
    writeFileSync(path, before.replaceAll('\n', '\r\n'));
    assert.deepEqual(check(), [], 'line endings do not matter');
    writeFileSync(path, before);
  });
}

test('added and removed files are noticed, other cases are not', () => {
  const extra = join(evalsDir, 'sample-app', 'new.txt');
  writeFileSync(extra, '');
  assert.deepEqual(check(), ['sample-app']);
  rmSync(extra);
  rmSync(join(evalsDir, 'cases', 'rate-limit'), { recursive: true });
  assert.deepEqual(check(), []);
});

test('settings that shape a session are locked, the claude path and budgets are not', () => {
  assert.deepEqual(check({ ...config, capUsd: { main: 1 } }), ['config.capUsd.main']);
  assert.deepEqual(check({ ...config, model: 'x', seed: 8 }), ['config.model', 'config.seed']);
  assert.deepEqual(check({ ...config, allowedTools: [], closingLine: '', systemNote: '' }), ['config.allowedTools', 'config.closingLine', 'config.systemNote']);
  assert.deepEqual(check({ ...config, claude: { command: '/other' }, roundBudgetUsd: {} }), []);
});
