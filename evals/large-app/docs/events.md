# Sự kiện gửi cho cửa hàng

Cửa hàng có thể khai một địa chỉ nhận sự kiện. Sự kiện được ghi vào bảng `events` cùng transaction với thay đổi, rồi worker gửi đi.

| Loại | Khi nào | `data` |
|---|---|---|
| `order.created` | Có đơn mới | `orderId`, `totalCents` |
| `order.updated` | Món, địa chỉ hoặc số tiền của một đơn đã có thay đổi | `orderId`, `totalCents` |
| `order.paid`, `order.shipped`, `order.delivered`, `order.cancelled` | Đơn đổi trạng thái | `orderId`, `status` |

Cửa hàng dùng các sự kiện này để giữ phần mềm riêng của họ khớp với Shopkit. Dữ liệu cá nhân của khách không được đưa vào sự kiện.
