#!/usr/bin/env node
// Find broken internal links and unreferenced docs inside a skill folder. No dependencies.
import { existsSync, readdirSync, readFileSync, statSync, realpathSync } from 'node:fs';
import { dirname, join, normalize, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const DOC_DIRS = ['references', 'templates']; // orphan check scope
const BACKTICK_ROOTS = /`((?:references|templates|scripts|agents)\/[^`\s]+)`/g;
const MD_LINK = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

const toPosix = (p) => p.split(sep).join('/');

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export function checkReferences(skillDir) {
  const mdFiles = walk(skillDir).filter((f) => f.endsWith('.md'));
  const broken = [];
  const seen = new Set();

  for (const abs of mdFiles) {
    const file = toPosix(relative(skillDir, abs));
    // Links inside fenced code blocks are examples, not references.
    const text = readFileSync(abs, 'utf8').replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, '');
    const targets = [];
    for (const [, t] of text.matchAll(MD_LINK)) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(t) || t.startsWith('#')) continue; // URLs, mailto, anchors
      targets.push({ raw: t, abs: join(dirname(abs), t.split('#')[0]) });
    }
    for (const [, t] of text.matchAll(BACKTICK_ROOTS)) {
      targets.push({ raw: t, abs: join(skillDir, t.split('#')[0]) });
    }
    for (const { raw, abs: target } of targets) {
      if (existsSync(target)) seen.add(normalize(target));
      else broken.push({ file, target: raw });
    }
  }

  const orphans = DOC_DIRS.flatMap((d) => walk(join(skillDir, d)))
    .filter((f) => !seen.has(normalize(f)))
    .map((f) => toPosix(relative(skillDir, f)))
    .sort();

  return { ok: broken.length === 0 && orphans.length === 0, broken, orphans };
}

if (import.meta.url === pathToFileURL(realpathSync(process.argv[1] ?? '.')).href) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: check-references.mjs <skillDir>'); process.exit(1); }
  const r = checkReferences(dir);
  r.broken.forEach((b) => console.error(`broken: ${b.file} -> ${b.target}`));
  r.orphans.forEach((o) => console.error(`orphan: ${o}`));
  if (r.ok) console.log(`ok: ${dir}`);
  process.exit(r.ok ? 0 : 1);
}
