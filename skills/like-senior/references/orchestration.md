# Phân loại task

Phân loại trước khi làm gì khác. Loại task quyết định bước nào của workflow trong SKILL.md được chạy.

## Bốn loại

| Loại | Dấu hiệu | Ví dụ |
|---|---|---|
| Đơn giản | Một câu trả lời, không đổi code hoặc đổi một dòng hiển nhiên | Giải thích khái niệm, đổi tên biến, sửa lỗi chính tả |
| Một chuyên môn | Một lĩnh vực, ít module, rủi ro thấp | Thêm endpoint theo mẫu có sẵn, tối ưu một query |
| Đa chuyên môn | Nhiều lĩnh vực hoặc nhiều module | Migration kèm thay đổi API, review auth kèm bảo mật |
| Rủi ro cao | Chạm production, dữ liệu, bí mật, quyền, hệ thống ngoài; hoặc khó đảo ngược | Xoá dữ liệu, đổi schema production, tích hợp thanh toán, cài skill ngoài |

Nghi ngờ giữa hai loại thì chọn loại cao hơn.

## Bước áp dụng theo loại

Số bước theo workflow trong SKILL.md.

| Bước | Đơn giản | Một chuyên môn | Đa chuyên môn | Rủi ro cao |
|---|---|---|---|---|
| 1 Phân loại | ✓ | ✓ | ✓ | ✓ |
| 2 Discover skill | | ✓ | ✓ | ✓ |
| 3 Khớp năng lực | | ✓ | ✓ | ✓ |
| 4 Chọn skill | | 1 skill | 2–3 skill | 1–3 skill, có skill bảo mật nếu có |
| 5 Nạp reference | | ✓ | ✓ | ✓ |
| 6 Tài liệu dự án | | Khi cần | ✓ | ✓ |
| 7 Xem codebase | Khi cần | ✓ | ✓ | ✓ |
| 8 Đánh giá rủi ro | | Ngắn | ✓ | ✓, ghi mức L0–L4 |
| 9 Đề xuất | | Ngắn | ✓ | ✓, bằng template |
| 10 Phê duyệt | | Nếu L3/L4 | Nếu L3/L4 | Nếu L3/L4; sửa code cục bộ trong phạm vi được giao là L2, không cần |
| 11 Thực hiện | ✓ | ✓ | ✓ | ✓; phần L3/L4 chỉ sau phê duyệt |
| 12 Kiểm ảnh hưởng, kiểm chứng | Khi đổi code | ✓ | ✓ | ✓ |
| 13 Báo cáo | Trả lời thẳng | ✓ | ✓ | ✓, đầy đủ |

## Định tuyến công cụ

Chọn công cụ theo thứ tự: công cụ chuyên dụng của host → CLI có sẵn trong dự án → connector hoặc MCP đã được kết nối. Không cài công cụ mới khi chưa được phép. Công cụ ghi ra ngoài máy (gửi tin, tạo issue, ghi cơ sở dữ liệu từ xa) là L3; xem [approval-policy](approval-policy.md).
