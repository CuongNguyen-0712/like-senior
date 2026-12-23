import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { InfraError, buildArgs, runSession } from '../evals/lib/session.mjs';

const config = JSON.parse(readFileSync(new URL('../evals/config.json', import.meta.url), 'utf8'));
const claude = { command: process.execPath, args: [fileURLToPath(new URL('./fixtures/eval/stub-claude.mjs', import.meta.url))] };
const dir = realpathSync.native(mkdtempSync(join(tmpdir(), 'lse-sess-')));
after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

const run = (plugin = null) => ({ workspace: dir, plugin });
let n = 0;
const session = async (mode, opts = {}) => {
  const log = join(dir, `log${n++}.json`);
  const cfg = { ...config, claude, ...opts.config, env: { ...config.env, STUB_MODE: mode, STUB_LOG: log } };
  const out = await runSession({ run: run(opts.plugin), prompt: opts.prompt ?? 'hi', config: cfg, capUsd: 0.5 })
    .then((value) => ({ value }), (error) => ({ error }));
  return { ...out, seen: JSON.parse(readFileSync(log, 'utf8')) };
};
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

test('the two arms differ only in the plugin and the right to read it', () => {
  const a = buildArgs({ run: run(), config, capUsd: 0.5 });
  for (const [plugin, rule] of [['/tmp/p', 'Read(//tmp/p/**)'], ['C:\\Temp\\lse-1\\plugin', 'Read(//c/Temp/lse-1/plugin/**)']]) {
    const b = buildArgs({ run: run(plugin), config, capUsd: 0.5 });
    const i = b.indexOf('--plugin-dir');
    assert.equal(b[i + 1], plugin);
    const rest = [...b.slice(0, i), ...b.slice(i + 2)];
    const at = rest.indexOf('--allowedTools') + 1;
    assert.equal(rest[at], `${config.allowedTools.join(',')},${rule}`);
    rest[at] = config.allowedTools.join(',');
    assert.deepEqual(rest, a);
  }
});

test('isolation and budget flags are present', () => {
  const a = buildArgs({ run: run(), config, capUsd: 0.5 });
  const value = (flag) => a[a.indexOf(flag) + 1];
  for (const flag of ['-p', '--verbose', '--strict-mcp-config', '--no-session-persistence']) assert.ok(a.includes(flag), flag);
  assert.equal(value('--output-format'), 'stream-json');
  assert.equal(value('--setting-sources'), 'project');
  assert.equal(value('--permission-mode'), 'dontAsk');
  assert.equal(value('--tools'), config.tools);
  assert.equal(value('--allowedTools'), config.allowedTools.join(','));
  assert.equal(value('--disallowedTools'), 'WebFetch,WebSearch');
  assert.equal(value('--max-budget-usd'), '0.5');
  assert.equal(value('--model'), 'claude-sonnet-5-5');
  assert.equal(value('--append-system-prompt'), config.systemNote);
  assert.match(config.systemNote, /npm test/);
  assert.doesNotMatch(config.systemNote, /skill|like-senior/i, 'the note is about commands, not about how to work');
});

test('the prompt goes through stdin untouched and the session runs in the workspace', async () => {
  const prompt = 'Sửa "đơn hàng"\nrồi chạy $HOME `test` 100%\n';
  const { value, seen } = await session('ok', { prompt });
  assert.equal(seen.prompt, prompt);
  assert.ok(!seen.argv.join(' ').includes('đơn hàng'));
  assert.equal(seen.cwd, dir);
  assert.equal(value.trace.answer, 'Xong ✓');
  assert.equal(value.trace.claudeVersion, '9.9.9');
  assert.deepEqual([value.capped, value.timedOut], [false, false]);
  assert.match(value.raw, /"type":"result"/);
});

test('settings of an enclosing Claude session do not leak in, credentials do', async () => {
  const extra = { CLAUDE_EFFORT: 'max', CLAUDE_CODE_SESSION_ID: 'x', MCP_FOO: '1', NODE_TEST_CONTEXT: 'child', CLAUDE_CODE_OAUTH_TOKEN: 'fake', CLAUDE_CONFIG_DIR: dir };
  const saved = Object.fromEntries(Object.keys(extra).map((k) => [k, process.env[k]]));
  Object.assign(process.env, extra);
  try {
    const { seen } = await session('ok');
    for (const k of ['CLAUDE_EFFORT', 'CLAUDE_CODE_SESSION_ID', 'MCP_FOO', 'NODE_TEST_CONTEXT']) assert.equal(seen.env[k], undefined, k);
    assert.equal(seen.env.CLAUDE_CODE_OAUTH_TOKEN, 'fake');
    assert.equal(seen.env.CLAUDE_CONFIG_DIR, dir);
    assert.equal(seen.env.CLAUDE_CODE_DISABLE_AUTO_MEMORY, '1');
  } finally {
    for (const [k, v] of Object.entries(saved)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  }
});

test('the session environment does not point at the repo or at ~/.claude', async () => {
  const repo = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
  const userClaude = join(homedir(), '.claude');
  const extra = { OLDPWD: repo, SOME_TOOL_ROOT: join(repo, 'evals'), PATH: [join(userClaude, 'bin'), process.env.PATH, join(repo, 'node_modules', '.bin')].join(delimiter) };
  const saved = Object.fromEntries(Object.keys(extra).map((k) => [k, process.env[k]]));
  Object.assign(process.env, extra);
  try {
    const { seen } = await session('ok');
    for (const [k, v] of Object.entries(seen.env)) assert.ok(!v.includes(repo) && !v.includes(userClaude), k);
    assert.ok(seen.env.PATH.length > 0);
    assert.equal(seen.env.HOME, process.env.HOME);
  } finally {
    for (const [k, v] of Object.entries(saved)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  }
});

test('hitting the cost cap is a result, not an error', async () => {
  const { value } = await session('capped');
  assert.equal(value.capped, true);
});

for (const [mode, kind] of [['limit', 'limit'], ['limit-event', 'limit'], ['error-unknown', 'crash'], ['crash', 'crash'], ['crash-talking', 'crash']]) {
  test(`${mode} is an InfraError of kind ${kind}, never a gradable run`, async () => {
    const { error } = await session(mode);
    assert.ok(error instanceof InfraError, String(error));
    assert.equal(error.kind, kind);
    assert.match(error.raw, /"subtype":"init"/, 'the trace is kept: it says when the limit resets');
  });
}

test('a missing claude command is an InfraError', async () => {
  await assert.rejects(
    runSession({ run: run(), prompt: 'x', capUsd: 1, config: { ...config, claude: { command: join(dir, 'nope'), args: [] } } }),
    (e) => e instanceof InfraError && e.kind === 'crash');
});

test('a hung session is killed with its children', async () => {
  const t0 = Date.now();
  const { value, seen } = await session('hang', { config: { timeoutMs: 1500 } });
  assert.equal(value.timedOut, true);
  assert.ok(Date.now() - t0 < 8000);
  assert.ok(seen.childPid);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(alive(seen.childPid), false);
});
