import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { validateSkill } from '../skills/like-senior/scripts/validate-skill.mjs';
import { makeSkill, skillMd } from './helpers.mjs';

const ok = fileURLToPath(new URL('./fixtures/skill-ok', import.meta.url));
const has = (r, s) => r.errors.some((e) => e.includes(s));

test('valid fixture passes', () => {
  const r = validateSkill(ok);
  assert.equal(r.ok, true);
  assert.deepEqual(r.errors, []);
});

test('missing frontmatter is an error', () => {
  const r = validateSkill(makeSkill('nofm', { 'SKILL.md': '# no frontmatter\n' }));
  assert.equal(r.ok, false);
  assert.ok(has(r, 'frontmatter'), r.errors.join('; '));
});

test('name must match folder name', () => {
  const r = validateSkill(makeSkill('folder', { 'SKILL.md': skillMd('other', 'x') }));
  assert.ok(has(r, 'name'), r.errors.join('; '));
});

test('uppercase name is rejected', () => {
  const r = validateSkill(makeSkill('Bad', { 'SKILL.md': skillMd('Bad', 'x') }));
  assert.equal(r.ok, false);
  assert.ok(has(r, 'name'));
});

test('name over 64 chars is rejected', () => {
  const n = 'a'.repeat(65);
  const r = validateSkill(makeSkill(n, { 'SKILL.md': skillMd(n, 'x') }));
  assert.equal(r.ok, false);
  assert.ok(has(r, 'name'));
});

test('empty description is rejected', () => {
  const r = validateSkill(makeSkill('s', { 'SKILL.md': skillMd('s', '') }));
  assert.ok(has(r, 'description'));
});

test('description over 1024 chars is rejected', () => {
  const r = validateSkill(makeSkill('s', { 'SKILL.md': skillMd('s', 'd'.repeat(1025)) }));
  assert.ok(has(r, 'description'));
});

test('body over 500 lines is rejected', () => {
  const body = 'line\n'.repeat(501);
  const r = validateSkill(makeSkill('s', { 'SKILL.md': skillMd('s', 'x', body) }));
  assert.ok(has(r, '500'));
});

test('folded multi-line description is read in full', () => {
  const long = '  ' + 'word '.repeat(220).trim();
  const r = validateSkill(makeSkill('s', { 'SKILL.md': `---\nname: s\ndescription: >\n${long}\n---\n\nbody\n` }));
  assert.ok(r.errors.some((e) => e.includes('description')), r.errors.join('; '));
});

test('short folded description passes', () => {
  const r = validateSkill(makeSkill('s', { 'SKILL.md': '---\nname: s\ndescription: |\n  Line one.\n  Line two.\n---\n\nbody\n' }));
  assert.deepEqual(r.errors, []);
});

test('missing SKILL.md is an error', () => {
  const r = validateSkill(makeSkill('s', { 'README.md': 'x' }));
  assert.equal(r.ok, false);
});
