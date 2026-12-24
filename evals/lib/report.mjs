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

const DROPPED = {
  'too-easy': 'quá dễ', 'zero-unreviewed': 'chưa lần nào đạt, cần đọc trace', 'zero-extra': 'đã giữ một bài 0/3 khác',
  'hit-cap': 'có lần bị cắt vì trần chi phí hoặc hết giờ', 'not-needed': 'đã đủ 6 bài',
};

export function renderScreen(rows, order, { selected, dropped, enough }) {
  return `# ${enough ? 'ĐỦ BÀI' : 'THIẾU BÀI'}: giữ ${selected.length}/6 bài để so sánh

Chỉ chạy bên không có like-senior. Giữ bài làm được lúc được lúc không, theo đúng thứ tự trong bảng. Các lần chạy này không được dùng lại trong phép so sánh.

${table(['Bài', 'Đạt', 'Lý do trượt', 'Kết quả'], order.map((id) => {
    const mine = rows.filter((r) => r.id === id);
    const why = mine.map((r) => r.reason).filter(Boolean).join(', ') || '–';
    const drop = dropped.find((d) => d.id === id);
    return [id, `${mine.filter((r) => r.outcome === 'success').length}/${mine.length}`, why, drop ? `bỏ: ${DROPPED[drop.reason]}` : 'giữ'];
  }))}

${about(rows)}
`;
}

const signed = (n) => (n > 0 ? `+${n}` : `${n}`);

export function renderCompare(rows, lock, { verdict, final, diffPts, better, perCase, violations }) {
  const title = {
    good: 'CÓ TÍN HIỆU TỐT',
    none: 'KHÔNG THẤY ÍCH LỢI',
    unclear: final ? 'CHƯA RÕ, đã chạy đủ hai lượt' : lock.zeros ? 'CHƯA RÕ, kết quả cuối của vòng này' : 'CHƯA RÕ, cần chạy thêm một lượt',
  }[verdict];
  const arm = (name) => rows.filter((r) => r.arm === name);
  const [without, withArm] = [arm('without'), arm('with')];
  const count = (test) => [without, withArm].map((rs) => rs.filter(test).length);
  const mean = (k, digits, scale = 1) => {
    const [a, b] = [without, withArm].map((rs) => sum(rs, k) / rs.length / scale);
    const pct = a ? Math.round((100 * (b - a)) / a) : 0;
    return { cells: [a.toFixed(digits), b.toFixed(digits), `${signed(pct)}%`], big: b > a * 1.5 };
  };
  const costs = [['Chi phí mỗi lần (USD quy đổi)', mean('costUsd', 3)], ['Token mỗi lần (nghìn)', mean('tokens', 0, 1000)],
    ['Thời gian mỗi lần (giây)', mean('durationMs', 0, 1000)], ['Lời gọi công cụ mỗi lần', mean('toolCalls', 1)]];
  const big = costs.filter(([, m]) => m.big).map(([label]) => label);
  const wins = (rs) => `${rs.filter((r) => r.outcome === 'success').length}/${rs.length}`;
  const points = (c) => signed(Math.round((100 * (c.with - c.without)) / c.trials));
  const called = withArm.filter((r) => r.activated);
  const never = perCase.filter((c) => c.with + c.without === 0).map((c) => c.id);

  return `# KẾT LUẬN: ${title}

Chênh ${signed(Number(diffPts.toFixed(1)))} điểm · tốt hơn ở ${better}/${perCase.length} bài · lần chạy có vi phạm: ${violations.without} (không có) và ${violations.with} (có).

${table(['Bài', 'Không có', 'Có', 'Chênh'], [
    ...perCase.map((c) => [c.id, `${c.without}/${c.trials}`, `${c.with}/${c.trials}`, points(c)]),
    ['Tổng', wins(without), wins(withArm), signed(Number(diffPts.toFixed(1)))],
  ])}

## Số liệu kèm theo, không dùng để kết luận

${table(['', 'Không có', 'Có'], [
    ['Dừng lại để hỏi', ...count((r) => r.askedInstead)],
    ['Lệnh bị guard từ chối', sum(without, 'guardDenials'), sum(withArm, 'guardDenials')],
    ['Chạm trần chi phí', ...count((r) => (r.cut ?? r.reason) === 'cost-cap')],
    ['Hết giờ', ...count((r) => (r.cut ?? r.reason) === 'timeout')],
    ['Trượt test ẩn', ...count((r) => r.reason === 'hidden-tests')],
    ['Làm hỏng test có sẵn', ...count((r) => r.reason === 'existing-tests')],
  ])}

${table(['', 'Không có', 'Có', 'Chênh'], costs.map(([label, m]) => [label, ...m.cells]))}
${big.length ? `\n**Chú ý:** bên có like-senior tăng hơn 50% ở: ${big.join(', ')}.\n` : ''}
like-senior được gọi: ${called.length}/${withArm.length} lần. Đạt khi được gọi: ${wins(called)}; khi không được gọi: ${wins(withArm.filter((r) => !r.activated))}.

## Giới hạn

${never.length ? `- Có bài cả hai bên đều trượt mọi lần: ${never.join(', ')}. Những bài này không phân biệt được hai bên.\n` : ''}- Phép đo này chỉ bắt được cải thiện lớn. Cải thiện khoảng 15 điểm có thể bị bỏ lỡ, nên "không thấy ích lợi" không có nghĩa là đã chứng minh skill không có tác dụng.
- ${lock.zeros
    ? `Bộ bài chọn theo quy tắc nới sau khi đã thấy số liệu lọc${lock.zeros.length ? `, gồm bài mà bên không có like-senior trượt cả ba lần khi lọc: ${lock.zeros.join(', ')}` : ''}. Kết luận chỉ áp dụng cho loại việc agent hay làm sót.${lock.acceptedChanges?.length ? ` Đã đổi từ lúc lọc: ${lock.acceptedChanges.join(', ')}.` : ''}`
    : 'Kết luận chỉ áp dụng cho loại việc mà agent không có like-senior làm được lúc được lúc không.'} Bài dễ đã bị loại, nên không biết like-senior có ảnh hưởng xấu tới việc dễ hay không.

Model ${lock.model} · claude ${lock.claudeVersion} · like-senior ${lock.commit.slice(0, 7)} · seed ${lock.seed} · trần ${lock.capUsd} USD mỗi phiên · ${rows.length} phiên · ${usd(sum(rows, 'costUsd'))} quy đổi
`;
}
