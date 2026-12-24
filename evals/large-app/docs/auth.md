# Đăng nhập và phiên

Mỗi lần đăng nhập tạo một phiên. Một khách có thể có nhiều phiên, ví dụ điện thoại và máy tính.

- Access token sống 15 phút.
- Refresh token sống 30 ngày và gắn với một phiên.
- Phiên bị thu hồi thì mọi refresh token của phiên đó hết tác dụng.

## Quên mật khẩu

`POST /auth/forgot` gửi mã qua email và luôn trả lời giống nhau, để không ai dò được email nào có tài khoản. `POST /auth/reset` đặt mật khẩu mới, thu hồi mọi phiên cũ và mở luôn một phiên mới cho khách.
