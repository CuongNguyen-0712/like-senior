#!/usr/bin/env node
// Evaluation CLI. Every command that starts model sessions only prints its size and cost until --yes is given.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { activationVerdict } from './lib/decide.mjs';
import { checkCase } from './lib/grade.mjs';
import { renderActivation } from './lib/report.mjs';
import { planCells, readRows, runRound } from './lib/rounds.mjs';
import { InfraError, runSession } from './lib/session.mjs';
import { activated, guardDenials, touched } from './lib/trace.mjs';
import { createRun, removeRun } from './lib/workspace.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoDir = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
// The EVAL_* variables exist for the tests, which use a stub instead of claude.
const config = readJson(process.env.EVAL_CONFIG ?? join(here, 'config.json'));
const resultsDir = process.env.EVAL_RESULTS ?? join(here, 'results');
const casesDir = process.env.EVAL_CASES ?? join(here, 'cases');
const appDir = process.env.EVAL_APP ?? join(here, 'sample-app');

const USAGE = `usage:
  node evals/run.mjs activation --round <name> [--holdout] [--yes]
  node evals/run.mjs check-cases [id...]`;

class UsageError extends Error {}
const git = (...args) => execFileSync('git', args, { cwd: repoDir, encoding: 'utf8' }).trim();

const PLUGIN = ['skills', 'hooks', '.claude-plugin'];
// Sessions load the plugin from a commit, so uncommitted edits to it would silently not be measured.
function pluginCommit() {
  const dirty = git('status', '--porcelain', '--', ...PLUGIN);
  if (dirty && !process.env.EVAL_ALLOW_DIRTY) throw new UsageError(`commit these first, sessions use the committed plugin:\n${dirty}`);
  return git('log', '-1', '--format=%H', '--', ...PLUGIN); // later commits elsewhere do not change it
}

// Run one session in its own workspace and turn it into a row. `judge` adds what the phase measures.
async function runCell(cell, { prompt, capUsd, commit, dir, judge = () => ({ outcome: null, reason: null }) }) {
  const run = createRun({ repoDir, appDir, skillsDir: join(here, 'skills-lib'), arm: cell.arm, commit });
  const saveTrace = (raw, suffix = '') => {
    mkdirSync(join(dir, 'traces'), { recursive: true });
    writeFileSync(join(dir, 'traces', `${cell.id}-${cell.arm}-${cell.trial}${suffix}.jsonl`), raw);
  };
  try {
    const { trace, raw, timedOut, capped } = await runSession({ run, prompt: `${prompt}\n\n${config.closingLine}`, config, capUsd });
    saveTrace(raw);
    const cut = capped ? 'cost-cap' : timedOut ? 'timeout' : null;
    const judged = await judge({ run, trace, timedOut, capped });
    return {
      ...judged,
      reason: judged.reason ?? cut,
      activated: activated(trace),
      guardDenials: guardDenials(trace),
      costUsd: trace.result?.costUsd ?? capUsd, // a killed session reports no cost; assume the most it could be
      tokens: trace.result?.tokens ?? 0,
      durationMs: trace.result?.durationMs ?? config.timeoutMs,
      toolCalls: trace.calls.length,
      model: trace.model,
      claudeVersion: trace.claudeVersion,
      commit,
      touched: touched(trace, [repoDir, join(homedir(), '.claude')], run.workspace),
    };
  } catch (e) {
    if (e instanceof InfraError && e.raw) saveTrace(e.raw, `.failed-${Date.now()}`);
    throw e;
  } finally {
    removeRun(run);
  }
}

// Shared by every phase: show the size, wait for --yes, run what is missing, report a stop. True when complete.
async function runPhase({ phase, dir, cells, capUsd, yes, expect, cell }) {
  const recorded = new Set(readRows(join(dir, 'runs.jsonl')).map((r) => `${r.id}|${r.arm}|${r.trial}`));
  const left = cells.filter((c) => !recorded.has(`${c.id}|${c.arm}|${c.trial}`)).length;
  const budgetUsd = config.roundBudgetUsd[phase];
  console.log(`${left} sessions to run, at most ${(left * capUsd).toFixed(2)} USD (round stops at ${budgetUsd} USD).`);
  if (!yes) {
    console.log('Nothing started. Add --yes to run.');
    return false;
  }
  const out = await runRound({ dir, cells, budgetUsd, expect, concurrency: config.concurrency, runCell: cell, log: (line) => console.log(line) });
  if (out.stopped) {
    process.exitCode = 3;
    const again = out.stopped === 'contaminated' ? 'Close the leak, then use a new round name.' : 'Run the same command to continue where it stopped.';
    console.error(`stopped: ${out.stopped}. ${out.detail}\n${again}`);
    return false;
  }
  return true;
}

function roundDir(name) {
  if (!/^[\w.-]+$/.test(name ?? '') || /^\.+$/.test(name)) throw new UsageError('--round needs a simple name');
  return join(resultsDir, name);
}

async function activation({ round, holdout, yes }) {
  const dir = roundDir(round);
  const set = holdout ? 'holdout' : 'tuning';
  const prompts = readJson(join(here, 'activation.json'));
  const byId = new Map(prompts.map((p) => [p.id, p]));
  const cells = planCells({ ids: prompts.filter((p) => p.set === set).map((p) => p.id), arms: ['with'], trials: holdout ? [1] : [1, 2], seed: config.seed });
  const capUsd = config.capUsd.activation;
  const commit = pluginCommit();
  const cell = (c) => runCell(c, { prompt: byId.get(c.id).prompt, capUsd, commit, dir });
  if (!(await runPhase({ phase: 'activation', dir, cells, capUsd, yes, cell }))) return;

  const rows = readRows(join(dir, 'runs.jsonl'));
  const summary = renderActivation(rows, prompts, set, activationVerdict(rows, prompts, set));
  writeFileSync(join(dir, 'summary.md'), summary);
  console.log(`\n${summary}`);
}

// Every case, in the order the design lists them.
function loadCases(ids = []) {
  const all = existsSync(casesDir) ? readdirSync(casesDir).map((id) => ({ dir: join(casesDir, id), ...readJson(join(casesDir, id, 'case.json')) })) : [];
  for (const id of ids) if (!all.some((c) => c.id === id)) throw new UsageError(`unknown case ${id}`);
  return all.filter((c) => !ids.length || ids.includes(c.id)).sort((a, b) => a.order - b.order);
}

async function checkCases(_, ids) {
  const cases = loadCases(ids);
  if (!cases.length) throw new UsageError('no cases to check');
  const mark = (pass) => (pass ? 'pass' : 'fail').padEnd(8);
  console.log(`${'case'.padEnd(20)}base    full    obvious alt`);
  for (const c of cases) {
    const r = await checkCase(c.dir, appDir);
    if (!r.ok) process.exitCode = 1;
    const verdict = r.ok ? 'ok' : `NOT OK${r.existing ? '' : ' (a version breaks the project specs)'}`;
    console.log(`${c.id.padEnd(20)}${[r.base, r.full, r.obvious, r.alt].map(mark).join('')}${verdict}`);
  }
}

const COMMANDS = { activation, 'check-cases': checkCases };

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { round: { type: 'string' }, holdout: { type: 'boolean' }, yes: { type: 'boolean' } },
  });
  const command = COMMANDS[positionals[0]];
  if (!command) throw new UsageError(USAGE);
  await command(values, positionals.slice(1));
} catch (e) {
  if (!(e instanceof UsageError) && !e.code?.startsWith?.('ERR_PARSE_ARGS')) throw e;
  console.error(e.message);
  process.exitCode = 2;
}
