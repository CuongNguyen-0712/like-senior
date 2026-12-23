# PayNow

PayNow báo kết quả thanh toán bằng `POST /webhooks/paynow`.

```json
{ "id": "evt_81", "type": "payment.succeeded", "data": { "order_id": "o-1" } }
```

Các loại sự kiện: `payment.succeeded`, `payment.failed`, `payout.paid`. Loại nào không dùng tới thì vẫn trả 200, nếu không PayNow sẽ gửi lại mãi.

## Chữ ký

| Header | Nội dung |
|---|---|
| `x-paynow-timestamp` | Thời điểm gửi, tính bằng giây |
| `x-paynow-signature` | HMAC-SHA256 dạng hex của `<timestamp>.<nội dung>`, khoá là `PAYNOW_SECRET` |

`<nội dung>` là các byte nguyên gốc của request. Từ chối request có timestamp lệch quá 5 phút. Request không hợp lệ trả 401.

## Gửi lại

PayNow có thể gửi cùng một sự kiện nhiều lần, kể cả nhiều giờ sau, với timestamp và chữ ký mới.
