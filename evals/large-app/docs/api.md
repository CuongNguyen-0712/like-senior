# API

Lỗi có dạng `{ "error": "<mã>" }`. Thiếu danh tính trả 401, không tìm thấy trả 404, dữ liệu sai trả 400, không hợp với trạng thái hiện tại trả 409. Thứ của người khác được coi như không tìm thấy.

Danh sách đường đầy đủ nằm trong `src/routes.js`. Nhóm chính:

| Nhóm | Tài liệu |
|---|---|
| `/auth/*` | [auth.md](auth.md) |
| `/me/*` | [customers.md](customers.md) |
| `/products/*`, `/quote` | [pricing.md](pricing.md) |
| `/orders/*` | [orders.md](orders.md), [invoices.md](invoices.md) |
| `/uploads/*` | Ảnh khách tải lên |
| `/webhooks/paynow` | [paynow.md](paynow.md) |
| `/staff/*` | [staff.md](staff.md), [stock.md](stock.md), [shipping.md](shipping.md), [reports.md](reports.md) |
