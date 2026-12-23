// Run one headless claude session and sort its outcome: gradable, over the cost cap, hung, or infrastructure failure.
import { spawn, spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTrace } from './trace.mjs';

export class InfraError extends Error {
  constructor(kind, message, raw = '') {
    super(message);
    this.raw = raw; // the trace so far; its rate_limit_event says when a limit resets
    this.name = 'InfraError';
    this.kind = kind; // 'limit': stop now. 'crash': worth another try.
  }
}

export function buildArgs({ run, config, capUsd }) {
  // The plugin sits outside the workspace, so its references need their own read rule (`//` marks an absolute path).
  const allowed = [...config.allowedTools];
  if (run.plugin) allowed.push(`Read(/${run.plugin.replace(/\\/g, '/').replace(/^([a-z]):/i, (_, d) => `/${d.toLowerCase()}`)}/**)`);
  return [
    ...config.claude.args,
    '-p',
    '--output-format', 'stream-json', '--verbose',
    '--setting-sources', 'project',
    '--strict-mcp-config',
    '--no-session-persistence',
    '--permission-mode', 'dontAsk',
    '--tools', config.tools,
    '--allowedTools', allowed.join(','),
    '--disallowedTools', config.disallowedTools.join(','),
    '--max-budget-usd', String(capUsd),
    '--model', config.model,
    // Without it, one refused command makes the agent believe Bash is off, and it stops running tests.
    '--append-system-prompt', config.systemNote,
    ...(run.plugin ? ['--plugin-dir', run.plugin] : []),
  ];
}

// A runner started from inside a Claude session inherits its effort level, sockets and ids.
const KEEP = new Set(['CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDE_CONFIG_DIR']);
// Paths the agent must not learn about: `env` alone would show them (PWD, OLDPWD, PATH, npm_*).
const PRIVATE = [fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, ''), join(homedir(), '.claude')];
const isPrivate = (value) => PRIVATE.some((p) => value.includes(p));
export function cleanEnv(extra = {}) {
  const inherited = Object.entries(process.env)
    .filter(([k]) => KEEP.has(k) || !/^(CLAUDE|MCP_|NODE_TEST_CONTEXT$)/i.test(k))
    .map(([k, v]) => [k, /^path$/i.test(k) ? v.split(delimiter).filter((p) => !isPrivate(p)).join(delimiter) : v])
    .filter(([k, v]) => KEEP.has(k) || !isPrivate(v));
  return { ...Object.fromEntries(inherited), ...extra };
}

export function killTree(child) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)], { stdio: 'ignore' });
  else try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ }
}

const LIMIT = /(usage|rate|session|weekly).{0,20}limit|quota/i;

export async function runSession({ run, prompt, config, capUsd }) {
  const child = spawn(config.claude.command, buildArgs({ run, config, capUsd }), {
    cwd: run.workspace,
    env: cleanEnv(config.env),
    detached: process.platform !== 'win32', // own process group, so killTree reaches grandchildren
    windowsHide: true,
  });
  const out = [];
  const err = [];
  child.stdout.on('data', (d) => out.push(d));
  child.stderr.on('data', (d) => err.push(d));
  child.stdin.on('error', () => {}); // the process may die before reading the prompt
  child.stdin.end(prompt);

  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; killTree(child); }, config.timeoutMs);
  const spawnError = await new Promise((done) => { child.on('error', done); child.on('close', () => done(null)); });
  clearTimeout(timer);
  if (spawnError) throw new InfraError('crash', `cannot start claude: ${spawnError.message}`);

  const raw = Buffer.concat(out).toString('utf8');
  const trace = parseTrace(raw);
  if (timedOut) return { trace, raw, timedOut, capped: false };

  // Only claude's own messages can say so; the agent may be writing about rate limits.
  const stderr = Buffer.concat(err).toString('utf8');
  const refused = /"rate_limit_info":\{"status":"rejected"/.test(raw);
  const kind = (message) => (refused || LIMIT.test(message) ? 'limit' : 'crash');
  const detail = `${trace.answer} ${stderr}`.trim().slice(0, 500);
  if (!trace.result) throw new InfraError(kind(stderr), `no result from claude: ${detail}`, raw);
  const capped = trace.result.subtype === config.budgetSubtype;
  if (trace.result.isError && !capped) throw new InfraError(kind(`${trace.result.text} ${stderr}`), `${trace.result.subtype}: ${detail}`, raw);
  return { trace, raw, timedOut, capped };
}
