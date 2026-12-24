# Kiểm chứng và báo cáo

## Trước khi nói "xong"

- Vừa sửa code và thay đổi làm khác đi dữ liệu được ghi, trạng thái, số tiền hoặc dữ liệu trả ra ngoài: làm mục "Kiểm ảnh hưởng" trong SKILL.md trước.
- Chạy test, build hoặc lệnh kiểm tra liên quan, và đọc kết quả.
- Không có cách kiểm tra tự động: đọc lại kết quả thay đổi, hoặc nêu rõ là chưa kiểm chứng.
- Test hỏng thì báo đúng tên test và lỗi, không gọi là xong.
- Ưu tiên script cho các kiểm tra xác định được.

## Thứ bậc bằng chứng

Code và test hiện tại > quyết định kiến trúc hiện hành > lịch sử git > tài liệu ngoài > tutorial cũ. Chi tiết ở [documentation-discovery](documentation-discovery.md).

## Báo cáo cuối phải có

1. **Kết quả**: đã làm gì, hoặc câu trả lời.
2. **Bằng chứng**: lệnh đã chạy và kết quả, file:dòng đã đọc, tài liệu đã dùng, các nơi đã kiểm ảnh hưởng. Mỗi kết luận quan trọng có ít nhất một bằng chứng.
3. **Skill**: skill đã chọn và trạng thái (khả dụng / đã cài / đã kích hoạt); skill đã loại và lý do.
4. **Giới hạn**: điều chưa kiểm chứng, tài liệu không tìm thấy, xung đột chưa giải quyết, phần làm bằng năng lực chung vì thiếu skill.
5. **Mức vận hành**: "enforced (host=<tên>)" nếu thấy dòng `like-senior: hooks=active host=<tên>` trong ngữ cảnh; ngược lại "advisory (không có hook)".

Dùng [engineering-review](../templates/engineering-review.md) cho review và [implementation-plan](../templates/implementation-plan.md) cho kế hoạch.

## Không được

- Tuyên bố điều không có bằng chứng như thể đã kiểm chứng.
- Tuyên bố một skill đã được kích hoạt khi chưa nạp.
- Tuyên bố đang được bảo vệ khi không thấy dòng đánh dấu.
