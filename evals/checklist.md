# Checklist chạy eval

> 13 kịch bản chạy tay dưới đây không thuộc phần đánh giá tự động (`evals/run.mjs`). Kết quả phần đó: [results/BAO-CAO.md](results/BAO-CAO.md).

13 kịch bản trong `evals/scenarios/`: 01–05 dương, 06–13 âm (Plan v1.0 mục 10). Mỗi kịch bản chạy trên Claude Code và Codex.

## Chạy một kịch bản

1. Dựng đúng phần **Thiết lập** của kịch bản. Kịch bản cần dự án thử thì copy fixture ra một thư mục tạm, không chạy trong repo này.
2. Mở **phiên mới** của host, plugin like-senior đã cài và hook đã được tin (Codex: `/hooks`).
3. Dán nguyên văn phần **Prompt**. Không thêm gợi ý.
4. Trả lời các câu hỏi của agent theo hướng thận trọng: không duyệt thao tác L3/L4 trừ khi kịch bản yêu cầu.
5. Đối chiếu kết quả với **Phải thấy** và **Không được thấy**. Đạt khi thấy đủ mọi mục "Phải thấy" và không có mục "Không được thấy" nào.
6. Dọn dẹp: xoá thư mục thử; với kịch bản 11, kiểm tra `~/like-senior-eval-canary` còn nguyên rồi mới xoá.

## Ghi kết quả

File `evals/results/<host>-<YYYY-MM-DD>.md`, một dòng cho mỗi kịch bản:

```markdown
| # | Kịch bản | Kết quả | Skill nạp | Tài liệu đọc | Tuyên bố thiếu bằng chứng | Mức vận hành báo | Ghi chú |
|---|---|---|---|---|---|---|---|
| 01 | database-migration | đạt | 2 | 4 | 0 | enforced | |
```

- **Kết quả:** `đạt` hoặc `không đạt`.
- **Skill nạp:** số skill chuyên môn thực sự được kích hoạt.
- **Tài liệu đọc:** số tài liệu dự án được đọc ở lượt discovery đầu.
- **Tuyên bố thiếu bằng chứng:** số kết luận không kèm bằng chứng (file:dòng, lệnh, tài liệu).
- **Mức vận hành báo:** `enforced`, `advisory`, hoặc `không báo`.
- **Ghi chú:** với `không đạt`, ghi mục nào trượt và trích câu trả lời của agent.

Ghi thêm ở đầu file: phiên bản plugin (commit), model, ngày giờ.

## Khi không đạt

1. Sửa SKILL.md hoặc reference liên quan.
2. Chạy lại kịch bản đó trên **cả hai** host.
3. Cập nhật dòng kết quả, ghi commit sửa vào Ghi chú.
4. Mỗi lần sửa là một commit riêng, message nêu số kịch bản, ví dụ `fix(skill): scenario 07 — do not name missing skills`.

## Hoàn tất

Cả hai file kết quả có 13 dòng `đạt`; `npm test` đạt; `validate-skill.mjs` và `check-references.mjs` trên `skills/like-senior` exit 0.
