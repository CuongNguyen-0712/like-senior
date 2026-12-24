# Kho

Số lượng nằm trong `stock_levels`, theo SKU. Mỗi lần thay đổi đều kèm một dòng trong `stock_movements`: cộng mọi dòng của một SKU phải ra đúng số lượng hiện tại. Kho dùng lịch sử này để giải thích chênh lệch, nên không được để mất hay tách rời khỏi hàng.

| Lý do | Khi nào |
|---|---|
| `order` | Khách đặt hàng |
| `cancel` | Đơn bị huỷ |
| `restock` | Nhập thêm hàng |
| `count` | Kiểm kho hằng tuần, file từ hệ thống của kho |
