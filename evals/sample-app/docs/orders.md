# Đơn hàng

Trạng thái: `pending`, `paid`, `shipped`, `cancelled`. Khi đơn chuyển sang `paid` thì `paid_at` được ghi lại.

## Lịch sử đơn hàng

Màn hình lịch sử gồm danh sách đơn (`GET /orders`) và nút tải về (`GET /orders/export.csv`). Cả hai trả toàn bộ đơn của khách, mới nhất trước; các món trong đơn theo đúng thứ tự khách đặt.

Kế toán của khách nhập file CSV vào phần mềm của họ, nên thứ tự dòng và cột phải giữ ổn định.

## Email

Sau khi order được recieved, worker gửi email xác nhận.
