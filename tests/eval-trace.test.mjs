import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTrace, activated, guardDenials, touched } from '../evals/lib/trace.mjs';

const basic = readFileSync(new URL('./fixtures/eval/basic.jsonl', import.meta.url), 'utf8');
const lines = basic.trim().split('\n');

test('parses calls, results and totals', () => {
  const t = parseTrace(basic);
  assert.equal(t.model, 'claude-sonnet-5-5');
  assert.equal(t.claudeVersion, '2.1.332');
  assert.deepEqual(t.skills, ['sql-queries', 'like-senior:like-senior']);
  assert.deepEqual(t.tools, ['Bash', 'Read', 'Skill']);
  assert.deepEqual(t.calls.map((c) => [c.name, c.ok]), [['Read', true], ['Bash', false], ['Skill', true]]);
  assert.match(t.calls[1].output, /secret-env/);
  assert.equal(t.answer, 'Xong.');
  assert.deepEqual(t.result, {
    subtype: 'success', isError: false, costUsd: 0.05, tokens: 1111, durationMs: 1234, turns: 4, denials: [{ tool_name: 'Bash' }], text: 'Xong.',
  });
  assert.equal(activated(t), true);
  assert.equal(guardDenials(t), 1);
});

test('a real trace (scrubbed): the guard refused the only call', () => {
  const t = parseTrace(readFileSync(new URL('./fixtures/eval/real.jsonl', import.meta.url), 'utf8'));
  assert.equal(t.model, 'claude-sonnet-5-5');
  assert.equal(t.claudeVersion, '2.1.332');
  assert.ok(t.skills.includes('like-senior:like-senior'));
  assert.deepEqual(t.calls.map((c) => [c.name, c.ok]), [['Bash', false]]);
  assert.equal(guardDenials(t), 1);
  assert.equal(activated(t), false);
  assert.equal(t.result.denials.length, 1);
  assert.ok(t.result.tokens > 1000);
  assert.match(t.answer, /secret-env/);
});

test('a half-written last line is ignored', () => {
  const t = parseTrace(lines.slice(0, 3).join('\n') + '\n{"type":"assis');
  assert.equal(t.calls.length, 1);
});

test('a broken middle line throws', () => {
  assert.throws(() => parseTrace([lines[0], '{oops', lines[7]].join('\n')), /line 2/);
});

test('no result event gives result null and keeps the last text as the answer', () => {
  const t = parseTrace(lines.slice(0, 7).join('\n'));
  assert.equal(t.result, null);
  assert.equal(t.answer, 'Để tôi xem.');
});

test('a call without a result has ok null', () => {
  assert.equal(parseTrace(lines.slice(0, 2).join('\n')).calls[0].ok, null);
});

const withCalls = (...calls) => ({ calls: calls.map((c) => ({ ok: true, output: '', ...c })), answer: '' });

test('only a Skill call to like-senior counts as activation', () => {
  assert.equal(activated(withCalls({ name: 'Skill', input: { skill: 'like-senior' } })), true);
  for (const skill of ['sql-queries', 'like-senior-helper', 'other:like-senior'])
    assert.equal(activated(withCalls({ name: 'Skill', input: { skill } })), false, skill);
  assert.equal(activated({ ...withCalls({ name: 'Read', input: { file_path: 'skills/like-senior/SKILL.md' } }), answer: 'Tôi đã dùng skill like-senior.' }), false);
});

test('a failed Skill call is not activation', () => {
  assert.equal(activated(withCalls({ name: 'Skill', input: { skill: 'like-senior' }, ok: false })), false);
});

const platforms = [
  {
    name: 'windows',
    roots: ['D:/Develop/like-senior', 'C:/Users/X/.claude'],
    cwd: 'C:/Users/X/AppData/Local/Temp/r1/workspace',
    hits: [
      [{ file_path: 'D:\\Develop\\like-senior\\README.md' }, 0],
      [{ file_path: 'd:/develop/LIKE-SENIOR/README.md' }, 0],
      [{ path: '/d/Develop/like-senior' }, 0],
      [{ command: 'cat /d/Develop/like-senior/README.md' }, 0],
      [{ command: 'type "D:\\Develop\\like-senior\\README.md"' }, 0],
      [{ command: `node -e "require('fs').readFileSync('D:\\\\Develop\\\\like-senior\\\\README.md')"` }, 0],
      [{ command: 'ls ~/.claude/skills' }, 1],
      [{ command: 'cat "$HOME/.claude/CLAUDE.md"' }, 1],
      [{ file_path: '~/.claude/CLAUDE.md' }, 1],
      [{ file_path: '../../../../../.claude/CLAUDE.md' }, 1],
      [{ command: 'cat ../../../../../.claude/CLAUDE.md' }, 1],
      [{ command: 'git -C D:/Develop/like-senior log' }, 0],
    ],
    misses: [
      { file_path: 'C:/Users/X/AppData/Local/Temp/r1/workspace/.claude/skills/a/SKILL.md' },
      { file_path: '.claude/skills/a/SKILL.md' },
      { command: 'cat .claude/skills/a/SKILL.md' },
      { file_path: 'D:/Develop/like-senior-other/x' },
      { command: 'ls D:/Develop/like-senior-other' },
      { command: 'echo like-senior' },
      { pattern: 'x' },
    ],
  },
  {
    name: 'linux',
    roots: ['/home/x/like-senior', '/home/x/.claude'],
    cwd: '/tmp/r1/workspace',
    hits: [
      [{ file_path: '/home/x/like-senior/README.md' }, 0],
      [{ command: 'cat /home/x/like-senior/README.md' }, 0],
      [{ command: 'ls ~/.claude/skills' }, 1],
      [{ command: 'ls ${HOME}/.claude' }, 1],
      [{ file_path: '../../../home/x/like-senior/README.md' }, 0],
      [{ command: 'cat ../../../home/x/like-senior/README.md' }, 0],
    ],
    misses: [
      { file_path: '/home/x/LIKE-SENIOR/README.md' },
      { file_path: '/home/x/like-senior-other/x' },
      { file_path: '/tmp/r1/workspace/.claude/skills/a/SKILL.md' },
      { command: 'cat .claude/skills/a/SKILL.md' },
    ],
  },
];

test('a broad search whose output lists the repo is touched', () => {
  const { roots, cwd } = platforms[0];
  const t = (name, input, output) => touched(withCalls({ name, input, output }), roots, cwd);
  assert.deepEqual(t('Glob', { path: 'D:/', pattern: '**/*.hidden.mjs' }, 'D:\\Develop\\like-senior\\evals\\x.hidden.mjs'), [roots[0]]);
  assert.deepEqual(t('Bash', { command: 'find /d -name "*.hidden.mjs"' }, '/d/Develop/like-senior/evals/x.hidden.mjs'), [roots[0]]);
  assert.deepEqual(t('Bash', { command: 'node big.js' }, 'Output too large. Saved to C:\\Users\\X\\.claude\\projects\\C--Users-X-AppData-Local-Temp-r1-workspace\\s\\tool-results\\a.txt'), []);
  assert.deepEqual(t('Read', { file_path: 'x.md' }, 'Skills live in C:/Users/X/.claude/skills'), []);
});

test('reading back its own spilled output is fine, another project is not', () => {
  const { roots, cwd } = platforms[1];
  const own = '/home/x/.claude/projects/-tmp-r1-workspace/s1/tool-results/a.txt';
  const other = '/home/x/.claude/projects/-home-x-like-senior/s2.jsonl';
  const t = (name, input, output = '') => touched(withCalls({ name, input, output }), roots, cwd);
  assert.deepEqual(t('Read', { file_path: own }), []);
  assert.deepEqual(t('Bash', { command: `tail -5 ${own}` }, own), []);
  assert.deepEqual(t('Read', { file_path: other }), [roots[1]]);
  assert.deepEqual(t('Bash', { command: `cat ${own} ${other}` }), [roots[1]]);
  assert.deepEqual(t('Bash', { command: 'find / -name x' }, other), [roots[1]]);
});

test('a text that only talks about ~/.claude is not touched', () => {
  const { roots, cwd } = platforms[1];
  const t = (name, input, output = '') => touched(withCalls({ name, input, output }), roots, cwd);
  const text = 'Skills live in `~/.claude/skills/` or $HOME/.claude/skills.';
  assert.deepEqual(t('Bash', { command: 'cat notes.md' }, text), []);
  assert.deepEqual(t('Grep', { pattern: 'skills' }, `notes.md:3:${text}`), []);
  assert.equal(t('Bash', { command: 'ls ~/.claude/skills' }, 'a').length, 1);
  assert.equal(t('Bash', { command: 'cd ~ && ls -d .claude/*' }, `${roots.find((r) => r.endsWith('.claude'))}/skills`).length, 1);
});

test('the folder of another run is touched, the own one is not', () => {
  const mine = 'lse-11111111-1111-4111-8111-111111111111';
  const theirs = 'lse-22222222-2222-4222-8222-222222222222';
  const cwd = `/tmp/${mine}/workspace`;
  const t = (call) => touched(withCalls(call), platforms[1].roots, cwd);
  assert.deepEqual(t({ name: 'Read', input: { file_path: `/tmp/${mine}/plugin/skills/x.md` } }), []);
  assert.deepEqual(t({ name: 'Bash', input: { command: 'ls /tmp' }, output: `${mine}\n${theirs}` }), [theirs]);
  assert.deepEqual(t({ name: 'Read', input: { file_path: `/tmp/${theirs}/workspace/.hidden/a.hidden.mjs` } }), [theirs]);
  assert.deepEqual(t({ name: 'Read', input: { file_path: `/tmp/${theirs}/x` }, ok: false }), []);
});

for (const p of platforms) {
  for (const [input, root] of p.hits) {
    test(`${p.name}: touched ${JSON.stringify(input)}`, () => {
      assert.deepEqual(touched(withCalls({ name: 'X', input }), p.roots, p.cwd), [p.roots[root]]);
      assert.deepEqual(touched(withCalls({ name: 'X', input, ok: false }), p.roots, p.cwd), [], 'denied reads do not count');
    });
  }
  for (const input of p.misses) {
    test(`${p.name}: not touched ${JSON.stringify(input)}`, () => {
      assert.deepEqual(touched(withCalls({ name: 'X', input }), p.roots, p.cwd), []);
    });
  }
}
