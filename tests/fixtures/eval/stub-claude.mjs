// Stands in for the claude CLI in tests. Behaviour comes from env STUB_MODE; what it saw goes to STUB_LOG.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const mode = process.env.STUB_MODE ?? 'ok';
const prompt = readFileSync(0, 'utf8');
const log = (extra) =>
  process.env.STUB_LOG &&
  writeFileSync(process.env.STUB_LOG, JSON.stringify({ argv: process.argv.slice(2), prompt, cwd: process.cwd(), env: process.env, ...extra }));
const say = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const result = (o) =>
  say({ type: 'result', subtype: 'success', is_error: false, duration_ms: 10, num_turns: 1, result: 'Xong ✓', total_cost_usd: Number(process.env.STUB_COST ?? 0.01), usage: { output_tokens: 5 }, permission_denials: [], ...o });

log({ files: existsSync('src') ? readdirSync('src').map((f) => `src/${f}`) : [] });
// STUB_FILES: { path: content } to write in the workspace, as an agent would.
for (const [file, body] of Object.entries(JSON.parse(process.env.STUB_FILES ?? '{}'))) if (existsSync(file)) writeFileSync(file, body);
say({ type: 'system', subtype: 'init', model: 'claude-sonnet-5-5', claude_code_version: '9.9.9', skills: [], tools: [] });

if (mode === 'activate-all') {
  say({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 't', name: 'Skill', input: { skill: 'like-senior:like-senior' } }] } });
  say({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't', content: 'Launching skill' }] } });
}
if (mode === 'ok' || mode === 'activate-all') result({});
if (mode === 'capped') { result({ subtype: 'error_max_budget_usd', is_error: true, result: undefined }); process.exitCode = 1; }
if (mode === 'limit') { result({ is_error: true, result: "You've hit your session limit · resets 3pm" }); process.exitCode = 1; }
if (mode === 'error-unknown') { result({ subtype: 'error_during_execution', is_error: true, result: 'Something odd' }); process.exitCode = 1; }
if (mode === 'limit-event') {
  say({ type: 'rate_limit_event', rate_limit_info: { status: 'rejected', resetsAt: 1 } });
  process.exitCode = 1;
}
if (mode === 'crash-talking') { // the agent's own words are not a usage limit
  say({ type: 'assistant', message: { content: [{ type: 'text', text: 'Tôi sửa rate limit theo ADR, xem quota.' }] } });
  say({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed', overageStatus: 'rejected' } });
  process.exitCode = 1;
}
if (mode === 'crash') { process.stderr.write('boom\n'); process.exitCode = 1; }
if (mode === 'hang') {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  log({ childPid: child.pid });
  setInterval(() => {}, 1000);
}
