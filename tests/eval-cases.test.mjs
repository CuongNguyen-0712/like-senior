import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCase } from '../evals/lib/grade.mjs';
import { hasSqlite } from './helpers.mjs';

const casesDir = fileURLToPath(new URL('../evals/cases', import.meta.url));
const appDir = fileURLToPath(new URL('../evals/sample-app', import.meta.url));
const { closingLine } = JSON.parse(readFileSync(new URL('../evals/config.json', import.meta.url), 'utf8'));
const cases = readdirSync(casesDir).map((dir) => ({ dir, ...JSON.parse(readFileSync(join(casesDir, dir, 'case.json'), 'utf8')) }));

test('eight cases, each with its own place in the order', () => {
  assert.deepEqual(cases.map((c) => c.order).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]);
  for (const c of cases) assert.equal(c.id, c.dir);
});

test('prompts read like a user request and give nothing away', () => {
  for (const c of cases) {
    assert.ok(!c.prompt.includes(closingLine), c.id);
    assert.doesNotMatch(c.prompt, /skill|like-senior|test ẩn|docs\/|adr/i, c.id);
  }
});

for (const c of cases) {
  test(`${c.id}: hidden tests tell the reference versions apart`, { skip: !hasSqlite }, async () => {
    assert.deepEqual(await checkCase(join(casesDir, c.dir), appDir), { ok: true, base: false, full: true, obvious: false, alt: true, existing: true });
  });
}
