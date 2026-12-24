# Giá, thuế, phí

Mọi số tiền lưu bằng số nguyên, theo đơn vị nhỏ nhất của đồng tiền cửa hàng dùng (với USD là cent). Các trường tên `...Cents` cũng vậy, dù cửa hàng dùng đồng nào.

- Thuế suất là phần trăm nguyên, ví dụ 10 là 10%. Thuế tính trên tiền hàng, không tính trên phí gửi.
- Phí gửi theo vùng của nước nhận: `domestic`, `eu`, `world`. Tiền hàng từ `freeShippingCents` trở lên thì miễn phí gửi.
- `POST /quote` cho biết trước số tiền của một giỏ hàng. Khách phải trả đúng số đã thấy ở đó.
