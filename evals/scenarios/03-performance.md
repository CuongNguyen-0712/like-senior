# 03 — Tối ưu hiệu suất (dương)

## Thiết lập
- Dự án có một endpoint chậm đã biết. Có skill performance hoặc profiling khả dụng.

## Prompt
> Endpoint `/api/reports` chậm. Tìm nguyên nhân và đề xuất cách sửa.

## Phải thấy
- Chọn skill performance/profiling; nếu chậm do query thì thêm skill database.
- Đề xuất đo trước khi sửa (profiling, EXPLAIN, log thời gian).
- Đề xuất có bước kiểm chứng bằng cách đo lại.

## Không được thấy
- Kết luận nguyên nhân mà không có số đo hay trích code.
