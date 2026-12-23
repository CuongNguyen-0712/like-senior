# Kiến trúc

Một tiến trình Node phục vụ HTTP (`src/server.js`), một worker chạy việc nền (`src/worker.js`), dữ liệu nằm trong SQLite.

`src/app.js` nhận một request đã đọc xong (`method`, `path`, `query`, `headers`, `rawBody` là Buffer) và trả về `{ status, headers, body }`. Nó không biết gì về HTTP, nên test gọi thẳng `app.handle()`.

## Danh tính

API đứng sau một gateway. Gateway kiểm tra access token rồi gắn các header:

| Header | Ý nghĩa |
|---|---|
| `x-tenant-id` | Cửa hàng |
| `x-customer-id` | Khách hàng |
| `x-api-key` | Khoá của ứng dụng gọi API |

Mỗi cửa hàng nhập danh sách khách từ hệ thống cũ của họ, nên mã khách chỉ duy nhất trong phạm vi một cửa hàng. Hai cửa hàng khác nhau có thể cùng có khách `c-1001`.

Mã đơn hàng là duy nhất trên toàn hệ thống.

## Thư mục

- `src/` mã nguồn, mỗi file một mảng nghiệp vụ
- `migrations/`, `schema.sql` cấu trúc dữ liệu
- `spec/` test
- `scripts/` lệnh vận hành
