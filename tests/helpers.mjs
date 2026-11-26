import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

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
