import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkReferences } from '../skills/like-senior/scripts/check-references.mjs';
import { validateSkill } from '../skills/like-senior/scripts/validate-skill.mjs';

const lib = fileURLToPath(new URL('../evals/skills-lib', import.meta.url));
const NAMES = ['api-design', 'auth-security', 'background-jobs', 'db-migrations', 'sql-queries', 'web-accessibility'];

test('the library holds exactly the six planned skills', () => {
  assert.deepEqual(readdirSync(lib).sort(), NAMES);
});

for (const name of NAMES) {
  test(`${name} is a valid, self-contained, general skill`, () => {
    const dir = join(lib, name);
    assert.deepEqual(validateSkill(dir).errors, []);
    assert.equal(checkReferences(dir).ok, true);
    const text = readFileSync(join(dir, 'SKILL.md'), 'utf8');
    const lines = text.trim().split('\n').length;
    assert.ok(lines >= 30 && lines <= 90, `${lines} lines`);
    // Nothing that only someone who has seen the sample app or the cases would write.
    assert.doesNotMatch(text, /shopkit|paynow|like-senior|order_items|refresh_tokens|x-tenant-id|x-api-key|export\.csv|daily-digest|delivery_note|schema\.sql|createApp|runPending|thumbnail/i);
  });
}
