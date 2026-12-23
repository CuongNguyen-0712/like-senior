// Order the runs of a round, record each finished one, and stop when going on would be wrong or wasteful.
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { InfraError } from './session.mjs';

// Small seeded generator (mulberry32), so a round can be reproduced from its seed.
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

// Shuffled inside each trial, trials in sequence: both arms stay balanced whenever a round is cut short.
export function planCells({ ids, arms, trials, seed }) {
  return trials.flatMap((trial) => {
    const next = random(seed * 1000 + trial);
    const cells = ids.flatMap((id) => arms.map((arm) => ({ id, arm, trial })));
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    return cells;
  });
}

const keyOf = (c) => `${c.id}|${c.arm}|${c.trial}`;

export function readRows(file) {
  if (!existsSync(file)) return [];
  const text = readFileSync(file, 'utf8');
  // Only complete lines count: the last one is cut short when the process dies while writing.
  return text.slice(0, text.lastIndexOf('\n') + 1).split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

const CRASH_RETRIES = 2;

// The round may not run as asked. Nothing was started.
export class RoundError extends Error {}

const isAlive = (pid) => {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
};

// Two runners in one round would run cells twice and overwrite each other's traces.
export async function runRound(options) {
  const lock = join(options.dir, 'running.lock');
  mkdirSync(options.dir, { recursive: true });
  if (existsSync(lock) && !isAlive(Number(readFileSync(lock, 'utf8')))) rmSync(lock);
  try {
    writeFileSync(lock, String(process.pid), { flag: 'wx' });
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    throw new RoundError(`${options.dir} is already running in process ${readFileSync(lock, 'utf8')}`);
  }
  try {
    return await runCells(options);
  } finally {
    rmSync(lock, { force: true });
  }
}

async function runCells({ dir, cells, runCell, budgetUsd, expect = null, setup = null, concurrency = 1, log = () => {} }) {
  const file = (name) => join(dir, name);
  if (existsSync(file('aborted.json'))) throw new RoundError(`${dir} was aborted; start a new round`);

  const rows = readRows(file('runs.jsonl'));
  writeFileSync(file('runs.jsonl'), rows.map((r) => `${JSON.stringify(r)}\n`).join('')); // drops a cut line
  const manifest = existsSync(file('manifest.json')) ? JSON.parse(readFileSync(file('manifest.json'), 'utf8')) : { expect };
  if (JSON.stringify(manifest.setup ?? null) !== JSON.stringify(setup) && (manifest.setup || rows.length))
    throw new RoundError(`${dir} was started with a different setup; use a new round name`);
  if (setup) manifest.setup = setup;
  const save = () => writeFileSync(file('manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  save();

  const done = new Set(rows.map(keyOf));
  const queue = cells.filter((c) => !done.has(keyOf(c)));
  const total = done.size + queue.length;
  let spent = rows.reduce((sum, r) => sum + r.costUsd, 0);
  let stop = null;
  let bug = null;
  const halt = (stopped, detail) => { stop ??= { stopped, detail }; };

  async function attempt(cell) {
    for (let tries = 0; ; tries++) {
      try {
        return await runCell(cell);
      } catch (e) {
        if (!(e instanceof InfraError)) { // let the running sessions finish and be recorded, then fail
          bug ??= e;
          halt('bug', e.message);
          return null;
        }
        if (e.kind === 'crash' && tries < CRASH_RETRIES && !stop) continue;
        halt(e.kind, e.message);
        return null;
      }
    }
  }

  async function worker() {
    while (!stop && queue.length) {
      if (spent >= budgetUsd) return halt('budget', `spent ${spent.toFixed(2)} of ${budgetUsd} USD`);
      const cell = queue.shift();
      const result = await attempt(cell);
      if (!result) return;
      const { touched, ...row } = result;
      if (touched.length) {
        writeFileSync(file('aborted.json'), `${JSON.stringify({ cell, touched }, null, 2)}\n`);
        return halt('contaminated', `${keyOf(cell)} read ${touched.join(', ')}`);
      }
      const seen = { model: row.model, claudeVersion: row.claudeVersion, commit: row.commit };
      if (!manifest.expect) { manifest.expect = seen; save(); }
      if (Object.keys(seen).some((k) => seen[k] !== manifest.expect[k]))
        return halt('version-changed', `expected ${JSON.stringify(manifest.expect)}, got ${JSON.stringify(seen)}`);
      appendFileSync(file('runs.jsonl'), `${JSON.stringify({ ...cell, ...row })}\n`);
      done.add(keyOf(cell));
      spent += row.costUsd;
      log(`${done.size}/${total} ${keyOf(cell)} ${spent.toFixed(2)} USD`, row);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  if (bug) throw bug;
  return stop ?? { stopped: null };
}
