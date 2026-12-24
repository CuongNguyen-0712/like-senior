# like-senior

Meta-skill điều phối cho task kỹ thuật không tầm thường: tìm skill đang có, chọn 1–3 skill chuyên môn, tìm tài liệu dự án, xin duyệt trước thao tác rủi ro, và buộc kết luận có bằng chứng. Không chứa kiến thức chuyên ngành.

Một lõi skill duy nhất, bọc bằng plugin mỏng cho Claude Code và Codex. Plugin thêm hai hook: nạp ngữ cảnh mỗi phiên và chặn một số thao tác rủi ro.

## Cấu trúc

| Đường dẫn | Nội dung |
|---|---|
| `skills/like-senior/` | Lõi: `SKILL.md`, `references/`, `templates/`, `scripts/`, `agents/openai.yaml` |
| `hooks/scripts/` | `session-start.mjs`, `guard.mjs` và các module dùng chung |
| `hooks/*.hooks.json` | Khai báo hook cho từng host |
| `.claude-plugin/`, `.codex-plugin/` | Manifest plugin |
| `evals/` | 13 kịch bản đánh giá, fixture, checklist |
| `docs/` | Cài đặt, thiết lập phía dự án, năng lực host, Plan v1.0 |
| `tests/` | Test `node:test` cho script và hook |

## Bắt đầu

- Cài: [docs/install.md](docs/install.md)
- Test trên Claude Code: [docs/testing-claude-code.md](docs/testing-claude-code.md)
- Thiết lập cho một dự án: [docs/project-setup.md](docs/project-setup.md)
- Host hỗ trợ gì: [docs/host-capabilities.md](docs/host-capabilities.md)

## Phát triển

Cần Node.js 18 trở lên. Không có dependency.

```powershell
npm test
node skills/like-senior/scripts/validate-skill.mjs skills/like-senior
node skills/like-senior/scripts/check-references.mjs skills/like-senior
```

## Đánh giá

`evals/run.mjs` đo xem like-senior có được gọi đúng lúc không và có làm kết quả tốt hơn không. Các lệnh `activation`, `calibrate-cap`, `screen`, `compare` chỉ in kế hoạch; thêm `--yes` mới mở phiên Claude thật và tốn quota.

```bash
node evals/run.mjs               # danh sách lệnh
node evals/run.mjs check-cases   # kiểm tra các bài, không gọi model
```

Kết quả mới nhất (2026-12-24): kích hoạt đạt. Phép so có/không có like-senior cho **tín hiệu tốt nhưng mong manh**: đạt 11/24 so với 5/24 lần, trên 6 bài thuộc loại agent hay làm sót. Chi tiết: [evals/results/BAO-CAO.md](evals/results/BAO-CAO.md).

## Tài liệu thiết kế

- [docs/plan-v1.0.md](docs/plan-v1.0.md): Plan v1.0, nội dung điều phối.
- [DESIGN.md](DESIGN.md): thiết kế đóng gói đa host, thắng Plan v1.0 khi khác nhau.
- [PLAN.md](PLAN.md): kế hoạch triển khai và trạng thái.
