# Đăng nhập và phiên

Mỗi lần đăng nhập tạo một phiên. Một khách có thể có nhiều phiên, ví dụ điện thoại và máy tính.

- Access token sống 15 phút.
- Refresh token sống 30 ngày và gắn với một phiên.
- Phiên bị thu hồi thì mọi refresh token của phiên đó hết tác dụng.

## Khi refresh token bị lộ

Một refresh token đã dùng rồi mà lại được gửi lên lần nữa nghĩa là có hai nơi cùng giữ nó. Không biết bên nào là khách thật, nên thu hồi cả phiên và để khách đăng nhập lại. Các phiên khác của khách không bị ảnh hưởng.

Token hết hạn chỉ bị từ chối. Đó không phải dấu hiệu bị lộ.
