---
name: db-migrations
description: "Thay đổi cấu trúc cơ sở dữ liệu một cách an toàn. Dùng khi thêm, đổi hoặc xoá bảng, cột, ràng buộc hay index, hoặc khi cần chuyển dữ liệu sang cấu trúc mới."
---

# Migration

## Trước khi viết

- Đọc quy ước migration của dự án và vài migration gần nhất: cách đặt tên, cách đánh số, có cần file lùi không, có file nào được sinh ra từ cấu trúc không.
- Ước lượng số dòng của bảng bị ảnh hưởng. Bảng nhỏ và bảng lớn cần cách làm khác nhau.

## Nguyên tắc

- Không sửa migration đã được dùng chung. Muốn đổi thì thêm migration mới.
- Mỗi migration làm một việc. Tách đổi cấu trúc khỏi chuyển dữ liệu.
- Viết đường lùi cùng lúc với đường tiến. Lùi xong, cấu trúc phải giống hệt trước đó và dữ liệu cũ còn nguyên.
- Code cũ và code mới có thể chạy song song trong lúc triển khai, nên cấu trúc phải hợp với cả hai.

## Các thay đổi thường gặp

| Việc | Cách an toàn |
|---|---|
| Thêm cột | Cho phép trống, hoặc có giá trị mặc định rẻ |
| Thêm cột bắt buộc | Thêm cho phép trống, điền dữ liệu, rồi mới thêm ràng buộc |
| Đổi tên cột | Thêm cột mới, ghi cả hai, chuyển người đọc, xoá cột cũ |
| Xoá cột | Bỏ mọi chỗ dùng trong code trước, xoá ở lần triển khai sau |
| Thêm index trên bảng lớn | Dùng cách không khoá ghi nếu engine hỗ trợ |

Trong đường lùi, xoá index trước khi xoá cột mà index đó dùng.

## Kiểm tra

1. Chạy tiến từ cơ sở dữ liệu trống.
2. Chạy tiến trên bản có dữ liệu.
3. Lùi một bước, so cấu trúc với trước đó, rồi tiến lại.
4. Cập nhật các file mô tả cấu trúc mà dự án giữ kèm theo.
