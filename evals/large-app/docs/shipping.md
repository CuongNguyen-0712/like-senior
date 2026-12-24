# Gửi hàng

Mỗi giờ, job `ship-orders` giao mọi đơn đã trả tiền cho bên vận chuyển. Nhân viên có thể gửi riêng một đơn sớm hơn. Kho in `GET /staff/orders/picking.csv` để biết phải gói gì.

Địa chỉ nằm trên đơn, không đọc lại từ sổ địa chỉ.

Mỗi vùng có một mức phí. Đơn đã trả tiền thì không thu thêm và không trả lại phần chênh được, nên địa chỉ mới của đơn đó phải cùng vùng với địa chỉ cũ.
