// Pure decision function for the like-senior guard. No I/O.
import { CORE_PATTERNS, normPath } from './patterns.mjs';

export const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'apply_patch']);

// Every path-like token in a shell line (also the right side of `--opt=value`).
function commandTokens(command) {
  return String(command).split(/[\s;|&<>()'"`=,]+/).filter(Boolean);
}

export function evaluate(call, extra = []) {
  const command = call.command ?? '';
  const paths = (call.paths ?? []).map(normPath);
  const tokens = command ? commandTokens(command) : [];
  const readValues = [...paths, ...tokens];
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
