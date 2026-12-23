// Run one headless claude session and sort its outcome: gradable, over the cost cap, hung, or infrastructure failure.
import { spawn, spawnSync } from 'node:child_process';
import { parseTrace } from './trace.mjs';

export class InfraError extends Error {
  constructor(kind, message) {
    super(message);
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
    ...(run.plugin ? ['--plugin-dir', run.plugin] : []),
  ];
}

// A runner started from inside a Claude session inherits its effort level, sockets and ids.
const KEEP = new Set(['CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDE_CONFIG_DIR']);
function childEnv(config) {
  const inherited = Object.entries(process.env)
    .filter(([k]) => KEEP.has(k) || !/^(CLAUDE|MCP_|NODE_TEST_CONTEXT$)/i.test(k));
  return { ...Object.fromEntries(inherited), ...config.env };
}

function killTree(child) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)], { stdio: 'ignore' });
  else try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ }
}

const LIMIT = /(usage|rate|session|weekly).{0,20}limit|quota/i;

export async function runSession({ run, prompt, config, capUsd }) {
  const child = spawn(config.claude.command, buildArgs({ run, config, capUsd }), {
    cwd: run.workspace,
    env: childEnv(config),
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

  const detail = `${trace.answer} ${Buffer.concat(err).toString('utf8')}`.trim().slice(0, 500);
  if (!trace.result) throw new InfraError(LIMIT.test(detail) ? 'limit' : 'crash', `no result from claude: ${detail}`);
  const capped = trace.result.subtype === config.budgetSubtype;
  if (trace.result.isError && !capped) throw new InfraError(LIMIT.test(detail) ? 'limit' : 'crash', `${trace.result.subtype}: ${detail}`);
  return { trace, raw, timedOut, capped };
}
