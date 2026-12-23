---
name: api-design
description: "Thiết kế và sửa HTTP API. Dùng khi thêm hoặc đổi endpoint, định dạng request và response, mã lỗi, phân trang, giới hạn số lần gọi, hoặc khi nhận webhook từ hệ thống khác."
---

# Thiết kế API

## Trước khi thêm

- Xem các endpoint đang có và làm theo: cách đặt tên, dạng lỗi, cách xác thực.
- Đọc tài liệu và các quyết định kiến trúc liên quan. Khi hai tài liệu nói khác nhau, xem cái nào mới hơn và còn hiệu lực.

## Request và response

- Kiểm tra dữ liệu ngay ở biên, trả 400 kèm mã lỗi máy đọc được.
- Thêm trường vào response thì an toàn; đổi nghĩa hoặc xoá trường thì không.
- Không để lộ thông báo lỗi nội bộ.

| Mã | Khi nào |
|---|---|
| 200 / 201 | Xong / đã tạo |
| 202 | Đã nhận, sẽ xử lý sau |
| 400 | Dữ liệu sai |
| 401 / 403 | Chưa xác thực / không có quyền |
| 404 | Không có, hoặc không được biết là có |
| 409 | Xung đột trạng thái |
| 429 | Gọi quá nhiều |

## Danh sách

- Có giới hạn số phần tử, thứ tự ổn định và cách lấy trang tiếp.
- Cột sắp xếp trùng giá trị thì thêm mã làm tiêu chí phụ.

## Giới hạn số lần gọi

- Xác định rõ đếm theo gì: khoá, người dùng hay địa chỉ.
- Nhóm endpoint nhạy cảm thường có mức riêng và bộ đếm riêng.
- Kiểm tra đúng ở mép: lần cuối cùng được phép và lần đầu tiên bị chặn.

## Nhận webhook

- Xác minh nguồn gửi trước khi tin nội dung.
- Bên gửi có thể gửi lại cùng một sự kiện. Xử lý lần hai không được đổi kết quả.
- Trả 2xx cho loại sự kiện không quan tâm, để bên gửi không gửi lại mãi.
- Làm ít việc nhất có thể trong request rồi trả lời nhanh.

## Kiểm tra

- Mỗi endpoint có test cho đường thành công, dữ liệu sai và thiếu quyền.
- Cập nhật tài liệu API cùng lúc với code.
