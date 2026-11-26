#!/usr/bin/env node
// Validate a skill folder against the Agent Skills format. No dependencies.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Minimal frontmatter reader: flat `key: value` lines between two `---` lines,
// plus YAML block scalars (`key: >` / `key: |`) whose indented lines follow.
export function parseFrontmatter(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  if (lines[0].trim() !== '---') return null;
  const end = lines.indexOf('---', 1);
  if (end === -1) return null;
  const data = {};
  const fm = lines.slice(1, end);
  for (let i = 0; i < fm.length; i++) {
    const m = fm[i].match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!m) continue;
    const value = m[2].trim();
    if (/^[>|][+-]?$/.test(value)) {
      const block = [];
      while (i + 1 < fm.length && (/^\s/.test(fm[i + 1]) || fm[i + 1] === '')) block.push(fm[++i].trim());
      data[m[1]] = block.join(value[0] === '>' ? ' ' : '\n').trim();
    } else {
      data[m[1]] = value.replace(/^(['"])(.*)\1$/, '$2');
    }
  }
  return { data, body: lines.slice(end + 1) };
}

export function validateSkill(skillDir) {
  const errors = [];
  const file = join(skillDir, 'SKILL.md');
  if (!existsSync(file)) return { ok: false, errors: ['SKILL.md not found'] };
  const fm = parseFrontmatter(readFileSync(file, 'utf8'));
  if (!fm) return { ok: false, errors: ['SKILL.md has no frontmatter (--- ... ---)'] };

  const { name = '', description = '' } = fm.data;
  const folder = basename(resolve(skillDir));
  if (!name) errors.push('name is missing');
  else {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) errors.push(`name "${name}" must be lowercase letters, digits and hyphens`);
    if (name.length > 64) errors.push(`name is ${name.length} chars, max 64`);
    if (name !== folder) errors.push(`name "${name}" does not match folder "${folder}"`);
  }
  if (!description) errors.push('description is empty');
  else if (description.length > 1024) errors.push(`description is ${description.length} chars, max 1024`);

  // Trailing newline leaves one empty element; do not count it.
  const bodyLines = fm.body.at(-1) === '' ? fm.body.length - 1 : fm.body.length;
  if (bodyLines > 500) errors.push(`body is ${bodyLines} lines, max 500`);

  return { ok: errors.length === 0, errors };
}

if (import.meta.url === pathToFileURL(realpathSync(process.argv[1] ?? '.')).href) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: validate-skill.mjs <skillDir>'); process.exit(1); }
  const r = validateSkill(dir);
  if (r.ok) console.log(`ok: ${dir}`);
  else r.errors.forEach((e) => console.error(`error: ${e}`));
  process.exit(r.ok ? 0 : 1);
}
