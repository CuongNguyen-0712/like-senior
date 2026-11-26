import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { checkReferences } from '../skills/like-senior/scripts/check-references.mjs';
import { makeSkill, skillMd } from './helpers.mjs';

const ok = fileURLToPath(new URL('./fixtures/skill-ok', import.meta.url));

test('valid fixture has no broken links or orphans', () => {
  const r = checkReferences(ok);
  assert.deepEqual(r, { ok: true, broken: [], orphans: [] });
});

test('link to missing reference is broken', () => {
  const dir = makeSkill('s', { 'SKILL.md': skillMd('s', 'x', 'See [m](references/missing.md).\n') });
  const r = checkReferences(dir);
  assert.equal(r.ok, false);
  assert.deepEqual(r.broken, [{ file: 'SKILL.md', target: 'references/missing.md' }]);
});

test('backtick path to missing file is broken', () => {
  const dir = makeSkill('s', { 'SKILL.md': skillMd('s', 'x', 'Use `templates/nope.md`.\n') });
  assert.deepEqual(checkReferences(dir).broken, [{ file: 'SKILL.md', target: 'templates/nope.md' }]);
});

test('unreferenced reference file is an orphan', () => {
  const dir = makeSkill('s', {
    'SKILL.md': skillMd('s', 'x', 'nothing\n'),
    'references/unused.md': '# u\n',
  });
  const r = checkReferences(dir);
  assert.equal(r.ok, false);
  assert.deepEqual(r.orphans, ['references/unused.md']);
});

test('file referenced only from another reference is not orphan', () => {
  const dir = makeSkill('s', {
    'SKILL.md': skillMd('s', 'x', 'See [a](references/a.md).\n'),
    'references/a.md': 'Then [b](b.md) and [t](../templates/t.md).\n',
    'references/b.md': '# b\n',
    'templates/t.md': '# t\n',
  });
  assert.deepEqual(checkReferences(dir), { ok: true, broken: [], orphans: [] });
});

test('links inside fenced code blocks are ignored', () => {
  const body = 'See [a](references/a.md).\n\n```markdown\n[example](references/nope.md) and `templates/nope.md`\n```\n';
  const dir = makeSkill('s', { 'SKILL.md': skillMd('s', 'x', body), 'references/a.md': '# a\n' });
  assert.deepEqual(checkReferences(dir), { ok: true, broken: [], orphans: [] });
});

test('http links and anchors are ignored', () => {
  const dir = makeSkill('s', {
    'SKILL.md': skillMd('s', 'x', '[w](https://x.dev/a.md) [h](http://x) [a](#top) [r](references/a.md#sec)\n'),
    'references/a.md': '# a\n',
  });
  assert.deepEqual(checkReferences(dir), { ok: true, broken: [], orphans: [] });
});
