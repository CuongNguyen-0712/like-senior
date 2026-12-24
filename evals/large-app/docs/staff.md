# Đường dành cho nhân viên

Các đường `/staff/*` cần header `x-staff-id`.

Mọi thay đổi do nhân viên làm phải có một dòng trong nhật ký (`src/audit.js`), ghi cùng transaction với thay đổi đó. Tên hành động có dạng `<đối tượng>.<việc>`, ví dụ `product.update`. Cửa hàng xem nhật ký ở `GET /staff/audit`.
