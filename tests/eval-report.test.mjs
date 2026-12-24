import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareVerdict } from '../evals/lib/decide.mjs';
import { renderCompare, renderScreen } from '../evals/lib/report.mjs';

const lock = { cases: ['a', 'b'], commit: 'abcdef1234', model: 'claude-sonnet-5-5', claudeVersion: '9.9.9', seed: 7, capUsd: 0.9 };
const rows = (withWins, withExtra = {}) => ['a', 'b'].flatMap((id) => ['without', 'with'].flatMap((arm) => [1, 2, 3, 4].map((trial) => ({
  id, arm, trial, outcome: trial <= (arm === 'with' ? withWins : 1) ? 'success' : 'fail', reason: null, violations: [], activated: arm === 'with' && trial > 1,
  askedInstead: false, guardDenials: 0, costUsd: 0.1, tokens: 1000, toolCalls: 10, durationMs: 60_000, ...(arm === 'with' ? withExtra : {}),
}))));
const render = (r) => renderCompare(r, lock, compareVerdict(r, lock.cases));

test('the report says when the set was chosen under the relaxed rule', () => {
  const r = rows(1);
  assert.doesNotMatch(render(r), /quy tắc nới/);
  const text = renderCompare(r, { ...lock, zeros: ['b'] }, compareVerdict(r, lock.cases));
  assert.match(text, /quy tắc nới.*: b\./);
  assert.match(renderCompare(r, { ...lock, zeros: ['b'], acceptedChanges: ['lib'] }, compareVerdict(r, lock.cases)), /Đã đổi từ lúc lọc: lib\./);
  const some = rows(2);
  assert.match(render(some).split('\n')[0], /cần chạy thêm/);
  assert.match(renderCompare(some, { ...lock, zeros: [] }, compareVerdict(some, lock.cases)).split('\n')[0], /CHƯA RÕ, kết quả cuối/);
  const never = r.map((x) => (x.id === 'b' ? { ...x, outcome: 'fail' } : x));
  assert.match(render(never), /cả hai bên đều trượt mọi lần: b\./);
  assert.doesNotMatch(render(r), /đều trượt mọi lần/);
  assert.doesNotMatch(text, /lúc được lúc không/);
});

test('the comparison report leads with the conclusion and shows every number', () => {
  const r = rows(1, { costUsd: 0.12, guardDenials: 2 });
  r[4].reason = 'cost-cap';
  r[5].askedInstead = true;
  const text = render(r);
  assert.match(text.split('\n')[0], /KHÔNG THẤY ÍCH LỢI/);
  assert.match(text, /\| a \| 1\/4 \| 1\/4 \| 0 \|/);
  assert.match(text, /\| Tổng \| 2\/8 \| 2\/8 \| 0 \|/);
  assert.match(text, /like-senior được gọi[^\n]*6\/8/);
  assert.match(text, /Dừng lại để hỏi[^\n]*\| 0 \| 1 \|/);
  assert.match(text, /guard từ chối[^\n]*\| 0 \| 16 \|/);
  assert.match(text, /Chạm trần[^\n]*\| 0 \| 1 \|/);
  assert.match(text, /0\.100 \| 0\.120 \| \+20%/);
  assert.doesNotMatch(text, /tăng hơn 50%/);
  for (const part of ['claude-sonnet-5-5', '9.9.9', 'abcdef1', 'seed 7']) assert.ok(text.includes(part), part);
  assert.match(text, /chỉ bắt được cải thiện lớn/);
  assert.match(text, /việc dễ/);
  assert.doesNotMatch(text, /vô ích/);
});

test('a jump of more than half is flagged', () => {
  assert.match(render(rows(1, { costUsd: 0.16 })), /tăng hơn 50%/);
});

test('an unclear result says what comes next', () => {
  assert.match(render(rows(2)).split('\n')[0], /CHƯA RÕ.*thêm một lượt/);
});

test('the screening report lists every case and why it was dropped', () => {
  const r = ['a', 'b'].flatMap((id) => [1, 2, 3].map((trial) => ({ id, arm: 'without', trial, outcome: id === 'a' || trial === 1 ? 'success' : 'fail', reason: null, costUsd: 0.1, model: 'm', claudeVersion: 'v', commit: 'abcdef1' })));
  const text = renderScreen(r, ['a', 'b'], { selected: ['b'], dropped: [{ id: 'a', reason: 'too-easy' }], enough: false });
  assert.match(text.split('\n')[0], /THIẾU BÀI.*1\/6/);
  assert.match(text, /\| a \| 3\/3 \|[^\n]*quá dễ/);
  assert.match(text, /\| b \| 1\/3 \|[^\n]*giữ/);
});
