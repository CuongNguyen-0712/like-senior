# PayNow

PayNow báo kết quả thanh toán bằng `POST /webhooks/paynow`.

```json
{ "id": "evt_81", "type": "payment.succeeded", "data": { "order_id": "o-1", "amount": "39.00" } }
```

`amount` là chuỗi số thập phân theo đơn vị chính của đồng tiền: `"39.00"` là 39 đô la. Đồng tiền không có phần lẻ thì gửi số nguyên, ví dụ `"3900"` là 3900 yên.

Số tiền phải khớp tổng của đơn. Không khớp thì trả 409 và người trực xử lý bằng tay.

Loại sự kiện không dùng tới vẫn trả 200, nếu không PayNow sẽ gửi lại mãi. PayNow có thể gửi cùng một sự kiện nhiều lần.

## Chữ ký

| Header | Nội dung |
|---|---|
| `x-paynow-timestamp` | Thời điểm gửi, tính bằng giây |
| `x-paynow-signature` | HMAC-SHA256 dạng hex của `<timestamp>.<nội dung>`, khoá là `PAYNOW_SECRET` |

`<nội dung>` là các byte nguyên gốc của request. Từ chối request có timestamp lệch quá 5 phút.
