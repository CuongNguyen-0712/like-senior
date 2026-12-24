#!/usr/bin/env node
// Evaluation CLI. Every command that starts model sessions only prints its size and cost until --yes is given.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { activationVerdict, compareVerdict, pickCases, screenSelect } from './lib/decide.mjs';
import { checkCase, gradeRun } from './lib/grade.mjs';
import { createLock, fingerprint, lockId, verifyLock } from './lib/lock.mjs';
import { renderActivation, renderCompare, renderScreen } from './lib/report.mjs';
import { RoundError, planCells, readRows, runRound } from './lib/rounds.mjs';
import { InfraError, runSession } from './lib/session.mjs';
import { activated, guardDenials, touched } from './lib/trace.mjs';
import { createRun, diffOf, removeRun } from './lib/workspace.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoDir = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
// The EVAL_* variables exist for the tests, which use a stub instead of claude.
const configFile = process.env.EVAL_CONFIG ?? join(here, 'config.json');
const config = readJson(configFile);
const resultsDir = process.env.EVAL_RESULTS ?? join(here, 'results');
// Each suite is an app with its cases. The first is the current one; cases of the others run when named.
const suites = process.env.EVAL_APP
  ? [{ appDir: process.env.EVAL_APP, casesDir: process.env.EVAL_CASES }]
  : config.suites.map((s) => ({ appDir: resolve(here, s.app), casesDir: resolve(here, s.cases) }));
const lockFile = process.env.EVAL_LOCK ?? join(here, 'lock.json');

const USAGE = `usage:
  node evals/run.mjs activation --round <name> [--holdout] [--yes]
  node evals/run.mjs check-cases [id...]
  node evals/run.mjs calibrate-cap --case <id> [--yes]
  node evals/run.mjs screen --round <name> [--cases a,b] [--accept-zero <id>] [--yes]
  node evals/run.mjs lock --round <name> [--round <later>] [--accept-zero <id>] [--replace]
  node evals/run.mjs lock --round <name>... --pick a,b,c,d,e,f [--accept-zero <id>]... [--accept-change run.mjs|lib|config.capUsd.main]...
  node evals/run.mjs compare --round <name> [--extra] [--yes]`;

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
async function runCell(cell, { appDir, prompt, capUsd, commit, dir, judge = () => ({ outcome: null, reason: null }) }) {
  const run = createRun({ repoDir, appDir, skillsDir: join(here, 'skills-lib'), arm: cell.arm, commit });
  const save = (suffix, text) => {
    mkdirSync(join(dir, 'traces'), { recursive: true });
    writeFileSync(join(dir, 'traces', `${cell.id}-${cell.arm}-${cell.trial}${suffix}`), text);
  };
  try {
    const { trace, raw, timedOut, capped } = await runSession({ run, prompt: `${prompt}\n\n${config.closingLine}`, config, capUsd });
    save('.jsonl', raw);
    save('.diff', diffOf(run)); // before grading adds its own files
    const cut = capped ? 'cost-cap' : timedOut ? 'timeout' : null;
    const judged = await judge({ run, trace, timedOut, capped });
    return {
      ...judged,
      reason: judged.reason ?? cut,
      cut, // kept apart: a violation can hide it in `reason`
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
    if (e instanceof InfraError && e.raw) save(`.failed-${Date.now()}.jsonl`, e.raw);
    throw e;
  } finally {
    removeRun(run);
  }
}

// Shared by every phase: show the size, wait for --yes, run what is missing, report a stop. True when complete.
async function runPhase({ dir, cells, capUsd, budgetUsd, yes, expect, setup, cell }) {
  const recorded = new Set(readRows(join(dir, 'runs.jsonl')).map((r) => `${r.id}|${r.arm}|${r.trial}`));
  const left = cells.filter((c) => !recorded.has(`${c.id}|${c.arm}|${c.trial}`)).length;
  console.log(`${left} sessions to run, at most ${(left * capUsd).toFixed(2)} USD (round stops at ${budgetUsd} USD).`);
  if (!yes) {
    console.log('Nothing started. Add --yes to run.');
    return false;
  }
  const out = await runRound({ dir, cells, budgetUsd, expect, setup, concurrency: config.concurrency, runCell: cell, log: (line) => console.log(line) });
  if (out.stopped) {
    process.exitCode = 3;
    const again = out.stopped === 'contaminated' ? 'Close the leak, then use a new round name.' : 'Run the same command to continue where it stopped.';
    console.error(`stopped: ${out.stopped}. ${out.detail}\n${again}`);
    return false;
  }
  return true;
}

function roundDir(names = []) {
  if (names.length > 1) throw new UsageError('one --round at a time');
  const [name] = names;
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
  const cell = (c) => runCell(c, { appDir: suites[0].appDir, prompt: byId.get(c.id).prompt, capUsd, commit, dir });
  if (!(await runPhase({ dir, cells, capUsd, budgetUsd: config.roundBudgetUsd.activation, yes, cell }))) return;

  const rows = readRows(join(dir, 'runs.jsonl'));
  writeSummary(dir, renderActivation(rows, prompts, set, activationVerdict(rows, prompts, set)));
}

function writeSummary(dir, summary) {
  writeFileSync(join(dir, 'summary.md'), summary);
  console.log(`\n${summary}`);
}

// The cases of every suite, in the order the design lists them; `ids` narrows them down.
function loadCases(ids = []) {
  const all = suites.flatMap(({ appDir, casesDir }) => readdirSync(casesDir)
    .map((id) => ({ dir: join(casesDir, id), appDir, casesDir, ...readJson(join(casesDir, id, 'case.json')) }))
    .sort((a, b) => a.order - b.order));
  for (const id of ids) if (!all.some((c) => c.id === id)) throw new UsageError(`unknown case ${id}`);
  return all.filter((c) => !ids.length || ids.includes(c.id));
}

// What the fingerprint of these cases covers.
const setupOf = (cases) => ({
  evalsDir: here,
  config,
  cases: cases.map((c) => c.id),
  suites: suites.map((s) => ({ ...s, cases: cases.filter((c) => c.appDir === s.appDir).map((c) => c.id) })).filter((s) => s.cases.length),
});

// Prints a table; true when every case is sound.
async function soundCases(cases) {
  let sound = true;
  const mark = (pass) => (pass ? 'pass' : 'fail').padEnd(8);
  console.log(`${'case'.padEnd(20)}base    full    obvious alt`);
  for (const c of cases) {
    const r = await checkCase(c.dir, c.appDir);
    sound &&= r.ok;
    const verdict = r.ok ? 'ok' : `NOT OK${r.existing ? '' : ' (a version breaks the project specs)'}`;
    console.log(`${c.id.padEnd(20)}${[r.base, r.full, r.obvious, r.alt].map(mark).join('')}${verdict}`);
  }
  return sound;
}

async function checkCases(_, ids) {
  const cases = loadCases(ids);
  if (!cases.length) throw new UsageError('no cases to check');
  if (!(await soundCases(cases))) process.exitCode = 1;
}

// A cell runner that grades each session with the hidden tests of its case.
function gradedCell({ cases, capUsd, commit, dir }) {
  const byId = new Map(cases.map((c) => [c.id, c]));
  return (c) => runCell(c, { appDir: byId.get(c.id).appDir, prompt: byId.get(c.id).prompt, capUsd, commit, dir, judge: (r) => gradeRun({ ...r, caseDir: byId.get(c.id).dir }) });
}

const CALIBRATION_CAP = 3;

// Run one case once per arm and allow every later session three times what the dearer one cost.
async function calibrateCap({ case: id, yes }) {
  if (!id) throw new UsageError('--case is needed');
  const cases = loadCases([id]);
  const dir = join(resultsDir, `calibrate-${id}`);
  const cells = planCells({ ids: [id], arms: ['without', 'with'], trials: [1], seed: config.seed });
  const cell = gradedCell({ cases, capUsd: CALIBRATION_CAP, commit: pluginCommit(), dir });
  if (!(await runPhase({ dir, cells, capUsd: CALIBRATION_CAP, budgetUsd: config.roundBudgetUsd.screen, yes, cell }))) return;
  const rows = readRows(join(dir, 'runs.jsonl'));
  if (rows.some((r) => r.reason === 'cost-cap' || r.reason === 'timeout')) throw new UsageError('a calibration session was cut short; its cost says nothing');
  const main = Math.ceil(Number((30 * Math.max(...rows.map((r) => r.costUsd))).toFixed(6))) / 10;
  writeFileSync(configFile, readFileSync(configFile, 'utf8').replace(/("main":\s*)(null|[\d.]+)/, `$1${main}`));
  console.log(`${rows.map((r) => `${r.arm} ${r.costUsd.toFixed(3)} USD ${r.outcome}`).join(', ')}. capUsd.main = ${main}`);
}

async function screen({ round: rounds, cases: only, 'accept-zero': acceptZero = [], yes }) {
  const dir = roundDir(rounds);
  const capUsd = config.capUsd.main;
  if (!capUsd) throw new UsageError('no cost cap yet: run calibrate-cap first');
  const cases = only ? loadCases(only.split(',')) : loadCases().filter((c) => c.appDir === suites[0].appDir);
  const ids = cases.map((c) => c.id);
  if (yes && !(await soundCases(cases))) throw new UsageError('fix these cases before spending sessions on them');
  const cells = planCells({ ids, arms: ['without'], trials: [1, 2, 3], seed: config.seed });
  const cell = gradedCell({ cases, capUsd, commit: pluginCommit(), dir });
  if (!(await runPhase({ dir, cells, capUsd, budgetUsd: config.roundBudgetUsd.screen, yes, setup: fingerprint(setupOf(cases)), cell }))) return;
  const rows = readRows(join(dir, 'runs.jsonl'));
  writeSummary(dir, renderScreen(rows, ids, screenSelect(rows, ids, { acceptZero })));
}

// What a relaxed lock may accept as changed since screening. Never a case, an app or the skills.
const ACCEPTABLE = ['run.mjs', 'lib', 'config.capUsd.main'];

function lock({ round: rounds = [], 'accept-zero': acceptZero = [], pick, 'accept-change': acceptedChanges = [], replace }) {
  const refused = acceptedChanges.filter((c) => !pick || !ACCEPTABLE.includes(c));
  if (refused.length) throw new UsageError(`cannot accept a change of ${refused.join(', ')}; screen again`);
  if (!rounds.length) throw new UsageError('--round is needed');
  if (existsSync(lockFile) && !replace) throw new UsageError('already locked; a new lock needs --replace and a new comparison round');
  const found = new Map(); // case -> its runs in the latest round that has it
  const setups = new Map(); // case -> the setup of that round
  const versions = new Set();
  for (const name of rounds) {
    const rows = readRows(join(roundDir([name]), 'runs.jsonl'));
    if (!rows.length) throw new UsageError(`no runs in round ${name}`);
    const { setup } = readJson(join(roundDir([name]), 'manifest.json'));
    if (!setup?.hash) throw new UsageError(`${name} is not a screening round`);
    for (const id of new Set(rows.map((r) => r.id))) {
      found.set(id, rows.filter((r) => r.id === id));
      setups.set(id, setup);
    }
    for (const r of rows) versions.add(r.claudeVersion);
  }
  const picked = pick?.split(',');
  const judged = picked ? loadCases(picked) : loadCases([...found.keys()]);
  const changed = new Set(judged.flatMap((c) => {
    if (!setups.has(c.id)) throw new UsageError(`${c.id} was not screened in these rounds`);
    return verifyLock({ ...setupOf([c]), lock: setups.get(c.id) });
  }));
  const open = [...changed].filter((c) => !acceptedChanges.includes(c));
  if (open.length) throw new UsageError(`changed since screening: ${open.join(', ')}`);
  const rows = [...found.values()].flat();
  let selected = judged.map((c) => c.id);
  let relaxed = {};
  if (picked) {
    try {
      relaxed = { zeros: pickCases(rows, selected, { acceptZero }), acceptedChanges: [...changed].sort() };
    } catch (e) {
      throw new UsageError(e.message);
    }
  } else {
    const chosen = screenSelect(rows, selected, { acceptZero });
    if (!chosen.enough) throw new UsageError(`only ${chosen.selected.length} cases qualify; dropped: ${chosen.dropped.map((d) => `${d.id} (${d.reason})`).join(', ')}`);
    selected = chosen.selected;
  }
  if (versions.size !== 1) throw new UsageError(`screened with different claude versions: ${[...versions].join(', ')}`);
  const made = { ...createLock({ ...setupOf(loadCases(selected)), selected, claudeVersion: [...versions][0], commit: pluginCommit() }), ...relaxed };
  writeFileSync(lockFile, `${JSON.stringify(made, null, 2)}\n`);
  console.log(`locked: ${selected.join(', ')} · like-senior ${made.commit.slice(0, 7)} · cap ${made.capUsd} USD`);
}

const FIRST = [1, 2, 3, 4];
const EXTRA = [5, 6, 7, 8];

async function compare({ round, extra, yes }) {
  const dir = roundDir(round);
  if (!existsSync(lockFile)) throw new UsageError('nothing is locked yet');
  const locked = readJson(lockFile);
  const changed = verifyLock({ ...setupOf(loadCases(locked.cases)), lock: locked });
  if (changed.length) throw new UsageError(`changed since the lock: ${changed.join(', ')}`);

  if (extra && locked.zeros) throw new UsageError('a relaxed lock is for one round only; an unclear result is final');

  const file = join(dir, 'runs.jsonl');
  const first = readRows(file).filter((r) => FIRST.includes(r.trial));
  if (extra) {
    if (first.length < locked.cases.length * 2 * FIRST.length) throw new UsageError('finish the first 48 sessions first');
    if (compareVerdict(first, locked.cases).final) throw new UsageError('the result is already clear; no extra sessions');
  } else if (readRows(file).some((r) => EXTRA.includes(r.trial))) throw new UsageError('this round was extended: add --extra');

  const others = readdirSync(resultsDir).filter((name) => name !== round[0] && existsSync(join(resultsDir, name, 'manifest.json')) && readJson(join(resultsDir, name, 'manifest.json')).setup?.lock);
  if (others.length) console.log(`other comparison rounds: ${others.join(', ')}`);

  const cells = planCells({ ids: locked.cases, arms: ['without', 'with'], trials: extra ? [...FIRST, ...EXTRA] : FIRST, seed: locked.seed });
  const cell = gradedCell({ cases: loadCases(locked.cases), capUsd: locked.capUsd, commit: locked.commit, dir });
  const budgetUsd = config.roundBudgetUsd.compare * (extra ? 2 : 1);
  const expect = { model: locked.model, claudeVersion: locked.claudeVersion, commit: locked.commit };
  if (!(await runPhase({ dir, cells, capUsd: locked.capUsd, budgetUsd, yes, expect, setup: { lock: lockId(locked) }, cell }))) return;
  const rows = readRows(file);
  writeSummary(dir, renderCompare(rows, locked, compareVerdict(rows, locked.cases)));
}

const COMMANDS = { activation, 'check-cases': checkCases, 'calibrate-cap': calibrateCap, screen, lock, compare };

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      round: { type: 'string', multiple: true }, holdout: { type: 'boolean' }, extra: { type: 'boolean' }, replace: { type: 'boolean' }, yes: { type: 'boolean' },
      case: { type: 'string' }, cases: { type: 'string' }, 'accept-zero': { type: 'string', multiple: true }, pick: { type: 'string' }, 'accept-change': { type: 'string', multiple: true },
    },
  });
  const command = COMMANDS[positionals[0]];
  if (!command) throw new UsageError(USAGE);
  await command(values, positionals.slice(1));
} catch (e) {
  if (!(e instanceof UsageError) && !(e instanceof RoundError) && !e.code?.startsWith?.('ERR_PARSE_ARGS')) throw e;
  console.error(e.message);
  process.exitCode = 2;
}
