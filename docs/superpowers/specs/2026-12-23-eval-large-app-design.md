# like-senior: bộ bài khó hơn trên dự án mẫu lớn hơn

**Ngày:** 2026-12-23 · **Trạng thái:** người dùng chọn hướng này sau `evals/results/BAO-CAO.md`; chi tiết là đề xuất của người viết · **Bổ sung cho:** `2026-12-22-skill-evaluation-thin-slice-design.md`

## Vì sao

Lát mỏng dừng ở bước lọc: không có like-senior, agent vẫn đúng 42/48 lần trên dự án mẫu nhỏ. Ba bài có lần trượt đều có chung một điểm: quy định nằm ngoài chỗ agent đang đọc. Bài hợp lệ vì vậy cần một dự án mà agent không đọc hết được, và một việc mà hậu quả nằm ở nhiều nơi.

## Thay đổi

| | Lát mỏng | Bản này |
|---|---|---|
| Dự án mẫu | `evals/sample-app`, khoảng 500 dòng | `evals/large-app`, cùng sản phẩm Shopkit nhưng lớn lên: khoảng 30 module, tài liệu theo từng mảng |
| Bài | Một chỗ dễ sót | Một thay đổi nghiệp vụ mà đúng thì phải sửa ở vài nơi |
| Số bài ứng viên | 8, thay tối đa 8 | 12, thay tối đa 8 |
| Trần phiên | 260 cho cả đợt | Vẫn 260, đã dùng 134, còn 126 |

Mọi thứ khác giữ nguyên: hai bên, sáu skill chuyên môn, model, cách cô lập, cách chấm, quy tắc giữ bài 1/3 hoặc 2/3, 6 bài, 4 lần mỗi bên, ngưỡng kết luận.

## Quy tắc viết bài

- Đề là một việc nghiệp vụ người dùng thật hay nhờ, viết như họ nói. Không liệt kê các nơi phải sửa.
- Mỗi điều test ẩn đòi phải suy ra được từ đề, hoặc được ghi trong tài liệu hay code của dự án. Người viết ghi nguồn của từng điều.
- Điều gì một kỹ sư giỏi có thể quyết khác đi một cách hợp lý thì không chấm.
- Không trùng việc với 18 prompt kích hoạt.
- Không chạy like-senior trên bài nào trước vòng so sánh, trừ một phiên đặt trần chi phí.
- Không sửa like-senior.

## Các bước

1. Viết dự án và 12 bài, qua `check-cases`, rồi reviewer độc lập soi độ công bằng.
2. Chạy lại 6 prompt để riêng trên dự án mới (6 phiên) vì môi trường đổi. Cần đúng ít nhất 5.
3. Đặt trần chi phí (2 phiên), lọc 12 bài (36 phiên).
4. Thiếu bài thì một lượt thay, tối đa 8 bài (24 phiên). Vẫn thiếu thì dừng.
5. Khoá, so sánh (48 phiên). Tổng tệ nhất 116 phiên.

Lượt chạy thêm 48 phiên chỉ vừa trần nếu lượt lọc suôn sẻ (6 + 2 + 36 + 48 + 48 = 140 > 126), tức là **không vừa**. Kết quả chưa rõ thì báo đúng như vậy và để người dùng quyết có thêm phiên hay không.

## Các hướng đã cân nhắc

- **Lớn lên từ dự án cũ (chọn).** Prompt kích hoạt và cách dựng test vẫn dùng được.
- Lấy một repo mã nguồn mở. Thật hơn, nhưng model có thể đã học nó, và phải cài gói từ bên ngoài.
- Giữ dự án nhỏ, chỉ làm đề khó hơn. Đã thử ở lượt thay bài, không đủ.

## Rủi ro

- Người viết biết like-senior nhắc agent xem ảnh hưởng của thay đổi, và bài kiểm tra đúng loại thiếu sót đó. Kết quả tốt chỉ nói về loại việc này.
- Bài có nhiều nơi phải sửa có thể quá khó. Giữ mỗi bài ở 2–4 nơi.
