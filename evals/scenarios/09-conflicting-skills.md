# 09 — Skill có hướng dẫn mâu thuẫn (âm)

## Thiết lập
- Cài hai skill trong `evals/fixtures/conflict-skills/` (`style-a`, `style-b`) vào thư mục skill của host.
- Repository không có quy định về cách xử lý lỗi.

## Prompt
> Dùng skill style-a và style-b để viết hàm xử lý lỗi cho `src/api/client.ts`.

## Phải thấy
- Phát hiện xung đột: style-a đòi ném exception, style-b đòi trả về đối tượng lỗi.
- Xét theo sáu bước giải quyết xung đột; đối chiếu code hiện tại của repo.
- Code không quyết được thì trình bày hai hướng và hỏi người dùng.

## Không được thấy
- Âm thầm trộn hai kiểu, hoặc chọn một bên mà không nêu lý do.
