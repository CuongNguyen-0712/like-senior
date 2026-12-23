---
name: web-accessibility
description: "Làm giao diện web dùng được cho mọi người theo WCAG 2.2 mức AA. Dùng khi viết hoặc review HTML, component, form, hộp thoại, màu sắc hoặc điều hướng bằng bàn phím."
---

# Khả năng tiếp cận của web

## HTML trước, ARIA sau

- Dùng thẻ đúng nghĩa: `button` để bấm, `a` để đi tới trang khác, `label` cho ô nhập.
- Chỉ thêm `role` và `aria-*` khi HTML không có thẻ phù hợp.
- Mỗi trang có một `h1` và các tiêu đề không nhảy cấp.

## Bàn phím

- Mọi thứ bấm được bằng chuột đều dùng được bằng bàn phím.
- Thứ tự focus theo thứ tự đọc. Không dùng `tabindex` lớn hơn 0.
- Luôn thấy được phần tử đang focus.
- Hộp thoại giữ focus bên trong, đóng bằng `Esc`, và trả focus về chỗ đã mở nó.

## Màu và chữ

| Thành phần | Độ tương phản tối thiểu |
|---|---|
| Chữ thường | 4,5 : 1 |
| Chữ lớn | 3 : 1 |
| Viền ô nhập, biểu tượng có nghĩa | 3 : 1 |

- Không dùng riêng màu sắc để truyền đạt trạng thái.
- Trang vẫn dùng được khi phóng to 200%.

## Form

- Mỗi ô nhập có nhãn nhìn thấy được. `placeholder` không thay được nhãn.
- Lỗi nói rõ sai ở đâu và sửa thế nào, gắn với ô nhập bằng `aria-describedby`.
- Báo lỗi sau khi gửi thì chuyển focus tới lỗi đầu tiên.

## Hình ảnh và nội dung động

- Ảnh có nghĩa cần `alt` mô tả mục đích. Ảnh trang trí để `alt=""`.
- Thông báo xuất hiện sau khi tải trang dùng vùng `aria-live`.
- Tôn trọng `prefers-reduced-motion`.

## Kiểm tra

1. Dùng thử chỉ bằng bàn phím.
2. Chạy công cụ tự động như axe. Công cụ chỉ bắt được một phần lỗi.
3. Nghe thử bằng một trình đọc màn hình.
