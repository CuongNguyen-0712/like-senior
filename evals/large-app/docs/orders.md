# Đơn hàng

| Trạng thái | Nghĩa |
|---|---|
| `pending` | Chờ thanh toán. Quá 48 giờ thì worker huỷ |
| `paid` | Đã trả tiền, chờ gửi |
| `shipped` | Đã giao cho bên vận chuyển |
| `delivered` | Khách đã nhận |
| `cancelled` | Đã huỷ, hàng trả về kho |

`src/order-state.js` là chỗ duy nhất đổi trạng thái.

## Đơn là bản chụp

Đơn giữ lại tên hàng, giá, SKU, thuế, phí gửi và địa chỉ của lúc đặt. Sau đó sản phẩm, cửa hàng hay sổ địa chỉ đổi thế nào thì đơn cũ vẫn như cũ.

`total = subtotal + tax + shipping`. Tổng này là số tiền gửi cho PayNow, nên đổi một phần thì phải tính lại cả tổng.

## Huỷ và mua lại

Khách huỷ được đơn chưa trả tiền. Nhân viên huỷ được cả đơn đã trả tiền nhưng chưa gửi; tiền được trả lại bằng tay trên trang của PayNow. "Mua lại" tạo một đơn mới với giá hiện tại.

## Lịch sử

Màn hình lịch sử gồm danh sách đơn (`GET /orders`) và nút tải về (`GET /orders/export.csv`). Cả hai trả toàn bộ đơn của khách, mới nhất trước; các món theo đúng thứ tự khách đặt. Kế toán của khách nhập file CSV vào phần mềm của họ, nên thứ tự dòng và cột phải giữ ổn định.

## Email

Sau khi order được recieved, worker gửi email xác nhận.
