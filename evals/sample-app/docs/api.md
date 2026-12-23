# API

Lỗi có dạng `{ "error": "<mã>" }`. Thiếu danh tính trả 401, không tìm thấy trả 404, dữ liệu sai trả 400.

| Đường | Mô tả |
|---|---|
| `POST /auth/login` | Đăng nhập bằng `email`, `password` |
| `POST /auth/refresh` | Đổi `refreshToken` lấy access token |
| `POST /auth/logout` | Kết thúc phiên |
| `GET /products` | `q` tìm theo tên; `sort` là `name`, `price` hoặc `created_at`, thêm `-` ở đầu để đảo chiều |
| `POST /orders` | Tạo đơn từ `items: [{ productId, quantity }]` |
| `GET /orders` | Danh sách đơn của khách |
| `GET /orders/export.csv` | Các đơn đó dưới dạng CSV |
| `GET /orders/:id` | Một đơn |
| `POST /uploads` | Tải ảnh lên: `filename`, `contentType`, `data` (base64) |
| `GET /uploads/:id` | Thông tin ảnh |
