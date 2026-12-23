---
name: background-jobs
description: "Đưa việc chậm ra khỏi request và chạy nền bằng hàng đợi. Dùng khi một request phải chờ xử lý lâu, khi thêm hoặc sửa job, worker, lịch chạy, hoặc khi job bị lặp, mất hay kẹt."
---

# Việc nền

## Khi nào nên chạy nền

Việc lâu hơn vài trăm mili giây, gọi dịch vụ ngoài, hoặc không cần kết quả ngay. Việc nhanh và cần kết quả ngay thì để trong request.

## Tách một việc ra khỏi request

1. Request lưu dữ liệu cần thiết và thêm job trong cùng một transaction.
2. Request trả về ngay, kèm cách để client biết trạng thái.
3. Worker đọc lại dữ liệu theo mã, làm việc, rồi ghi kết quả.

Payload của job chỉ nên chứa mã, không chứa dữ liệu lớn hay dữ liệu có thể cũ đi.

## Job có thể chạy lại

Hầu hết hàng đợi bảo đảm "ít nhất một lần", không phải "đúng một lần". Chọn một cách để chạy lại không gây hại:

- Ghi đè theo khoá tự nhiên thay vì chèn thêm (`INSERT … ON CONFLICT`).
- Xoá kết quả dở dang rồi ghi lại trong một transaction.
- Đánh dấu đã xong và kiểm tra dấu đó trước khi làm.

Job làm nhiều bước có thể dừng ở giữa. Lần chạy sau phải nhận ra phần đã làm.

## Lỗi

- Thử lại có giới hạn, giãn cách tăng dần.
- Hết lượt thì chuyển sang trạng thái lỗi để người xem được, không xoá âm thầm.
- Phân biệt lỗi tạm thời với lỗi không bao giờ thành công.

## Trạng thái cho client

- Có ít nhất ba trạng thái: đang chờ, xong, lỗi.
- Tài nguyên chưa xong vẫn đọc được, và nói rõ là chưa xong.

## Kiểm tra

- Chạy cùng một job hai lần: kết quả như chạy một lần.
- Cho job lỗi ở giữa rồi chạy lại.
- Request trả về trước khi việc được làm.
