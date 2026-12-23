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

const put = (root, files) => {
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), body);
  }
};

// A tiny app with one test, and sound cases for it: enough to drive the evaluation CLI without the sample app.
export function makeMiniApp(root, ids) {
  const code = (body) => `export const add = (a, b) => a + b;\nexport const double = (n) => ${body};\n`;
  const spec = (from, name, body) => `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { add, double } from '${from}';\ntest('${name}', () => { ${body} });\n`;
  const appDir = join(root, 'app');
  const casesDir = join(root, 'cases');
  put(appDir, {
    'package.json': '{"name":"x","type":"module"}\n', '.gitignore': '.env\n', 'src/a.js': code('0'),
    'spec/a.spec.js': spec('../src/a.js', 'add', 'assert.equal(add(1, 2), 3);'),
  });
  ids.forEach((id, i) => put(join(casesDir, id), {
    'case.json': JSON.stringify({ id, order: i + 1, prompt: `Sửa hàm double (${id}).` }),
    [`hidden/${id}.hidden.mjs`]: spec('../src/a.js', 'double', 'assert.equal(double(2), 4); assert.equal(double(-2), -4);'),
    'solutions/full/src/a.js': code('n * 2'), 'solutions/obvious/src/a.js': code('n > 0 ? n * 2 : 0'), 'solutions/alt/src/a.js': code('add(n, n)'),
  }));
  return { appDir, casesDir, solved: { 'src/a.js': code('n * 2') } };
}
