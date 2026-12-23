import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { planCells, readRows, runRound } from '../evals/lib/rounds.mjs';
import { InfraError } from '../evals/lib/session.mjs';

const base = mkdtempSync(join(tmpdir(), 'lse-rounds-'));
after(() => rmSync(base, { recursive: true, force: true }));
let n = 0;
const newDir = () => join(base, `r${n++}`);
const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
const arms = ['without', 'with'];
const key = (c) => `${c.id}|${c.arm}|${c.trial}`;
const row = (over = {}) => ({ costUsd: 0.1, model: 'm', claudeVersion: 'v', touched: [], ...over });

test('planCells covers every cell once, one full trial at a time', () => {
  const cells = planCells({ ids, arms, trials: [1, 2, 3, 4], seed: 7 });
  assert.equal(cells.length, 48);
  assert.equal(new Set(cells.map(key)).size, 48);
  assert.deepEqual(cells.slice(0, 12).map((c) => c.trial), Array(12).fill(1));
  assert.deepEqual(cells, planCells({ ids, arms, trials: [1, 2, 3, 4], seed: 7 }));
  assert.notDeepEqual(cells, planCells({ ids, arms, trials: [1, 2, 3, 4], seed: 8 }));
  assert.notDeepEqual(cells.slice(0, 12).map((c) => c.id + c.arm), cells.slice(12, 24).map((c) => c.id + c.arm));
});

test('extra trials do not reorder the first ones', () => {
  const all = planCells({ ids, arms, trials: [1, 2, 3, 4, 5], seed: 7 });
  assert.deepEqual(all.slice(0, 48), planCells({ ids, arms, trials: [1, 2, 3, 4], seed: 7 }));
});

test('an interrupted round continues with the missing cells only', async () => {
  const dir = newDir();
  const cells = planCells({ ids: ['a', 'b'], arms, trials: [1], seed: 1 });
  const seen = [];
  const opts = { dir, cells, budgetUsd: 10, runCell: async (c) => { seen.push(key(c)); return row(); } };
  await runRound({ ...opts, cells: cells.slice(0, 2) });
  appendFileSync(join(dir, 'runs.jsonl'), '{"id":"b","arm":"wi');
  assert.deepEqual(await runRound(opts), { stopped: null });
  assert.deepEqual(seen, cells.map(key));
  assert.deepEqual(readRows(join(dir, 'runs.jsonl')).map(key), cells.map(key));
  await runRound(opts);
  assert.equal(seen.length, 4, 'a finished round runs nothing');
});

test('a usage limit stops at once and leaves the cell unrecorded', async () => {
  const dir = newDir();
  let calls = 0;
  const out = await runRound({
    dir, cells: planCells({ ids: ['a', 'b'], arms, trials: [1], seed: 1 }), budgetUsd: 10,
    runCell: async () => { if (++calls === 2) throw new InfraError('limit', 'session limit'); return row(); },
  });
  assert.equal(out.stopped, 'limit');
  assert.match(out.detail, /session limit/);
  assert.equal(calls, 2);
  assert.equal(readRows(join(dir, 'runs.jsonl')).length, 1);
});

test('a crash is retried twice, then stops the round', async () => {
  const dir = newDir();
  let calls = 0;
  const cells = [{ id: 'a', arm: 'with', trial: 1 }];
  const flaky = await runRound({ dir, cells, budgetUsd: 10, runCell: async () => { if (++calls < 3) throw new InfraError('crash', 'x'); return row(); } });
  assert.deepEqual([flaky.stopped, calls], [null, 3]);
  calls = 0;
  const dead = await runRound({ dir: newDir(), cells, budgetUsd: 10, runCell: async () => { calls++; throw new InfraError('crash', 'x'); } });
  assert.deepEqual([dead.stopped, calls], ['crash', 3]);
});

test('a bug in the runner is not swallowed', async () => {
  await assert.rejects(runRound({ dir: newDir(), cells: [{ id: 'a', arm: 'with', trial: 1 }], budgetUsd: 1, runCell: async () => { throw new TypeError('oops'); } }), TypeError);
});

test('the round budget stops before the next cell', async () => {
  const dir = newDir();
  const cells = planCells({ ids, arms, trials: [1], seed: 1 });
  const out = await runRound({ dir, cells, budgetUsd: 0.25, runCell: async () => row() });
  assert.equal(out.stopped, 'budget');
  assert.equal(readRows(join(dir, 'runs.jsonl')).length, 3);
  assert.equal((await runRound({ dir, cells, budgetUsd: 0.25, runCell: async () => row() })).stopped, 'budget', 'earlier spending counts');
});

test('a contaminated run aborts the round for good', async () => {
  const dir = newDir();
  const opts = { dir, cells: [{ id: 'a', arm: 'with', trial: 1 }], budgetUsd: 1, runCell: async () => row({ touched: ['D:/repo'] }) };
  const out = await runRound(opts);
  assert.equal(out.stopped, 'contaminated');
  assert.match(out.detail, /D:\/repo/);
  assert.ok(existsSync(join(dir, 'aborted.json')));
  await assert.rejects(runRound(opts), /new round/);
});

test('model and claude version are pinned by the first run and may not change', async () => {
  const dir = newDir();
  const cells = planCells({ ids: ['a'], arms, trials: [1], seed: 1 });
  let v = 1;
  const out = await runRound({ dir, cells, budgetUsd: 1, runCell: async () => row({ claudeVersion: `v${v++}` }) });
  assert.equal(out.stopped, 'version-changed');
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')).expect, { model: 'm', claudeVersion: 'v1' });
  assert.equal(readRows(join(dir, 'runs.jsonl')).length, 1);

  const locked = await runRound({ dir: newDir(), cells, budgetUsd: 1, expect: { model: 'm', claudeVersion: 'v0' }, runCell: async () => row() });
  assert.equal(locked.stopped, 'version-changed');
});

test('several sessions at a time: every cell runs once and a stop lets running ones finish', async () => {
  const cells = planCells({ ids, arms, trials: [1], seed: 3 });
  let active = 0;
  let peak = 0;
  const seen = [];
  const runCell = async (c) => {
    peak = Math.max(peak, ++active);
    await new Promise((r) => setTimeout(r, 5));
    active--;
    seen.push(key(c));
    if (seen.length === 5) throw new InfraError('limit', 'x');
    return row();
  };
  const dir = newDir();
  assert.equal((await runRound({ dir, cells, budgetUsd: 10, concurrency: 3, runCell })).stopped, 'limit');
  assert.equal(peak, 3);
  assert.ok(seen.length <= 7);
  assert.equal(readRows(join(dir, 'runs.jsonl')).length, seen.length - 1);
  assert.equal((await runRound({ dir, cells, budgetUsd: 10, concurrency: 3, runCell: async () => row() })).stopped, null);
  assert.deepEqual(readRows(join(dir, 'runs.jsonl')).map(key).sort(), cells.map(key).sort());
});

test('a different plugin commit in the same round stops it', async () => {
  const cells = planCells({ ids: ['a'], arms, trials: [1], seed: 1 });
  let i = 0;
  const out = await runRound({ dir: newDir(), cells, budgetUsd: 1, runCell: async () => row({ commit: `c${i++}` }) });
  assert.equal(out.stopped, 'version-changed');
});

test('two runners cannot share a round', async () => {
  const dir = newDir();
  const cells = planCells({ ids: ['a'], arms, trials: [1], seed: 1 });
  let second;
  const runCell = async () => {
    second ??= await runRound({ dir, cells, budgetUsd: 1, runCell: async () => row() }).catch((e) => e);
    return row();
  };
  await runRound({ dir, cells, budgetUsd: 1, runCell });
  assert.match(String(second), /already running/);
  assert.equal(readRows(join(dir, 'runs.jsonl')).length, 2);
  assert.equal(existsSync(join(dir, 'running.lock')), false, 'released at the end');
  await assert.rejects(runRound({ dir, cells: [{ id: 'z', arm: 'with', trial: 1 }], budgetUsd: 1, runCell: async () => { throw new TypeError('x'); } }), TypeError);
  assert.equal(existsSync(join(dir, 'running.lock')), false, 'released after an error');
});

test('a lock left by a dead runner is taken over', async () => {
  const dir = newDir();
  mkdirSync(dir);
  writeFileSync(join(dir, 'running.lock'), String(spawnSync(process.execPath, ['-e', '']).pid));
  assert.deepEqual(await runRound({ dir, cells: [{ id: 'a', arm: 'with', trial: 1 }], budgetUsd: 1, runCell: async () => row() }), { stopped: null });
});

test('a bug in one cell lets the running ones finish and be recorded', async () => {
  const dir = newDir();
  const cells = planCells({ ids, arms: ['with'], trials: [1], seed: 1 });
  let n = 0;
  const runCell = async () => {
    const mine = ++n;
    await new Promise((r) => setTimeout(r, mine === 1 ? 5 : 30));
    if (mine === 1) throw new TypeError('oops');
    return row();
  };
  await assert.rejects(runRound({ dir, cells, budgetUsd: 1, concurrency: 3, runCell }), TypeError);
  assert.equal(readRows(join(dir, 'runs.jsonl')).length, 2);
});

test('a round cannot continue under a different setup', async () => {
  const dir = newDir();
  const opts = { dir, cells: [{ id: 'a', arm: 'with', trial: 1 }], budgetUsd: 1, runCell: async () => row() };
  await runRound({ ...opts, setup: { hash: 1 } });
  await assert.rejects(runRound({ ...opts, setup: { hash: 2 } }), /different setup/);
  assert.deepEqual(await runRound({ ...opts, setup: { hash: 1 } }), { stopped: null });
});
