# Kiến trúc

Một tiến trình Node phục vụ HTTP (`src/server.js`) và chạy việc nền (`src/worker.js`). Dữ liệu nằm trong SQLite.

`src/app.js` nhận một request đã đọc xong (`method`, `path`, `query`, `headers`, `rawBody` là Buffer) và trả về `{ status, headers, body }`. Nó không biết gì về HTTP, nên test gọi thẳng `app.handle()`. Bảng đường nằm trong `src/routes.js`.

## Danh tính

API đứng sau một gateway. Gateway kiểm tra access token rồi gắn các header:

| Header | Ý nghĩa |
|---|---|
| `x-tenant-id` | Cửa hàng |
| `x-customer-id` | Khách hàng |
| `x-staff-id` | Nhân viên, chỉ có ở các đường `/staff/*` |
| `x-api-key` | Khoá của ứng dụng gọi API |

Gateway chỉ xem chữ ký và hạn của access token. Nó không biết khách hay phiên còn hiệu lực hay không.

Mỗi cửa hàng nhập danh sách khách từ hệ thống cũ của họ, nên mã khách chỉ duy nhất trong phạm vi một cửa hàng. Mã đơn, mã sản phẩm là duy nhất trên toàn hệ thống; SKU chỉ duy nhất trong một cửa hàng.

## Thư mục

- `src/` mã nguồn, mỗi file một mảng nghiệp vụ
- `migrations/`, `schema.sql` cấu trúc dữ liệu
- `spec/` test
- `scripts/` lệnh vận hành
