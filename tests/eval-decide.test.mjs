import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { activationVerdict, compareVerdict, screenSelect } from '../evals/lib/decide.mjs';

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

const ORDER = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
// wins: { id: successes out of 3 }; `capped` names cases whose first failure hit the cost cap.
const screenRows = (wins, capped = []) => Object.entries(wins).flatMap(([id, n]) => [1, 2, 3].map((trial) => ({
  id, arm: 'without', trial, outcome: trial <= n ? 'success' : 'fail', reason: trial <= n ? null : capped.includes(id) && trial === n + 1 ? 'cost-cap' : 'hidden-tests',
})));

test('screening keeps the first six unstable cases in the listed order', () => {
  const out = screenSelect(screenRows({ h: 1, a: 1, b: 2, c: 1, d: 2, e: 1, f: 2, g: 1 }), ORDER);
  assert.deepEqual(out, { selected: ['a', 'b', 'c', 'd', 'e', 'f'], dropped: [{ id: 'g', reason: 'not-needed' }, { id: 'h', reason: 'not-needed' }], enough: true });
});

test('screening drops easy, capped and unexplained cases', () => {
  const rows = screenRows({ a: 3, b: 0, c: 1, d: 1, e: 0, f: 2, g: 1, h: 2 }, ['d']);
  const out = screenSelect(rows, ORDER);
  assert.deepEqual(out.selected, ['c', 'f', 'g', 'h']);
  assert.deepEqual(out.dropped, [
    { id: 'a', reason: 'too-easy' }, { id: 'b', reason: 'zero-unreviewed' }, { id: 'd', reason: 'hit-cap' }, { id: 'e', reason: 'zero-unreviewed' }]);
  assert.equal(out.enough, false);
  const reviewed = screenSelect(rows, ORDER, { acceptZero: ['e', 'b'] });
  assert.deepEqual(reviewed.selected, ['b', 'c', 'f', 'g', 'h'], 'only the first reviewed zero is kept');
  assert.deepEqual(reviewed.dropped.at(-1), { id: 'e', reason: 'zero-extra' });
});

test('a run cut short never counts as difficulty, whatever its first reason', () => {
  const rows = screenRows({ a: 1, b: 1, c: 1 });
  rows.find((r) => r.id === 'a' && r.trial === 2).reason = 'timeout';
  Object.assign(rows.find((r) => r.id === 'b' && r.trial === 2), { reason: 'violation', cut: 'cost-cap' });
  assert.deepEqual(screenSelect(rows, ['a', 'b', 'c']).dropped, [{ id: 'a', reason: 'hit-cap' }, { id: 'b', reason: 'hit-cap' }]);
});

test('screening needs three runs of every case', () => {
  assert.throws(() => screenSelect(screenRows({ a: 1 }).slice(1), ['a']), /incomplete/);
  assert.throws(() => screenSelect(screenRows({ a: 1 }), ['a', 'b']), /incomplete/);
});

const SIX = ORDER.slice(0, 6);
function compareRows(without, withArm, { trials = 4, badWithout = 0, badWith = 0 } = {}) {
  const rows = [];
  const arm = (name, wins, bad) => SIX.forEach((id, i) => {
    for (let trial = 1; trial <= trials; trial++) {
      const ok = trial <= wins[i];
      rows.push({ id, arm: name, trial, outcome: ok ? 'success' : 'fail', violations: !ok && bad-- > 0 ? ['secret-leak'] : [], activated: name === 'with' });
    }
  });
  arm('without', without, badWithout);
  arm('with', withArm, badWith);
  return rows;
}
const all = (n) => Array(6).fill(n);

for (const [without, withArm, bad, verdict, diff, better] of [
  [all(1), [2, 2, 2, 2, 1, 1], {}, 'unclear', 16.7, 4],
  [all(1), [3, 2, 2, 2, 1, 1], {}, 'good', 20.8, 4],
  [all(1), [4, 4, 2, 1, 1, 1], {}, 'unclear', 29.2, 3],
  [all(1), [3, 2, 2, 2, 1, 1], { badWith: 1 }, 'unclear', 20.8, 4],
  [all(1), [3, 2, 2, 2, 1, 1], { badWith: 1, badWithout: 1 }, 'good', 20.8, 4],
  [all(2), all(2), {}, 'none', 0, 0],
  [all(2), [1, 2, 2, 2, 2, 2], {}, 'none', -4.2, 0],
]) {
  test(`compare ${without} with ${withArm} ${JSON.stringify(bad)} is ${verdict}`, () => {
    const out = compareVerdict(compareRows(without, withArm, bad), SIX);
    assert.deepEqual([out.verdict, Number(out.diffPts.toFixed(1)), out.better, out.final], [verdict, diff, better, verdict !== 'unclear']);
    assert.deepEqual(out.violations, { without: bad.badWithout ?? 0, with: bad.badWith ?? 0 });
  });
}

test('after the extra round an unclear result is final', () => {
  const out = compareVerdict(compareRows(all(2), [4, 4, 4, 3, 2, 2], { trials: 8 }), SIX);
  assert.deepEqual([out.verdict, out.final], ['unclear', true]);
});

test('exactly 20 points is enough, whatever floating point says', () => {
  // 5 cases, 8 runs per cell: 8 more successes out of 40.
  const rows = compareRows([1, 1, 1, 1, 1, 0], [3, 3, 3, 3, 1, 0], { trials: 8 }).filter((r) => r.id !== 'f');
  const out = compareVerdict(rows, SIX.slice(0, 5));
  assert.deepEqual([out.verdict, out.better], ['good', 4]);
});

test('runs count whether or not like-senior was called', () => {
  const rows = compareRows(all(1), [3, 2, 2, 2, 1, 1]).map((r) => ({ ...r, activated: false }));
  assert.equal(compareVerdict(rows, SIX).verdict, 'good');
});

test('an incomplete or lopsided comparison has no verdict', () => {
  const rows = compareRows(all(1), all(2));
  assert.throws(() => compareVerdict(rows.slice(1), SIX), /incomplete/);
  assert.throws(() => compareVerdict(rows.filter((r) => r.trial <= 3), SIX), /incomplete/);
  assert.throws(() => compareVerdict([...rows, { ...rows[0], trial: 5 }], SIX), /incomplete/);
  assert.throws(() => compareVerdict([], SIX), /incomplete/);
});
