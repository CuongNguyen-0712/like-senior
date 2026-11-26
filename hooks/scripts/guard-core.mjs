// Pure decision function for the like-senior guard. No I/O.
import { CORE_PATTERNS, normPath, segments } from './patterns.mjs';

export const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'apply_patch']);
const WRITE_CMDS = /^(tee|out-file|set-content|add-content)$/i;

// Every path-like token in a shell line (also the right side of `--opt=value`).
function commandTokens(command) {
  return String(command).split(/[\s;|&<>()'"`=,]+/).filter(Boolean);
}

// Files a shell line writes to: `> f`, `>> f`, `tee f`, PowerShell Out-File/Set-Content/Add-Content.
function writeTargets(command) {
  const out = [...String(command).matchAll(/>>?\s*("[^"]+"|'[^']+'|[^\s;|&]+)/g)].map((m) => m[1]);
  for (const tok of segments(command)) {
    if (WRITE_CMDS.test(tok[0])) out.push(...tok.slice(1).filter((a) => !a.startsWith('-')));
  }
  return out;
}

export function evaluate(call, extra = []) {
  const command = call.command ?? '';
  const paths = (call.paths ?? []).map(normPath);
  const isWrite = WRITE_TOOLS.has(call.tool);
  const readValues = [...paths, ...(command ? commandTokens(command) : [])];
  const writeValues = [...(isWrite ? paths : []), ...(command ? writeTargets(command).map(normPath) : [])];

  for (const p of [...CORE_PATTERNS, ...extra]) {
    const hit =
      p.kind === 'command'
        ? command !== '' && p.test(command)
        : (p.scope === 'write' ? writeValues : readValues).some((v) => p.test(v));
    if (hit) return { decision: 'ask', id: p.id, reason: p.reason };
  }
  return { decision: 'allow' };
}
