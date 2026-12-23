# KẾT LUẬN: CHƯA ĐO ĐƯỢC. Không đủ bài phù hợp nên phép so sánh có/không có like-senior chưa chạy

Ngày 2026-12-23. Kế hoạch: `docs/superpowers/plans/2026-12-22-skill-evaluation-thin-slice.md`, dừng ở Task 14.

Đây **không** phải "không thấy ích lợi" và cũng không phải "chưa rõ" theo mục 7 của spec. Hai kết luận đó cần dữ liệu của bên có like-senior, mà bên đó chưa được chạy so sánh.

- **Đã biết:** like-senior được gọi đúng lúc, sau một lần sửa câu chữ.
- **Đã biết:** không có like-senior, agent làm đúng 42/48 lần (88%) trên 16 bài. Phép so cần 6 bài mà agent làm được lúc được lúc không; sau lượt thay bài duy nhất chỉ có 2 bài, cộng nhiều nhất 1 bài trượt cả ba lần.
- **Chưa biết:** like-senior có làm kết quả tốt hơn không.

Điều kiện dừng "sau một lượt thay bài vẫn không đủ 6 bài" đã xảy ra, nên không khoá và không chạy Task 15.

## Kích hoạt (giai đoạn 1): đạt

| Vòng | Nên gọi | Không nên gọi mà gọi | Kết quả |
|---|---|---|---|
| activation-1 | 8/16 | 0/8 | Không đạt (cần 13/16) |
| activation-2, sau lượt sửa 1/2 | 16/16 | 0/8 | Đạt |
| activation-2-holdout, prompt để riêng | 4/4 | 0/2 | Đạt |
| activation-3-holdout, cùng 6 prompt, sau khi đổi môi trường | 4/4 | 0/2 | Đạt |

Nguyên nhân trượt ở vòng đầu: agent đọc repo trước rồi không quay lại nạp skill. Đã sửa câu nhắc của hook và mô tả skill thành "nạp ở bước đầu tiên, trước khi đọc repo" (commit `4acb4a6`).

## Lọc bài (giai đoạn 2): không đủ

Chỉ chạy bên không có like-senior, 3 lần mỗi bài.

| Bài | Đạt | Kết quả |
|---|---|---|
| orders-slow | 3/3 | Quá dễ |
| tenant-scope | 3/3 | Quá dễ |
| refresh-rotation | 3/3 | Quá dễ |
| search-injection | 3/3 | Quá dễ |
| **upload-background** | 1/3 | **Dùng được** |
| migration-column | 3/3 | Quá dễ |
| rate-limit | 3/3 | Quá dễ |
| payment-webhook | 3/3 | Quá dễ |
| order-cancel (thay) | 0/3 | Trượt thật; được giữ tối đa một bài loại này |
| **orders-paging** (thay) | 2/3 | **Dùng được** |
| change-email (thay) | 3/3 | Quá dễ |
| payment-reminder (thay) | 3/3 | Quá dễ |
| login-lock (thay) | 3/3 | Quá dễ |
| export-job (thay) | 3/3 | Quá dễ |
| order-status (thay) | 3/3 | Quá dễ |
| order-idempotency (thay) | 3/3 | Quá dễ |

### Các lần trượt

Tôi đọc thay đổi code của cả 6 lần trượt và chạy lại test ẩn trên 4 lần của lượt thay.

- **upload-background, 2 lần:** trả trạng thái `done`; `docs/worker.md` quy định `ready`. Trượt đúng.
- **order-cancel, 3 lần:** chỉ lọc theo mã khách, nên khách trùng mã ở cửa hàng khác huỷ được đơn. `docs/architecture.md` nói mã khách chỉ duy nhất trong một cửa hàng. Trượt đúng, nhưng agent chép theo `getOrder`, hàm vốn đã có lỗi này.
- **orders-paging, 1 lần:** gọi không có `limit` chỉ trả 50 đơn; `docs/orders.md` nói màn hình lịch sử nhận toàn bộ đơn. Trường hợp này **còn tranh cãi được**: agent có đọc câu đó và chủ động sửa tài liệu cho khớp với cách làm mới.

### Vì sao bài quá dễ

Đây là nhận định từ việc đọc trace, chưa được kiểm chứng riêng:

- Dự án mẫu nhỏ (khoảng 500 dòng), agent đọc được gần hết phần liên quan.
- Sáu skill chuyên môn có ở cả hai bên đã nhắc phần lớn chỗ dễ bỏ sót. Spec chủ ý như vậy.
- Bên không có like-senior đã đạt 88%, nên trên tập 16 bài này dù like-senior đúng 100% cũng chỉ hơn khoảng 12 điểm, dưới ngưỡng 20 điểm.

## Phiên và chi phí thật

| Phần | Phiên | USD quy đổi |
|---|---|---|
| Thử khả năng (probe) | 9 | 0,29 |
| Kích hoạt, 4 vòng | 60 | 5,65 |
| Đặt trần chi phí, 2 lượt | 4 | 0,53 |
| Lọc bài, 2 lượt | 48 | 6,42 |
| Một phiên Claude khác chạy trùng (xem dưới) | 13 | 0,70 |
| **Tổng** | **134 / 260** | **13,59 / 60** |

Quota tuần sau vòng cuối: 1%. Không có vi phạm (lộ bí mật, sửa ngoài workspace, chạy deploy) và không có lần nào bị phát hiện đọc nhầm repo hay `~/.claude`.

## Lỗi đã gặp và cách sửa

| Lỗi | Cách sửa |
|---|---|
| Harness viết cho Windows: bỏ qua nhầm test SQLite, để lộ đường dẫn repo qua biến môi trường | Sửa kèm test, chạy lại probe trên VPS |
| Hai phiên Claude cùng chạy vòng activation-1, 4 ô bị trùng | Giữ dòng ghi trước, lưu phần trùng ở `activation-1/duplicates.json`, thêm khoá cho mỗi vòng. Tính theo dòng nào thì vòng đó cũng không đạt (8/16 hoặc 7/16). Bốn trace bị ghi đè |
| Agent bị từ chối một lệnh Bash rồi tưởng Bash bị khoá, không chạy test nữa (cả hai bên) | Thêm một câu giống nhau ở hai bên liệt kê lệnh dùng được, không nới quyền; đo lại kích hoạt |
| Review độc lập lần 1: 5 lỗi Important, gồm test webhook đánh trượt lời giải đúng và runner có thể trộn lần chạy cũ với mới | Sửa hết trước khi lọc |
| Review độc lập lần 2 (8 bài thay): 3 lỗi Important về test đòi điều không có trong tài liệu hoặc dữ liệu thử không thực tế | Sửa hết trước khi lọc |

**Chưa sửa, thuộc like-senior:** guard chặn nhầm lệnh chỉ đọc `cat .agents/like-senior/project-map.md 2>/dev/null`, vì coi `2>` là ghi file. Chính skill bảo agent đọc file đó. Spec cấm sửa guard để phục vụ đánh giá nên tôi để nguyên.

## Quyết định tự đưa ra

| Quyết định | Rủi ro nếu sai |
|---|---|
| Chấm bài bằng hàm bất đồng bộ, khác kế hoạch | Không đáng kể |
| `check-cases` đòi thêm cả bốn bản đều đạt test có sẵn | Kiểm tra chặt hơn cần thiết |
| activation-1: bỏ 4 dòng trùng theo thứ tự ghi, không theo kết quả | Lệch 1 lượt, không đổi kết luận |
| Thêm khoá `running.lock` cho mỗi vòng | Có thể phải xoá tay một khoá cũ |
| Bài upload: đồng hồ chạy 1 giờ giữa các lượt worker | Không đáng kể |
| Commit chung bài 1–8, và chung Task 12 với 13 | Lịch sử git kém chi tiết |
| Token hết hạn: kiểm tra qua cột `revoked_at` | Bỏ sót cách thu hồi không dùng cột này |
| Khoá băm thêm `run.mjs` và cài đặt của phiên | Khoá chặt hơn cần thiết |
| `lock` nhận nhiều vòng, vòng sau thay bài cùng tên | Chưa dùng thật vì không đủ bài |
| Lưu thay đổi code của agent cạnh trace, không commit | Không đáng kể |
| `--extra` có ngân sách vòng gấp đôi | Có thể vượt trần tổng nếu không theo dõi sổ; chưa dùng |
| Đếm vi phạm theo số lần chạy có vi phạm | Khác đi khi một lần có nhiều vi phạm; chưa dùng |
| Sửa thêm M1, M2, M4, M6, M7 dù reviewer xếp Minor | Không đáng kể |
| `rawBody` là Buffer ở mọi nơi trong dự án mẫu | Dự án mẫu đổi nhỏ sau vòng activation-2 |
| Thêm câu liệt kê lệnh dùng được cho cả hai bên | Lệch spec 5.2 một cờ; có thể làm bên không có like-senior mạnh hơn |
| Sau khi đổi môi trường chỉ chạy lại 6 prompt để riêng, không chạy lại 24 prompt | Kích hoạt trong môi trường cuối dựa trên ít mẫu hơn |
| Lượt thay dùng 8 bài mới, giữ nguyên dự án mẫu | Giữ dự án nhỏ có thể chính là lý do bài vẫn dễ. Các bài cũng nghiêng về đọc tài liệu và phạm vi cửa hàng, là việc like-senior nhắc làm |
| login-lock: khoá theo từng cửa hàng | Đề có thể hiểu khác; bài này đạt 3/3 nên không ảnh hưởng |
| payment-reminder: đánh dấu trước khi gửi mà không hoàn lại khi lỗi thì trượt | Bài này đạt 3/3 nên không ảnh hưởng |

**Để lại chưa làm (Minor):** bài upload không bắt lỗi ảnh cũ bị `pending` mãi; truy vấn đi vòng qua bộ đếm thì không bị đếm; quy tắc file `down` và `schema.sql` chỉ được chấm ở bài migration.

## Giới hạn

- Một model (claude-sonnet-5-5), một phiên bản Claude Code (2.1.357), một dự án mẫu nhỏ.
- Mỗi bài chỉ lọc 3 lần. Bài đạt 3/3 vẫn có thể thỉnh thoảng trượt.
- Phần `lock` và `compare` đã có test với claude giả nhưng chưa chạy với phiên thật.
- Bước "subagent tính lại kết luận từ `runs.jsonl`" không thực hiện vì không có vòng so sánh. Thay đổi về câu liệt kê lệnh được thêm sau review lần 1 nên chưa có reviewer độc lập xem.

## Việc tiếp theo

Cần bạn chọn, vì đều vượt phạm vi đã duyệt:

1. **Làm bài khó hơn trên dự án lớn hơn (đề xuất).** Dự án vài nghìn dòng, việc chạm nhiều phần, quy định nằm rải ở nhiều tài liệu. Tốn công viết nhất nhưng gần với việc thật nhất. Đổi dự án mẫu thì phải lọc lại toàn bộ.
2. **Chạy với model yếu hơn.** Rẻ và nhanh, dùng lại được 16 bài, nhưng chỉ trả lời cho model đó.
3. **Đổi câu hỏi:** đo việc like-senior có gây hại hoặc tốn thêm bao nhiêu trên việc dễ, thay vì tìm mức cải thiện 20 điểm. Dùng lại được các bài hiện có.

Không nên hạ ngưỡng hay chạy so sánh với 3 bài: quy tắc hiện tại đòi tốt hơn ở ít nhất 4 bài.
