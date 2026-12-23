import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

// Ask the runtime, do not compare version strings: '22.24' < '22.5' as text.
export const hasSqlite = isBuiltin('node:sqlite');

// Build a throwaway skill dir: files = { 'SKILL.md': '...', 'references/a.md': '...' }
export function makeSkill(name, files) {
  const root = join(mkdtempSync(join(tmpdir(), 'ls-')), name);
  for (const [rel, body] of Object.entries(files)) {
    const p = join(root, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, body);
  }
  return root;
}

export const skillMd = (name, description, body = '# body\n') =>
  `---\nname: ${name}\ndescription: ${description}\n---\n\n${body}`;
