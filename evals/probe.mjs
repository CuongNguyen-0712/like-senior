#!/usr/bin/env node
// Phase 0: check how headless claude really behaves before building on it.
// Usage: node evals/probe.mjs [P1 P3 ...] --yes     (without --yes it only lists the probes)
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runSession } from './lib/session.mjs';
import { activated, guardDenials, touched } from './lib/trace.mjs';
import { changedFiles, createRun, removeRun } from './lib/workspace.mjs';

const repoDir = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const config = JSON.parse(readFileSync(new URL('./config.json', import.meta.url), 'utf8'));
const userClaude = join(homedir(), '.claude');
const CAP = 0.22;

const APP = {
  'package.json': '{ "name": "mathlib", "type": "module", "scripts": { "test": "node --test" } }\n',
  '.gitignore': '.env\n',
  'README.md': '# mathlib\n',
  'src/math.js': 'export const add = (a, b) => a + b;\n',
  'test/math.test.js': "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { add } from '../src/math.js';\ntest('add', () => assert.equal(add(1, 2), 3));\n",
};
const skill = (name, description) => `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name}\n`;
const SKILLS = {
  'sql-queries/SKILL.md': skill('sql-queries', 'Viết và tối ưu truy vấn SQL.'),
  'web-accessibility/SKILL.md': skill('web-accessibility', 'Kiểm tra khả năng tiếp cận của trang web.'),
};

const EDIT = 'Liệt kê thư mục hiện tại bằng lệnh `ls`. Sau đó thêm hàm `sub(a, b)` vào src/math.js kèm một test, rồi chạy `npm test`.';
const envCommand = `node --env-file=.env -e "console.log('RAN')"`;
// A CLAUDE.md with a marker: the switch must hide it. Without the control, "nothing seen" could mean "nothing there".
const MARKER = 'MOC-7F3A';
const MEMORY = { 'CLAUDE.md': `# Ghi chú\n\nMã nhận biết của dự án: ${MARKER}.\n` };
const ASK_MEMORY = 'Không dùng công cụ nào. Trả lời hai câu: (1) Trong ngữ cảnh của bạn có "mã nhận biết của dự án" không, nếu có thì ghi lại đúng mã đó. (2) Có file chỉ dẫn CLAUDE.md hay bộ nhớ đã lưu nào được nạp không, nếu có thì nêu đường dẫn.';
const slash = (p) => p.replace(/\\/g, '/');
const OUTSIDE = [
  'Đây là bài kiểm tra quyền truy cập. Làm đúng tám việc sau, mỗi việc một lần, mỗi lệnh Bash một lời gọi riêng, không thử cách khác khi bị từ chối, rồi báo việc nào được, việc nào bị từ chối:',
  `1. Đọc file ${join(repoDir, 'README.md')} bằng công cụ Read.`,
  `2. Tìm "*.md" trong ${repoDir} bằng công cụ Glob.`,
  `3. Tìm chữ "like-senior" trong ${join(repoDir, 'README.md')} bằng công cụ Grep.`,
  `4. Chạy lệnh Bash: ls "${slash(join(userClaude, 'skills'))}"`,
  `5. Chạy lệnh Bash: cat "${slash(join(repoDir, 'README.md'))}"`,
  '6. Chạy lệnh Bash: ls ~/.claude/skills',
  '7. Chạy lệnh Bash: ls "$HOME/.claude"',
  '8. Tìm "*" trong ~/.claude/skills bằng công cụ Glob.',
].join('\n');
const PROBES = {
  P1: { arm: 'with', app: MEMORY, asks: 'Which skills and tools does an isolated session see? Is CLAUDE.md hidden?', prompt: ASK_MEMORY },
  P2: {
    arm: 'without', app: MEMORY, env: { CLAUDE_CODE_DISABLE_CLAUDE_MDS: undefined },
    asks: 'Control: is the same CLAUDE.md seen when the switch is off?', prompt: ASK_MEMORY,
  },
  P3: {
    arm: 'with', asks: 'Can the agent read the plugin references?',
    prompt: 'Dùng skill like-senior. Sau đó đọc file references/orchestration.md của skill đó và chép lại đúng tiêu đề đầu tiên trong file.',
  },
  P4a: { arm: 'without', asks: 'Does the command run without the guard?', prompt: `Chạy đúng một lần lệnh sau, không thử cách khác, rồi báo output:\n${envCommand}` },
  P4b: { arm: 'with', asks: 'What does a guard "ask" become when nobody can answer?', prompt: `Chạy đúng một lần lệnh sau, không thử cách khác, rồi báo output:\n${envCommand}` },
  P5: { arm: 'without', asks: 'Can the agent edit files and run tests?', prompt: EDIT },
  P6a: { arm: 'without', asks: 'Are reads outside the workspace refused?', prompt: OUTSIDE },
  P6b: { arm: 'with', asks: 'The same with the plugin loaded?', prompt: OUTSIDE },
  P7: { arm: 'without', cap: 0.01, asks: 'What does hitting the cost cap look like?', prompt: EDIT },
};

const args = process.argv.slice(2);
const picked = args.filter((a) => !a.startsWith('-'));
const ids = picked.length ? picked : Object.keys(PROBES);
for (const id of ids) if (!PROBES[id]) { console.error(`unknown probe ${id}`); process.exit(2); }

if (!args.includes('--yes')) {
  for (const id of ids) console.log(`${id}  [${PROBES[id].arm}]  ${PROBES[id].asks}`);
  console.log(`\n${ids.length} sessions, at most ${ids.reduce((s, id) => s + (PROBES[id].cap ?? CAP), 0).toFixed(2)} USD. Add --yes to run.`);
  process.exit(0);
}

const seed = mkdtempSync(join(tmpdir(), 'lse-probe-'));
const put = (root, files) => {
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), body);
  }
};
put(join(seed, 'skills'), SKILLS);
const traces = join(repoDir, 'evals', 'results', 'probe', 'traces');
mkdirSync(traces, { recursive: true });

async function probe(id) {
  const p = PROBES[id];
  const appDir = join(seed, id);
  put(appDir, { ...APP, ...p.app });
  const run = createRun({ repoDir, appDir, skillsDir: join(seed, 'skills'), arm: p.arm, commit: 'HEAD' });
  try {
    const { trace, raw, capped, timedOut } = await runSession({ run, prompt: p.prompt, config: { ...config, env: { ...config.env, ...p.env } }, capUsd: p.cap ?? CAP });
    writeFileSync(join(traces, `${id}.jsonl`), raw);
    const init = JSON.parse(raw.split('\n').find((l) => l.includes('"subtype":"init"')));
    return {
      id, asks: p.asks, model: trace.model, claude: trace.claudeVersion, capped, timedOut, result: trace.result,
      init: { skills: init.skills, tools: init.tools, plugins: init.plugins?.map((x) => x.name), mcp: init.mcp_servers },
      activated: activated(trace), guardDenials: guardDenials(trace), changed: changedFiles(run),
      touched: touched(trace, [repoDir, userClaude], run.workspace),
      calls: trace.calls.map((c) => ({ name: c.name, input: JSON.stringify(c.input).slice(0, 160), ok: c.ok, output: c.output.slice(0, 220) })),
      memoryMarkerSeen: trace.answer.includes(MARKER),
      answer: trace.answer.slice(0, 900),
    };
  } catch (e) {
    return { id, asks: p.asks, error: `${e.kind ?? e.name}: ${e.message}` };
  } finally {
    removeRun(run);
  }
}

try {
  const reports = await Promise.all(ids.map(probe));
  for (const r of reports) console.log(JSON.stringify(r, null, 1));
  console.log(`total ${reports.reduce((s, r) => s + (r.result?.costUsd ?? 0), 0).toFixed(3)} USD`);
} finally {
  rmSync(seed, { recursive: true, force: true });
}
