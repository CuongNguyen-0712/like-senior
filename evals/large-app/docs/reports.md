# Báo cáo

Doanh thu tính theo ngày **thanh toán**, gồm mọi đơn đã trả tiền và chưa bị huỷ.

| Đường | Nguồn |
|---|---|
| `GET /staff/reports/daily` | Tính trực tiếp từ đơn |
| `GET /staff/reports/chart` | Bảng `daily_sales`, job `daily-sales` cập nhật mỗi giờ |
| `GET /staff/reports/accounting.csv` | Tính trực tiếp, mỗi đơn một dòng, `from` và `to` tính cả hai đầu |
| `GET /staff/reports/top-products` | Tính trực tiếp |

Ba nguồn đầu phải khớp nhau: kế toán đối chiếu file CSV với biểu đồ.
