import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { activationVerdict } from '../evals/lib/decide.mjs';

const prompts = JSON.parse(readFileSync(new URL('../evals/activation.json', import.meta.url), 'utf8'));

// `yes`: how many should-runs activated; `no`: how many should-not runs did.
function activationRows(set, trials, yes, no) {
  const rows = [];
  for (const p of prompts.filter((x) => x.set === set))
    for (let trial = 1; trial <= trials; trial++) rows.push({ id: p.id, arm: 'with', trial, activated: p.should ? yes-- > 0 : no-- > 0 });
  return rows;
}

test('the prompt file matches the design', () => {
  const count = (set, should) => prompts.filter((p) => p.set === set && p.should === should).length;
  assert.deepEqual([count('tuning', true), count('tuning', false), count('holdout', true), count('holdout', false)], [8, 4, 4, 2]);
  assert.equal(new Set(prompts.map((p) => p.id)).size, 18);
  for (const p of prompts) assert.doesNotMatch(p.prompt, /like-senior|skill/i);
});

for (const [yes, no, pass] of [[13, 1, true], [16, 0, true], [12, 0, false], [16, 2, false]]) {
  test(`tuning ${yes}/16 and ${no}/8 ${pass ? 'passes' : 'fails'}`, () => {
    assert.deepEqual(activationVerdict(activationRows('tuning', 2, yes, no), prompts, 'tuning'),
      { pass, hits: yes, shouldTotal: 16, falseHits: no, shouldNotTotal: 8 });
  });
}

for (const [yes, no, pass] of [[4, 0, true], [3, 0, true], [4, 1, true], [3, 1, false], [2, 0, false]]) {
  test(`holdout with ${yes}/4 and ${no}/2 ${pass ? 'passes' : 'fails'}`, () => {
    assert.equal(activationVerdict(activationRows('holdout', 1, yes, no), prompts, 'holdout').pass, pass);
  });
}

test('an incomplete round has no verdict', () => {
  assert.throws(() => activationVerdict(activationRows('tuning', 2, 16, 0).slice(1), prompts, 'tuning'), /incomplete/);
  assert.throws(() => activationVerdict([], prompts, 'holdout'), /incomplete/);
});
