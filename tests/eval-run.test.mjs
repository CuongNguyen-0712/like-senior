import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fingerprint, lockId } from '../evals/lib/lock.mjs';
import { makeMiniApp } from './helpers.mjs';

const cli = fileURLToPath(new URL('../evals/run.mjs', import.meta.url));
const stub = fileURLToPath(new URL('./fixtures/eval/stub-claude.mjs', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'lse-cli-'));
after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

const config = JSON.parse(readFileSync(new URL('../evals/config.json', import.meta.url), 'utf8'));
const configFile = join(dir, 'config.json');
writeFileSync(configFile, JSON.stringify({ ...config, claude: { command: process.execPath, args: [stub] } }));

const run = (args, mode = 'activate-all', extra = {}) => {
  const env = { ...process.env, EVAL_CONFIG: configFile, EVAL_RESULTS: join(dir, 'results'), EVAL_ALLOW_DIRTY: '1', STUB_MODE: mode, ...extra };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', env });
};

test('without --yes nothing runs and the cost is shown', () => {
  const log = join(dir, 'never.json');
  const r = run(['activation', '--round', 'dry'], 'ok', { STUB_LOG: log });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /24 sessions/);
  assert.match(r.stdout, /2\.88 USD/);
  assert.equal(existsSync(log), false);
});

test('a holdout round writes rows, traces and a summary', () => {
  const log = join(dir, 'seen.json');
  const r = run(['activation', '--round', 'h1', '--holdout', '--yes'], 'activate-all', { STUB_LOG: log });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const out = join(dir, 'results', 'h1');
  const rows = readFileSync(join(out, 'runs.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(rows.length, 6);
  assert.ok(rows.every((x) => x.activated && x.arm === 'with' && x.costUsd === 0.01));
  for (const kind of ['.jsonl', '.diff']) assert.equal(readdirSync(join(out, 'traces')).filter((f) => f.endsWith(kind)).length, 6, kind);
  const summary = readFileSync(join(out, 'summary.md'), 'utf8');
  assert.match(summary.split('\n')[0], /KHÔNG ĐẠT/); // the stub also activates on the prompts that should not
  assert.match(summary, /4\/4/);
  assert.match(summary, /2\/2/);

  const seen = JSON.parse(readFileSync(log, 'utf8'));
  assert.ok(seen.prompt.endsWith(config.closingLine));
  assert.ok(seen.argv.includes('--plugin-dir'));
  assert.ok(!existsSync(seen.cwd), 'the workspace is removed afterwards');
});

test('a stopped round exits 3 and says how to continue', () => {
  const r = run(['activation', '--round', 'lim', '--holdout', '--yes'], 'limit');
  assert.equal(r.status, 3);
  assert.match(r.stdout + r.stderr, /limit/);
  assert.match(r.stdout + r.stderr, /same command/);
  assert.equal(existsSync(join(dir, 'results', 'lim', 'summary.md')), false);
  assert.ok(readdirSync(join(dir, 'results', 'lim', 'traces')).some((f) => /\.failed-\d+\.jsonl$/.test(f)), 'the failed trace is kept');
});

test('bad usage exits 2', () => {
  for (const args of [[], ['nope'], ['activation'], ['activation', '--round', '../x', '--yes']]) assert.equal(run(args).status, 2, args.join(' '));
});

// Screening, lock and comparison, on a tiny app. Most rows are written ahead so only a few stub sessions run.
const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
const mini = makeMiniApp(join(dir, 'mini'), ids);
const mainConfig = join(dir, 'main.json');
const saveConfig = (main) => writeFileSync(mainConfig, `${JSON.stringify({ ...config, claude: { command: process.execPath, args: [stub] }, capUsd: { activation: 0.12, main } }, null, 2)}\n`);
const results = join(dir, 'results');
const phase = (args, extra = {}) => run(args, extra.mode ?? 'ok', { EVAL_CONFIG: mainConfig, EVAL_APP: mini.appDir, EVAL_CASES: mini.casesDir, EVAL_LOCK: join(dir, 'lock.json'), STUB_FILES: JSON.stringify(mini.solved), ...extra });
const commit = spawnSync('git', ['log', '-1', '--format=%H', '--', 'skills', 'hooks', '.claude-plugin'], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' }).stdout.trim();
const seen = { model: 'claude-sonnet-5-5', claudeVersion: '9.9.9', commit };
const setupNow = (cases) => fingerprint({ config: JSON.parse(readFileSync(mainConfig, 'utf8')), cases, evalsDir: fileURLToPath(new URL('../evals', import.meta.url)), appDir: mini.appDir, casesDir: mini.casesDir });
const lockSetup = () => ({ lock: lockId(JSON.parse(readFileSync(join(dir, 'lock.json'), 'utf8'))) });
const writeRound = (name, cells, setup = existsSync(join(dir, 'lock.json')) ? lockSetup() : setupNow([...new Set(cells.map((c) => c.id))])) => {
  mkdirSync(join(results, name), { recursive: true });
  writeFileSync(join(results, name, 'runs.jsonl'), cells.map((c) => `${JSON.stringify({ reason: null, violations: [], activated: false, askedInstead: false, guardDenials: 0, costUsd: 0.01, tokens: 5, toolCalls: 1, durationMs: 10, ...seen, ...c })}\n`).join(''));
  writeFileSync(join(results, name, 'manifest.json'), JSON.stringify({ expect: seen, setup }));
};
const cellsOf = (arms, trials, won) => ids.flatMap((id) => arms.flatMap((arm) => trials.map((trial) => ({ id, arm, trial, outcome: won(id, arm, trial) ? 'success' : 'fail' }))));
const readRound = (name) => readFileSync(join(results, name, 'runs.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));

test('calibrate-cap sets three times the dearer arm, rounded up', () => {
  saveConfig(null);
  assert.equal(phase(['screen', '--round', 'early', '--yes']).status, 2, 'no screening before there is a cap');
  assert.equal(phase(['calibrate-cap', '--case', 'a']).status, 0);
  assert.equal(JSON.parse(readFileSync(mainConfig, 'utf8')).capUsd.main, null, 'nothing happens without --yes');
  const r = phase(['calibrate-cap', '--case', 'a', '--yes'], { STUB_COST: '0.21' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(JSON.parse(readFileSync(mainConfig, 'utf8')).capUsd, { activation: 0.12, main: 0.7 });
});

test('screen grades the plain arm three times and reports', () => {
  saveConfig(0.7);
  const r = phase(['screen', '--round', 's1', '--cases', 'a', '--yes']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const rows = readRound('s1');
  assert.deepEqual(rows.map((x) => [x.id, x.arm, x.outcome]), Array(3).fill(['a', 'without', 'success']));
  assert.match(readFileSync(join(results, 's1', 'summary.md'), 'utf8'), /quá dễ/);
  assert.ok(readdirSync(join(results, 's1', 'traces')).includes('a-without-1.diff'));
  assert.equal(phase(['lock', '--round', 's1']).status, 2, 'one case is not enough to lock');
});

test('lock joins rounds, the later one replacing a case', () => {
  saveConfig(0.7);
  writeRound('s2', cellsOf(['without'], [1, 2, 3], (id, _, trial) => (id === 'b' ? true : trial === 1)));
  assert.equal(phase(['lock', '--round', 's2']).status, 2);
  writeRound('s3', cellsOf(['without'], [1, 2, 3], (id, _, trial) => trial < 3).filter((c) => c.id === 'b'));
  const r = phase(['lock', '--round', 's2', '--round', 's3']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const lock = JSON.parse(readFileSync(join(dir, 'lock.json'), 'utf8'));
  assert.deepEqual([lock.cases, lock.commit, lock.claudeVersion, lock.capUsd], [ids, commit, '9.9.9', 0.7]);
  const again = phase(['lock', '--round', 's2', '--round', 's3']);
  assert.equal(again.status, 2, 'an existing lock is not overwritten by accident');
  assert.match(again.stderr, /--replace/);
  assert.equal(phase(['lock', '--round', 's2', '--round', 's3', '--replace']).status, 0);
});

test('lock refuses a set that is not the one that was screened', () => {
  const lockArgs = ['lock', '--round', 's2', '--round', 's3', '--replace'];
  const changed = (file, edit, expected) => {
    const before = readFileSync(file, 'utf8');
    writeFileSync(file, edit(before));
    const r = phase(lockArgs);
    writeFileSync(file, before);
    assert.equal(r.status, 2, expected);
    assert.match(r.stderr, new RegExp(expected));
  };
  changed(join(mini.casesDir, 'c', 'case.json'), (s) => `${s} `, 'cases/c');
  changed(join(mini.appDir, 'src', 'a.js'), (s) => `${s}\n`, 'sample-app');
  changed(mainConfig, (s) => s.replace('"main": 0.7', '"main": 9.9'), 'config.capUsd.main');
  assert.equal(phase(lockArgs).status, 0);
});

test('lock --pick keeps reviewed cases that were never solved', () => {
  const lockFile = join(dir, 'pick.json');
  const pick = (args, extra = {}) => phase(['lock', '--round', 'p1', '--pick', ids.join(','), ...args], { EVAL_LOCK: lockFile, ...extra });
  const setup = setupNow(ids);
  const round = (won, change = (c) => c) => writeRound('p1', cellsOf(['without'], [1, 2, 3], won).map(change), setup);
  const mostlyNever = (id, _, trial) => ['a', 'b'].includes(id) && trial === 1;
  const zeros = ['c', 'd', 'e', 'f'].flatMap((id) => ['--accept-zero', id]);

  round(mostlyNever);
  assert.match(pick([]).stderr, /c .*accept-zero/);
  assert.match(phase(['lock', '--round', 'p1', '--pick', 'a,b', ...zeros], { EVAL_LOCK: lockFile }).stderr, /six/);
  round((id, _, trial) => id === 'a' || mostlyNever(id, _, trial));
  assert.match(pick(zeros).stderr, /a .*every time/);
  round(mostlyNever, (c) => (c.id === 'd' ? { ...c, cut: 'cost-cap' } : c));
  assert.match(pick(zeros).stderr, /d .*cut short/);
  round(mostlyNever);
  assert.equal(existsSync(lockFile), false);

  setup.hash['run.mjs'] = 'older';
  round(mostlyNever);
  assert.match(pick(zeros).stderr, /changed since screening: run\.mjs/);
  assert.equal(pick([...zeros, '--accept-change', 'cases/a']).status, 2, 'a changed case has to be screened again');
  const r = pick([...zeros, '--accept-change', 'run.mjs']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const lock = JSON.parse(readFileSync(lockFile, 'utf8'));
  assert.deepEqual([lock.cases, lock.zeros, lock.acceptedChanges], [ids, ['c', 'd', 'e', 'f'], ['run.mjs']]);
});

test('cases of two suites run on their own app and are locked together', () => {
  const other = makeMiniApp(join(dir, 'mini2'), ['x', 'y', 'z']);
  writeFileSync(join(other.appDir, 'src', 'only-here.js'), '');
  const suites = [{ app: mini.appDir, cases: mini.casesDir }, { app: join(dir, 'mini2', 'second-app'), cases: other.casesDir }];
  cpSync(other.appDir, suites[1].app, { recursive: true });
  const twoConfig = join(dir, 'two.json');
  writeFileSync(twoConfig, JSON.stringify({ ...JSON.parse(readFileSync(mainConfig, 'utf8')), suites }));
  const lockFile = join(dir, 'two-lock.json');
  const two = (args, extra = {}) => run(args, 'ok', { EVAL_CONFIG: twoConfig, EVAL_LOCK: lockFile, STUB_FILES: JSON.stringify(mini.solved), ...extra });

  const all = two(['check-cases']);
  assert.equal(all.status, 0, all.stdout + all.stderr);
  for (const id of [...ids, 'x', 'y', 'z']) assert.match(all.stdout, new RegExp(`^${id} .*ok$`, 'm'));
  assert.match(two(['screen', '--round', 'dry2']).stdout, /18 sessions/, 'only the first suite unless asked');

  // Screened apart, each round with the fingerprint of its own suite.
  const part = (name, mine, suite) => writeRound(name, mine.flatMap((id) => [1, 2, 3].map((trial) => ({ id, arm: 'without', trial, outcome: trial === 1 ? 'success' : 'fail' }))),
    fingerprint({ config: JSON.parse(readFileSync(twoConfig, 'utf8')), cases: mine, evalsDir: fileURLToPath(new URL('../evals', import.meta.url)), appDir: suite.app, casesDir: suite.cases }));
  part('t1', ['a', 'b', 'c'], suites[0]);
  part('t2', ['x', 'y', 'z'], suites[1]);
  const locked = two(['lock', '--round', 't1', '--round', 't2', '--pick', 'a,b,c,x,y,z']);
  assert.equal(locked.status, 0, locked.stdout + locked.stderr);
  const { hash } = JSON.parse(readFileSync(lockFile, 'utf8'));
  assert.ok(hash.app && hash['second-app'] && hash['cases/a'] && hash['cases/x']);

  const seenLog = join(dir, 'suites.json');
  const cells = ['a', 'b', 'c', 'x', 'y', 'z'].flatMap((id) => ['without', 'with'].flatMap((arm) => [1, 2, 3, 4].map((trial) => ({ id, arm, trial, outcome: 'fail' }))));
  writeRound('t3', cells.filter((c) => !(c.id === 'x' && c.arm === 'without' && c.trial === 1)), { lock: lockId(JSON.parse(readFileSync(lockFile, 'utf8'))) });
  const r = two(['compare', '--round', 't3', '--yes'], { STUB_LOG: seenLog });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(JSON.parse(readFileSync(seenLog, 'utf8')).files.includes('src/only-here.js'));

  const more = two(['compare', '--round', 't3', '--extra', '--yes']);
  assert.equal(more.status, 2);
  assert.match(more.stderr, /one round only/);

  writeFileSync(join(suites[1].app, 'src', 'only-here.js'), '// changed');
  assert.match(two(['compare', '--round', 't4']).stderr, /second-app/);
});

test('a comparison cannot continue under a new lock', () => {
  writeRound('c0', cellsOf(['without', 'with'], [1, 2, 3, 4], () => true).slice(2), { lock: 'older' });
  const r = phase(['compare', '--round', 'c0', '--yes']);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /different setup/);
  assert.equal(readRound('c0').length, 46);
});

test('compare runs both arms, stops at a clear result and refuses more', () => {
  const won = (id, arm, trial) => trial === 1 || (arm === 'with' && trial <= 3);
  writeRound('c1', cellsOf(['without', 'with'], [1, 2, 3, 4], won).filter((c) => !(c.id === 'a' && c.trial === 1)));
  const dry = phase(['compare', '--round', 'c1']);
  assert.match(dry.stdout, /2 sessions/);
  assert.match(dry.stdout, /other comparison rounds: c0/);
  const r = phase(['compare', '--round', 'c1', '--yes'], { mode: 'activate-all' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(readRound('c1').length, 48);
  assert.match(readFileSync(join(results, 'c1', 'summary.md'), 'utf8').split('\n')[0], /CÓ TÍN HIỆU TỐT/);
  const extra = phase(['compare', '--round', 'c1', '--extra', '--yes']);
  assert.equal(extra.status, 2);
  assert.match(extra.stderr, /clear/);
});

test('an unclear comparison may be extended once', () => {
  const won = (id, arm, trial) => trial === 1 || (arm === 'with' && id === 'a');
  writeRound('c2', cellsOf(['without', 'with'], [1, 2, 3, 4], won));
  assert.equal(phase(['compare', '--round', 'c2', '--extra', '--yes'], { mode: 'limit' }).status, 3, 'the extra round starts');
  writeRound('c3', cellsOf(['without', 'with'], [1, 2, 3, 4], won).slice(1));
  const early = phase(['compare', '--round', 'c3', '--extra', '--yes']);
  assert.equal(early.status, 2);
  assert.match(early.stderr, /first/);
  writeRound('c4', cellsOf(['without', 'with'], [1, 2, 3, 4, 5, 6, 7, 8], won));
  const done = phase(['compare', '--round', 'c4', '--extra', '--yes']);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.match(readFileSync(join(results, 'c4', 'summary.md'), 'utf8').split('\n')[0], /CHƯA RÕ/);
  assert.equal(phase(['compare', '--round', 'c4', '--yes']).status, 2, 'the shorter result may not replace the longer one');
});

test('compare refuses when something locked has changed', () => {
  const file = join(mini.casesDir, 'a', 'case.json');
  const before = readFileSync(file, 'utf8');
  writeFileSync(file, `${before} `);
  const r = phase(['compare', '--round', 'c9', '--yes']);
  writeFileSync(file, before);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /cases\/a/);
});

test('screen starts nothing when a case is unsound', () => {
  const bad = join(dir, 'bad');
  cpSync(mini.casesDir, bad, { recursive: true });
  rmSync(join(bad, 'a', 'solutions', 'full'), { recursive: true });
  mkdirSync(join(bad, 'a', 'solutions', 'full'));
  const log = join(dir, 'unsound.json');
  const r = phase(['screen', '--round', 's9', '--cases', 'a', '--yes'], { EVAL_CASES: bad, STUB_LOG: log });
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stdout, /NOT OK/);
  assert.equal(existsSync(log), false);
});
