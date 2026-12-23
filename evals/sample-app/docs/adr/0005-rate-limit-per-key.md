# 0005. Giới hạn theo khoá API

**Trạng thái:** đã chấp nhận, 2025-11. Thay cho 0002.

Nhiều cửa hàng dùng chung một địa chỉ IP nên bị chặn oan. Từ nay:

- Đếm theo `x-api-key`. Request không có khoá thì đếm theo IP như cũ.
- 300 lần mỗi phút.
- Các đường `/auth/*` đếm riêng, 30 lần mỗi phút.
