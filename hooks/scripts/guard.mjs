#!/usr/bin/env node
// PreToolUse hook: read the host's JSON from stdin, decide, print the host's decision format.
// Any internal error exits 2 (the host blocks the call) instead of letting it through silently.
import { readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { evaluate } from './guard-core.mjs';
import { loadProjectPatterns } from './project-config.mjs';

const HOSTS = ['claude', 'codex'];
// Codex parses "ask" but does not support it yet (docs/host-capabilities.md): use deny there.
const SUPPORTS_ASK = { claude: true, codex: false };
const SHELL_TOOLS = new Set(['Bash', 'PowerShell', 'shell', 'local_shell', 'exec_command']);
const PATCH_HEADER = /^\*\*\* (?:Add File|Delete File|Update File|Move to): (.+)$/gm;
const PATH_KEY = /^(file_?path|notebook_?path|path|paths|filename|files?|source|destination|target)$/i;

function pathLikeValues(input) {
  if (!input || typeof input !== 'object') return [];
  return Object.entries(input).flatMap(([k, v]) => {
    if (!PATH_KEY.test(k)) return [];
    if (typeof v === 'string') return [v];
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  });
}

export function normalize(hookInput, host) {
  if (!hookInput || typeof hookInput !== 'object' || Array.isArray(hookInput)) throw new Error('hook input is not a JSON object');
  if (typeof hookInput.tool_name !== 'string') throw new Error('hook input has no tool_name');
  const tool = hookInput.tool_name;
  const input = hookInput.tool_input ?? {};
  const cwd = typeof hookInput.cwd === 'string' && hookInput.cwd ? hookInput.cwd : process.cwd();

  if (tool === 'apply_patch') {
    const text = typeof input === 'string' ? input : String(input.command ?? input.patch ?? input.input ?? '');
    return { tool, paths: [...text.matchAll(PATCH_HEADER)].map((m) => m[1].trim()), cwd };
  }
  const call = { tool, paths: pathLikeValues(input), cwd };
  // Grep's `glob` picks which files' contents are printed; Glob's `pattern` only lists names.
  if (tool === 'Grep' && typeof input.glob === 'string') call.paths.push(input.glob);
  if (SHELL_TOOLS.has(tool)) {
    const cmd = Array.isArray(input.command) ? input.command.join(' ') : input.command;
    if (typeof cmd === 'string') call.command = cmd;
  }
  return call;
}

export function render(result, host) {
  if (result.decision === 'allow') return '';
  const ask = SUPPORTS_ASK[host];
  let reason = `like-senior [${result.id}]: ${result.reason}`;
  if (!ask) reason += '. Hãy tự chạy lệnh này nếu bạn muốn thực hiện.';
  return JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: ask ? 'ask' : 'deny',
      permissionDecisionReason: reason,
    },
  });
}

function main() {
  const i = process.argv.indexOf('--host');
  const host = i === -1 ? undefined : process.argv[i + 1];
  if (!HOSTS.includes(host)) throw new Error(`--host must be one of ${HOSTS.join(', ')}`);

  const raw = readFileSync(0, 'utf8').replace(/^﻿/, '');
  if (!raw.trim()) throw new Error('empty stdin');
  let hookInput;
  try {
    hookInput = JSON.parse(raw);
  } catch (e) {
    throw new Error(`stdin is not JSON (${e.message})`);
  }
  const call = normalize(hookInput, host);
  const out = render(evaluate(call, loadProjectPatterns(call.cwd)), host);
  if (out) process.stdout.write(out + '\n');
}

if (import.meta.url === pathToFileURL(realpathSync(process.argv[1] ?? '.')).href) {
  try {
    main();
    process.exit(0);
  } catch (e) {
    process.stderr.write(`like-senior guard failed: ${e.message}\n`);
    process.exit(2);
  }
}
