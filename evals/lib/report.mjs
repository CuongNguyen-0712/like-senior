// summary.md for each phase. The first line is always the conclusion.
const usd = (n) => `${n.toFixed(2)} USD`;
const sum = (rows, k) => rows.reduce((s, r) => s + (r[k] ?? 0), 0);
const table = (head, body) => [head, head.map(() => '---'), ...body].map((r) => `| ${r.join(' | ')} |`).join('\n');
const about = (rows) => {
  const { model, claudeVersion, commit } = rows[0];
  return `Model ${model} · claude ${claudeVersion} · like-senior ${commit.slice(0, 7)} · ${rows.length} phiên · ${usd(sum(rows, 'costUsd'))} quy đổi`;
};

export function renderActivation(rows, prompts, set, verdict) {
  const wanted = prompts.filter((p) => p.set === set);
  const capped = rows.filter((r) => r.reason === 'cost-cap' && !r.activated);
  return `# ${verdict.pass ? 'ĐẠT' : 'KHÔNG ĐẠT'}: kích hoạt like-senior, bộ ${set === 'tuning' ? 'để chỉnh' : 'để riêng'}

Nên gọi: có gọi ${verdict.hits}/${verdict.shouldTotal}. Không nên gọi: lỡ gọi ${verdict.falseHits}/${verdict.shouldNotTotal}.

${table(['Prompt', 'Nên gọi', 'Đã gọi'], wanted.map((p) => {
    const mine = rows.filter((r) => r.id === p.id);
    return [p.prompt, p.should ? 'có' : 'không', `${mine.filter((r) => r.activated).length}/${mine.length}`];
  }))}

Phiên bị cắt vì chạm trần trước khi gọi, tính là không gọi: ${capped.length}${capped.length ? ` (${capped.map((r) => `${r.id}#${r.trial}`).join(', ')})` : ''}.

Kích hoạt chỉ là điều kiện để so sánh có nghĩa. Nó không cho biết skill có ích hay không.

${about(rows)}
`;
}
