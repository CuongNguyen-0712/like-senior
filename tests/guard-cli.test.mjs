import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalize } from '../hooks/scripts/guard.mjs';

const SCRIPT = fileURLToPath(new URL('../hooks/scripts/guard.mjs', import.meta.url));
const CWD = mkdtempSync(join(tmpdir(), 'ls-cli-'));

const run = (args, stdin) => spawnSync(process.execPath, [SCRIPT, ...args], { input: stdin, encoding: 'utf8' });

// Shapes per docs/host-capabilities.md (Claude hooks reference; Codex pre-tool-use input schema).
const claudeBash = (command, cwd = CWD) => ({
  session_id: 's', transcript_path: '/t.jsonl', cwd, permission_mode: 'default',
  hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command, description: 'x' }, tool_use_id: 'u1',
});
const codexBase = (tool_name, tool_input, cwd = CWD) => ({
  session_id: 's', transcript_path: null, cwd, hook_event_name: 'PreToolUse', model: 'gpt-5',
  permission_mode: 'default', turn_id: 't1', tool_name, tool_use_id: 'u1', tool_input,
});
const codexBash = (command, cwd) => codexBase('Bash', { command }, cwd);
const PATCH = [
  '*** Begin Patch',
  '*** Update File: .agents/like-senior/guard.json',
  '@@',
  '-{}',
  '+{"protectedBranches": []}',
  '*** End Patch',
].join('\n');

const decision = (r) => JSON.parse(r.stdout).hookSpecificOutput;

test('normalize: claude Bash', () => {
  assert.deepEqual(normalize(claudeBash('ls'), 'claude'), { tool: 'Bash', command: 'ls', paths: [], cwd: CWD });
});

test('normalize: claude Read/Edit/NotebookEdit/Grep paths', () => {
  const h = (tool_name, tool_input) => ({ ...claudeBash(''), tool_name, tool_input });
  assert.deepEqual(normalize(h('Read', { file_path: 'C:\\p\\.env' }), 'claude').paths, ['C:\\p\\.env']);
  assert.deepEqual(normalize(h('NotebookEdit', { notebook_path: 'a.ipynb' }), 'claude').paths, ['a.ipynb']);
  assert.deepEqual(normalize(h('Grep', { pattern: 'x', path: 'src' }), 'claude').paths, ['src']);
});

test('normalize: Grep glob is a path, Glob pattern is not', () => {
  const h = (tool_name, tool_input) => ({ ...claudeBash(''), tool_name, tool_input });
  assert.deepEqual(normalize(h('Grep', { pattern: 'KEY', glob: '.env*', output_mode: 'content' }), 'claude').paths, ['.env*']);
  assert.deepEqual(normalize(h('Glob', { pattern: '**/*.ts' }), 'claude').paths, []);
});

test('normalize: codex apply_patch takes paths from patch headers, not as a command', () => {
  const patch = '*** Begin Patch\n*** Add File: a.txt\n+DROP TABLE x\n*** Delete File: b.txt\n*** Update File: c.txt\n*** Move to: d.txt\n*** End Patch';
  const c = normalize(codexBase('apply_patch', { command: patch }), 'codex');
  assert.equal(c.tool, 'apply_patch');
  assert.equal(c.command, undefined);
  assert.deepEqual(c.paths, ['a.txt', 'b.txt', 'c.txt', 'd.txt']);
});

test('normalize: MCP tool path-like inputs are collected', () => {
  const c = normalize({ ...claudeBash(''), tool_name: 'mcp__fs__read_file', tool_input: { path: '.env', limit: 3 } }, 'claude');
  assert.deepEqual(c.paths, ['.env']);
});

test('claude: cat .env asks with [secret-env]', () => {
  const r = run(['--host', 'claude'], JSON.stringify(claudeBash('cat .env')));
  assert.equal(r.status, 0);
  const d = decision(r);
  assert.equal(d.hookEventName, 'PreToolUse');
  assert.equal(d.permissionDecision, 'ask');
  assert.match(d.permissionDecisionReason, /^like-senior \[secret-env\]: /);
});

test('codex: cat .env is denied with a run-it-yourself hint', () => {
  const r = run(['--host', 'codex'], JSON.stringify(codexBash('cat .env')));
  assert.equal(r.status, 0);
  const d = decision(r);
  assert.equal(d.permissionDecision, 'deny');
  assert.match(d.permissionDecisionReason, /\[secret-env\]/);
  assert.match(d.permissionDecisionReason, /Hãy tự chạy lệnh này nếu bạn muốn thực hiện\./);
});

test('codex: apply_patch on guard.json hits [self-protect]', () => {
  const r = run(['--host', 'codex'], JSON.stringify(codexBase('apply_patch', { command: PATCH })));
  assert.equal(r.status, 0);
  assert.match(decision(r).permissionDecisionReason, /\[self-protect\]/);
});

test('ls is allowed silently', () => {
  for (const [host, input] of [['claude', claudeBash('ls')], ['codex', codexBash('ls')]]) {
    const r = run(['--host', host], JSON.stringify(input));
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
  }
});

test('unknown tool is allowed silently', () => {
  const r = run(['--host', 'claude'], JSON.stringify({ ...claudeBash(''), tool_name: 'FooTool', tool_input: { x: 1 } }));
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
});

test('empty stdin fails closed', () => {
  const r = run(['--host', 'claude'], '');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /^like-senior guard failed:/);
});

test('non-JSON stdin fails closed', () => {
  const r = run(['--host', 'claude'], 'not json');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /^like-senior guard failed:/);
});

test('JSON that is not an object fails closed', () => {
  assert.equal(run(['--host', 'claude'], '[1]').status, 2);
});

test('broken project guard.json fails closed and names the file', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'ls-bad-'));
  mkdirSync(join(cwd, '.agents', 'like-senior'), { recursive: true });
  writeFileSync(join(cwd, '.agents', 'like-senior', 'guard.json'), '{ broken');
  const r = run(['--host', 'claude'], JSON.stringify(claudeBash('ls', cwd)));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /\.agents\/like-senior\/guard\.json/);
});

test('project patterns from guard.json are enforced', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'ls-ok-'));
  mkdirSync(join(cwd, '.agents', 'like-senior'), { recursive: true });
  writeFileSync(join(cwd, '.agents', 'like-senior', 'guard.json'), '{"productionCommands": ["vercel --prod"]}');
  const r = run(['--host', 'claude'], JSON.stringify(claudeBash('vercel --prod', cwd)));
  assert.match(decision(r).permissionDecisionReason, /\[project-prod-command\]/);
});

test('stdin with a UTF-8 BOM is accepted', () => {
  const r = run(['--host', 'claude'], '﻿' + JSON.stringify(claudeBash('cat .env')));
  assert.equal(r.status, 0);
  assert.match(decision(r).permissionDecisionReason, /\[secret-env\]/);
});

test('guard and session-start still run when reached through a symlink/junction', () => {
  const link = join(mkdtempSync(join(tmpdir(), 'ls-link-')), 'scripts');
  symlinkSync(dirname(SCRIPT), link, 'junction');
  const r = spawnSync(process.execPath, [join(link, 'guard.mjs'), '--host', 'claude'], { input: JSON.stringify(claudeBash('cat .env')), encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(decision(r).permissionDecisionReason, /\[secret-env\]/);
  const s = spawnSync(process.execPath, [join(link, 'session-start.mjs'), '--host', 'claude'], { encoding: 'utf8' });
  assert.match(s.stdout, /hooks=active host=claude/);
});

test('missing or bad --host fails closed', () => {
  for (const args of [[], ['--host'], ['--host', 'vscode']]) {
    const r = run(args, JSON.stringify(claudeBash('ls')));
    assert.equal(r.status, 2, String(args));
    assert.match(r.stderr, /^like-senior guard failed:/);
  }
});
