import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
  assert.equal(readdirSync(join(out, 'traces')).length, 6);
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
