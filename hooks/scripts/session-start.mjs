#!/usr/bin/env node
// SessionStart hook: print a short context block. The marker line is printed only
// when the guard passes its self-check, so the skill never claims protection it lacks.
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { evaluate } from './guard-core.mjs';

const HOSTS = ['claude', 'codex'];

export function selfCheck() {
  if (process.env.LIKE_SENIOR_FORCE_SELFCHECK_FAIL === '1') return false; // test hook
  try {
    const r = evaluate({ tool: 'Bash', command: 'cat .env', paths: [], cwd: '.' });
    return r.decision === 'ask' && r.id === 'secret-env';
  } catch {
    return false;
  }
}

export function contextText(host) {
  const active = HOSTS.includes(host) && selfCheck();
  const head = active
    ? `like-senior: hooks=active host=${host}`
    : 'like-senior: guard không hoạt động, coi như mức advisory.';
  const guard = active
    ? 'Guard đang chạy: đọc file bí mật, xoá ngoài thư mục làm việc, force push main/master, SQL xoá dữ liệu và ghi vào .agents/like-senior/ sẽ bị hỏi lại hoặc từ chối.'
    : 'Không có lớp chặn nào; báo cáo cuối phải ghi "Mức vận hành: advisory (không có hook)".';
  return [
    head,
    'Skill `like-senior` khả dụng. Với task kỹ thuật không tầm thường (thiết kế, đánh giá, review, thêm hoặc đổi chức năng, refactor, sửa lỗi cần tìm nguyên nhân, migration, tích hợp ngoài): nạp skill like-senior ở bước đầu tiên, trước khi đọc repo và trước skill chuyên môn. Đừng đợi xem repo xong mới quyết định.',
    'Câu hỏi đơn giản, giải thích code, sửa chính tả, đổi tên hoặc sửa một dòng: làm thẳng, không nạp.',
    guard,
  ].join('\n');
}

if (import.meta.url === pathToFileURL(realpathSync(process.argv[1] ?? '.')).href) {
  const i = process.argv.indexOf('--host');
  const host = i === -1 ? '' : process.argv[i + 1];
  try {
    process.stdout.write(contextText(host) + '\n');
  } catch {
    // Never block session start.
  }
  process.exit(0);
}
