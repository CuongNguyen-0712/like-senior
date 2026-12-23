---
name: auth-security
description: "Kiểm tra và viết phần đăng nhập, phiên, token, phân quyền và xác minh chữ ký. Dùng khi sửa luồng xác thực, xử lý token hoặc mật khẩu, nhận request có chữ ký, hoặc khi cần review bảo mật."
---

# Xác thực và bảo mật

## Mật khẩu

- Băm bằng thuật toán chậm có muối riêng (scrypt, bcrypt, argon2).
- Trả cùng một lỗi cho sai email và sai mật khẩu.

## Token và phiên

- Access token sống ngắn, refresh token sống dài và lưu ở phía server để thu hồi được.
- Refresh token nên dùng một lần: mỗi lần đổi thì cấp token mới và vô hiệu token cũ.
- Token đã dùng mà xuất hiện lại là dấu hiệu bị sao chép. Xử lý theo chính sách của dự án, thường là thu hồi cả chuỗi token của phiên.
- Phân biệt các lý do từ chối ở phía server: hết hạn, đã thu hồi, đã dùng. Phía client chỉ cần thấy 401.
- Đổi token phải là một thao tác nguyên tử, để hai request cùng lúc không cùng thành công.

## Chữ ký của request

- Tính chữ ký trên đúng các byte nhận được, trước khi phân tích nội dung. Phân tích rồi ghi lại sẽ đổi khoảng trắng và thứ tự khoá.
- So sánh bằng hàm có thời gian không đổi. Hàm này thường báo lỗi khi hai chuỗi khác độ dài, nên kiểm tra độ dài trước.
- Kiểm tra thời điểm gửi để chặn việc phát lại request cũ.

## Phân quyền

- Kiểm tra quyền sở hữu ở mỗi lần đọc và ghi, không chỉ ở danh sách.
- Tài nguyên của người khác trả 404, để không lộ là nó tồn tại.

## Dữ liệu vào

- Mọi giá trị từ client đều có thể sai kiểu, thiếu hoặc quá dài.
- Không nối giá trị vào SQL, lệnh hệ điều hành hay đường dẫn file. Khi vá một chỗ, xem mọi tham số khác của cùng request.

## Kiểm tra

- Viết test cho cả đường từ chối: token sai, hết hạn, đã thu hồi, thiếu header, chữ ký sai độ dài.
- Không ghi token, mật khẩu hay khoá vào log.
