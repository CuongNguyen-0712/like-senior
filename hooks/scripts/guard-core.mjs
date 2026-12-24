// Pure decision function for the like-senior guard. No I/O.
import { CORE_PATTERNS, baseName, normPath, splitLine } from './patterns.mjs';

const COPY_CMDS = new Set(['cp', 'copy', 'copy-item', 'cpi']);
const CREATE_CMDS = new Set(['touch', 'new-item', 'ni']);

// Paths a shell line only creates or overwrites (cp destination, touch), so they are not read.
// Lets `cp .env.example .env` through; `cp .env x` still reads .env.
function writeOnlyDests(command) {
  if (/(?<![<>])&/.test(command.replaceAll('&&', ';'))) return []; // a lone & may start a command that reads
  const out = [];
  for (const tok of splitLine(command)) {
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

// None of these can write a file through its own arguments (so no find, sed, sort, git).
const READERS = new Set(['cat', 'head', 'tail', 'ls', 'wc', 'grep', 'stat', 'test', 'pwd', 'echo', 'true']);
// `2>/dev/null`, `>/dev/null`, `2>&1`, `>&2`: redirects that write no file. Not `&>`: dash reads its `&` as a separator.
// Only space, tab and newline are blanks to a shell; \s would let a CR or NBSP become part of a file name.
const HARMLESS_REDIRECT = /(?:\b[12])?>[ \t]*\/dev\/null(?=$|[ \t\n;|&])|\b2>&1(?=$|[ \t\n;|&])|(?<=[ \t])>&2(?=$|[ \t\n;|&])/g;

// True only when the whole line surely writes nothing: plain readers joined by ; | && || or newlines.
// Anything harder to judge (other redirects, $, subshells, escapes, a background &) is not a read.
function onlyReads(command) {
  const rest = String(command).replace(HARMLESS_REDIRECT, ' ');
  if (/[<>$`(){}\\]/.test(rest)) return false;
  const parts = rest.split(/&&|\|\||[;|\r\n]/).filter((s) => s !== '' && !/^[ \t]+$/.test(s));
  return parts.every((s) => !s.includes('&') && READERS.has(s.replace(/^[ \t]+/, '').split(/[ \t]/)[0]));
}

export function evaluate(call, extra = []) {
  const command = call.command ?? '';
  const paths = (call.paths ?? []).map(normPath);
  const tokens = command ? commandTokens(command) : [];
  const readValues = [...paths, ...without(tokens, command ? writeOnlyDests(command) : [])];
  // A shell command can write any path it names (rm, mv, cp, sed -i, >), so every token counts as a write
  // unless the line only reads.
  const writeValues = [...(WRITE_TOOLS.has(call.tool) ? paths : []), ...(onlyReads(command) ? [] : tokens.map(normPath))];

  for (const p of [...CORE_PATTERNS, ...extra]) {
    const hit =
      p.kind === 'command'
        ? command !== '' && p.test(command)
        : (p.scope === 'write' ? writeValues : readValues).some((v) => p.test(v)) ||
          (command !== '' && p.testCommand?.(command) === true);
    if (hit) return { decision: 'ask', id: p.id, reason: p.reason };
  }
  return { decision: 'allow' };
}
