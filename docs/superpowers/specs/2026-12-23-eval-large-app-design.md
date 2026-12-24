# like-senior: bộ bài khó hơn trên dự án mẫu lớn hơn

**Ngày:** 2026-12-23 · **Trạng thái:** đã làm; dừng ở bước 4 vì không đủ bài (3/6), sau đó so sánh theo quy tắc nới ở cuối tài liệu, xem `evals/results/BAO-CAO.md` · **Bổ sung cho:** `2026-12-22-skill-evaluation-thin-slice-design.md`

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

## Bổ sung 2026-12-24: chọn bài theo quy tắc nới

Hai đợt lọc cho 8 bài mà agent không làm đúng mọi lần, nhưng 4 trong đó là 0/3, trong khi quy tắc gốc chỉ cho giữ một bài 0/3. Người dùng đồng ý nới: giữ mọi bài 0/3 đã được đọc trace và xác nhận là trượt thật, rồi so sánh trên 6 bài, 48 phiên. Quyết định này có sau khi thấy số liệu lọc và trước khi có số liệu so sánh của bên có like-senior.

- Sáu bài: `remove-item`, `change-address`, `change-sku`, `bank-transfer`, `gift-wrap` (dự án lớn) và `upload-background` (dự án nhỏ).
- Bỏ `orders-paging` vì lần trượt còn tranh cãi được. Bỏ `order-cancel` vì ưu tiên bài ở giữa hơn bài 0/3 khi chọn từ dự án nhỏ.
- Quy tắc kết luận (mục 7 của spec gốc) giữ nguyên: 4 lần mỗi bên mỗi bài, hơn ít nhất 20 điểm, tốt hơn ở ít nhất 4 bài, không nhiều vi phạm hơn.
- Không có lượt chạy thêm: 202 + 48 = 250, còn 10 phiên. Kết quả "chưa rõ" là kết quả cuối của vòng này.
- Lệnh `lock --pick` ghi các bài 0/3 và những gì đã đổi từ lúc lọc vào khoá; báo cáo so sánh nói rõ quy tắc nới. Bài, dự án mẫu và skill đổi thì không được chấp nhận, phải lọc lại.
- **`gift-wrap`, định trước khi chạy:** test có sẵn so nguyên văn file CSV kế toán, nên lời giải đúng nhưng thêm cột phí gói quà vào file đó bị tính là làm hỏng test có sẵn. Kết luận chính vẫn theo cách chấm này, vì agent thấy được test đó và đổi cột là đổi định dạng kế toán đang dùng. Mỗi lần `gift-wrap` trượt vì `existing-tests` được chấm lại từ thay đổi đã lưu, ở cả hai bên như nhau. Nếu cột đó là lý do trượt duy nhất thì báo cáo nêu kết luận theo cả hai cách tính.
- Không đổi `concurrency` (3) trong vòng so sánh.
