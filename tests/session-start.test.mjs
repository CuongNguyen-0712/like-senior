import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { contextText, selfCheck } from '../hooks/scripts/session-start.mjs';

const SCRIPT = fileURLToPath(new URL('../hooks/scripts/session-start.mjs', import.meta.url));
const run = (args, env = {}) =>
  spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
const words = (s) => s.trim().split(/\s+/).length;

test('selfCheck passes with the real guard', () => {
  assert.equal(selfCheck(), true);
});

for (const host of ['claude', 'codex']) {
  test(`${host}: prints the exact marker line`, () => {
    const r = run(['--host', host]);
    assert.equal(r.status, 0);
    assert.ok(r.stdout.split(/\r?\n/).includes(`like-senior: hooks=active host=${host}`), r.stdout);
  });
}

test('names the skill and when to use it, under 150 words', () => {
  const { stdout } = run(['--host', 'claude']);
  assert.match(stdout, /like-senior/);
  assert.match(stdout, /task kỹ thuật không tầm thường/);
  assert.ok(words(stdout) < 150, `got ${words(stdout)} words`);
});

test('failed self-check drops the marker and says advisory', () => {
  const r = run(['--host', 'claude'], { LIKE_SENIOR_FORCE_SELFCHECK_FAIL: '1' });
  assert.equal(r.status, 0);
  assert.doesNotMatch(r.stdout, /hooks=active/);
  assert.match(r.stdout, /guard không hoạt động, coi như mức advisory/);
});

test('missing or unknown host never claims active, still exits 0', () => {
  for (const args of [[], ['--host', 'vscode']]) {
    const r = run(args);
    assert.equal(r.status, 0);
    assert.doesNotMatch(r.stdout, /hooks=active/);
  }
});

test('the reminder says when to load the skill: first, before exploring, and not for small things', () => {
  for (const host of ['claude', 'codex', 'other']) {
    const text = contextText(host);
    assert.match(text, /bước đầu tiên, trước khi đọc repo/);
    assert.match(text, /trước skill chuyên môn/);
    assert.match(text, /sửa một dòng.*không nạp/);
  }
});
