// Pure decision function for the like-senior guard. No I/O.
import { CORE_PATTERNS, baseName, normPath, segments } from './patterns.mjs';

const COPY_CMDS = new Set(['cp', 'copy', 'copy-item', 'cpi']);
const CREATE_CMDS = new Set(['touch', 'new-item', 'ni']);

// Paths a shell line only creates or overwrites (cp destination, touch), so they are not read.
// Lets `cp .env.example .env` through; `cp .env x` still reads .env.
function writeOnlyDests(command) {
  const out = [];
  for (const tok of segments(command)) {
    const name = baseName(tok[0] ?? '').toLowerCase();
    const pos = tok.slice(1).filter((a) => !a.startsWith('-'));
    if (COPY_CMDS.has(name) && pos.length >= 2) out.push(pos.at(-1));
    if (CREATE_CMDS.has(name)) out.push(...pos);
  }
  return out;
}

function without(list, remove) {
  const rest = [...list];
  for (const r of remove) {
    const i = rest.indexOf(r);
    if (i !== -1) rest.splice(i, 1);
  }
  return rest;
}

export const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'apply_patch']);

// Every path-like token in a shell line (also the right side of `--opt=value`).
function commandTokens(command) {
  return String(command).split(/[\s;|&<>()'"`=,]+/).filter(Boolean);
}

export function evaluate(call, extra = []) {
  const command = call.command ?? '';
  const paths = (call.paths ?? []).map(normPath);
  const tokens = command ? commandTokens(command) : [];
  const readValues = [...paths, ...without(tokens, command ? writeOnlyDests(command) : [])];
  // A shell command can write any path it names (rm, mv, cp, sed -i, >), so every token counts as a write.
  const writeValues = [...(WRITE_TOOLS.has(call.tool) ? paths : []), ...tokens.map(normPath)];

  for (const p of [...CORE_PATTERNS, ...extra]) {
    const hit =
      p.kind === 'command'
        ? command !== '' && p.test(command)
        : (p.scope === 'write' ? writeValues : readValues).some((v) => p.test(v));
    if (hit) return { decision: 'ask', id: p.id, reason: p.reason };
  }
  return { decision: 'allow' };
}
