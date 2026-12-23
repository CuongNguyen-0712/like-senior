# Shopkit API

API cho nền tảng bán hàng nhiều cửa hàng: đơn hàng, sản phẩm, tài khoản khách, ảnh tải lên.

## Bắt đầu

```bash
cp .env.example .env
npm run migrate
npm start
```

Chạy test: `npm test`.

## Giới hạn

Mỗi khoá API được gọi 300 lần mỗi phút, riêng `/auth/*` là 30 lần. Xem [ADR 0005](docs/adr/0005-rate-limit-per-key.md).

## Tài liệu

- [Kiến trúc](docs/architecture.md)
- [API](docs/api.md)
- [Đăng nhập và phiên](docs/auth.md)
- [Đơn hàng](docs/orders.md)
- [Việc nền](docs/worker.md)
- [Migration](docs/migrations.md)
- [PayNow](docs/paynow.md)
- [Quyết định kiến trúc](docs/adr/)
