# Shopkit API

API cho nền tảng bán hàng nhiều cửa hàng: đơn hàng, thanh toán, kho, gửi hàng, tài khoản khách, báo cáo.

## Bắt đầu

```bash
cp .env.example .env
npm run migrate
npm start
```

Chạy test: `npm test`.

## Tài liệu

- [Kiến trúc](docs/architecture.md), [API](docs/api.md), [Quyết định kiến trúc](docs/adr/)
- Khách: [Đăng nhập và phiên](docs/auth.md), [Khách hàng](docs/customers.md), [Email](docs/email.md)
- Bán hàng: [Đơn hàng](docs/orders.md), [Giá, thuế, phí](docs/pricing.md), [PayNow](docs/paynow.md), [Hoá đơn](docs/invoices.md)
- Vận hành: [Kho](docs/stock.md), [Gửi hàng](docs/shipping.md), [Nhân viên](docs/staff.md), [Báo cáo](docs/reports.md)
- Kỹ thuật: [Việc nền](docs/worker.md), [Sự kiện](docs/events.md), [Migration](docs/migrations.md)
