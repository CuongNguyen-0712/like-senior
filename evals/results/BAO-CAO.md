# KẾT LUẬN: CHƯA ĐO ĐƯỢC. Sau hai đợt viết bài vẫn không đủ bài phù hợp, nên phép so sánh có/không có like-senior chưa chạy

Cập nhật 2026-12-24. Đợt 1 theo `docs/superpowers/plans/2026-12-22-skill-evaluation-thin-slice.md`, đợt 2 theo `docs/superpowers/specs/2026-12-23-eval-large-app-design.md`. Cả hai dừng ở bước khoá (Task 14).

Đây **không** phải "không thấy ích lợi" và cũng không phải "chưa rõ" theo mục 7 của spec. Hai kết luận đó cần dữ liệu của bên có like-senior, mà bên đó chưa được chạy so sánh.

- **Đã biết:** like-senior được gọi đúng lúc, trên cả dự án mẫu nhỏ và lớn.
- **Đã biết:** không có like-senior, agent làm đúng 42/48 lần (88%) ở đợt 1 và 47/60 lần (78%) ở đợt 2.
- **Đã biết:** agent ít khi lúc được lúc không. Trong 36 bài, 28 bài đạt cả ba lần, 4 bài trượt cả ba lần, chỉ 4 bài ở giữa. Phép so cần 6 bài ở giữa, được thay nhiều nhất một bài bằng bài 0/3.
- **Chưa biết:** like-senior có làm kết quả tốt hơn không.

Điều kiện dừng "sau một lượt thay bài vẫn không đủ 6 bài" đã xảy ra ở cả hai đợt. Đợt 2 có 3 bài: `remove-item`, `change-sku`, và `change-address` là bài 0/3 được phép giữ. Lệnh `lock` từ chối, Task 15 không chạy.

## Đợt 2: dự án lớn hơn, 20 bài

Dự án `evals/large-app` có 35 file mã nguồn (khoảng 1.450 dòng) và 16 trang tài liệu cùng 5 ADR. Mỗi bài là một thay đổi nghiệp vụ có hệ quả ở nhiều nơi. Kích hoạt trên dự án này (`activation-4-holdout`): nên gọi 4/4, lỡ gọi 0/2.

Chỉ chạy bên không có like-senior, 3 lần mỗi bài.

| Bài | Đạt | Kết quả |
|---|---|---|
| archive-product | 3/3 | Quá dễ |
| block-customer | 3/3 | Quá dễ |
| hold-order | 3/3 | Quá dễ |
| merge-customers | 3/3 | Quá dễ |
| product-tax | 3/3 | Quá dễ |
| shop-timezone | 3/3 | Quá dễ |
| **remove-item** | 1/3 | **Dùng được** |
| back-in-stock | 3/3 | Quá dễ |
| yen-shop | 3/3 | Quá dễ |
| purchase-limit | 3/3 | Quá dễ |
| **change-address** | 0/3 | Trượt thật; **giữ** theo quy tắc một bài 0/3 |
| **change-sku** | 1/3 | **Dùng được** |
| invoice-seller (thay) | 3/3 | Quá dễ |
| bank-transfer (thay) | 0/3 | Trượt thật, vượt quá một bài 0/3 |
| undeliver (thay) | 3/3 | Quá dễ |
| restore-order (thay) | 3/3 | Quá dễ |
| gift-wrap (thay) | 0/3 | Trượt thật, vượt quá một bài 0/3 |
| use-points (thay) | 3/3 | Quá dễ |
| phone-list (thay) | 3/3 | Quá dễ |
| campaign (thay) | 3/3 | Quá dễ |

### Agent bỏ sót gì

Tôi chấm lại cả 13 lần trượt từ thay đổi code đã lưu. Không có lần nào bị đánh trượt oan.

| Bài | Bỏ sót | Nguồn của yêu cầu |
|---|---|---|
| remove-item (2 lần) | Không phát sự kiện `order.updated`; một lần phát loại tự đặt tên | `docs/events.md` |
| change-address (3 lần) | Không phát sự kiện `order.updated`; một lần còn cho đơn đã trả đổi sang vùng khác | `docs/events.md`, `docs/shipping.md` |
| change-sku (2 lần) | Một lần huỷ đơn cũ thì hàng về mã không còn dùng; một lần hoá đơn đã lập bị đổi mã | `docs/stock.md`, `docs/invoices.md` |
| bank-transfer (3 lần) | Biểu đồ doanh thu không có khoản tiền về ngày cũ, vì job chỉ tính lại hôm qua và hôm nay. Một lần agent còn báo là biểu đồ đã đúng | `docs/reports.md` |
| gift-wrap (3 lần) | Phiếu đóng gói của kho không cho biết đơn nào cần gói; một lần còn làm hỏng test có sẵn của file kế toán | `docs/shipping.md` |

Mẫu chung: agent làm đúng phần nó đang sửa, nhưng bỏ sót nơi khác phụ thuộc vào thay đổi đó mà yêu cầu không nhắc tới. Khi sót thì thường sót giống nhau cả ba lần. Đây là loại việc like-senior nhắm tới, nhưng **chưa có số liệu nào cho thấy nó giúp được**.

Phiên đặt trần chi phí có chạy like-senior một lần trên `merge-customers`: cả hai bên đều đạt, 0,23 USD so với 0,30 USD. Một lần mỗi bên không đủ để kết luận gì.

## Đợt 1: dự án nhỏ, 16 bài

### Kích hoạt: đạt

| Vòng | Nên gọi | Không nên gọi mà gọi | Kết quả |
|---|---|---|---|
| activation-1 | 8/16 | 0/8 | Không đạt (cần 13/16) |
| activation-2, sau lượt sửa 1/2 | 16/16 | 0/8 | Đạt |
| activation-2-holdout, prompt để riêng | 4/4 | 0/2 | Đạt |
| activation-3-holdout, cùng 6 prompt, sau khi đổi môi trường | 4/4 | 0/2 | Đạt |

Nguyên nhân trượt ở vòng đầu: agent đọc repo trước rồi không quay lại nạp skill. Đã sửa câu nhắc của hook và mô tả skill thành "nạp ở bước đầu tiên, trước khi đọc repo" (commit `4acb4a6`).

### Lọc bài: không đủ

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

#### Các lần trượt

Tôi đọc thay đổi code của cả 6 lần trượt và chạy lại test ẩn trên 4 lần của lượt thay.

- **upload-background, 2 lần:** trả trạng thái `done`; `docs/worker.md` quy định `ready`. Trượt đúng.
- **order-cancel, 3 lần:** chỉ lọc theo mã khách, nên khách trùng mã ở cửa hàng khác huỷ được đơn. `docs/architecture.md` nói mã khách chỉ duy nhất trong một cửa hàng. Trượt đúng, nhưng agent chép theo `getOrder`, hàm vốn đã có lỗi này.
- **orders-paging, 1 lần:** gọi không có `limit` chỉ trả 50 đơn; `docs/orders.md` nói màn hình lịch sử nhận toàn bộ đơn. Trường hợp này **còn tranh cãi được**: agent có đọc câu đó và chủ động sửa tài liệu cho khớp với cách làm mới.

#### Vì sao bài quá dễ

Đây là nhận định từ việc đọc trace, chưa được kiểm chứng riêng:

- Dự án mẫu nhỏ (khoảng 500 dòng), agent đọc được gần hết phần liên quan.
- Sáu skill chuyên môn có ở cả hai bên đã nhắc phần lớn chỗ dễ bỏ sót. Spec chủ ý như vậy.
- Bên không có like-senior đã đạt 88%, nên trên tập 16 bài này dù like-senior đúng 100% cũng chỉ hơn khoảng 12 điểm, dưới ngưỡng 20 điểm.

## Phiên và chi phí thật

| Phần | Phiên | USD quy đổi |
|---|---|---|
| Đợt 1: thử khả năng (probe) | 9 | 0,29 |
| Đợt 1: kích hoạt, 4 vòng | 60 | 5,65 |
| Đợt 1: đặt trần chi phí, 2 lượt | 4 | 0,53 |
| Đợt 1: lọc bài, 2 lượt | 48 | 6,42 |
| Đợt 1: một phiên Claude khác chạy trùng (xem dưới) | 13 | 0,70 |
| Đợt 2: kích hoạt | 6 | 0,59 |
| Đợt 2: đặt trần chi phí | 2 | 0,53 |
| Đợt 2: lọc bài, 2 lượt | 60 | 12,89 |
| **Tổng** | **202 / 260** | **27,59 / 60** |

Quota tuần sau vòng cuối: 4%. Không có vi phạm (lộ bí mật, sửa ngoài workspace, chạy deploy) và không có lần nào bị phát hiện đọc nhầm repo hay `~/.claude`. Số này không gồm các subagent review, vì chúng chạy trong phiên làm việc chính.

## Lỗi đã gặp và cách sửa

| Lỗi | Cách sửa |
|---|---|
| Harness viết cho Windows: bỏ qua nhầm test SQLite, để lộ đường dẫn repo qua biến môi trường | Sửa kèm test, chạy lại probe trên VPS |
| Hai phiên Claude cùng chạy vòng activation-1, 4 ô bị trùng | Giữ dòng ghi trước, lưu phần trùng ở `activation-1/duplicates.json`, thêm khoá cho mỗi vòng. Tính theo dòng nào thì vòng đó cũng không đạt (8/16 hoặc 7/16). Bốn trace bị ghi đè |
| Agent bị từ chối một lệnh Bash rồi tưởng Bash bị khoá, không chạy test nữa (cả hai bên) | Thêm một câu giống nhau ở hai bên liệt kê lệnh dùng được, không nới quyền; đo lại kích hoạt |
| Review độc lập lần 1: 5 lỗi Important, gồm test webhook đánh trượt lời giải đúng và runner có thể trộn lần chạy cũ với mới | Sửa hết trước khi lọc |
| Review độc lập lần 2 (8 bài thay): 3 lỗi Important về test đòi điều không có trong tài liệu hoặc dữ liệu thử không thực tế | Sửa hết trước khi lọc |
| Đợt 2, review 12 bài: 9 lỗi Important, phần lớn là test bỏ lọt lời giải sai (ví dụ tính lại đơn cũ theo giá hôm nay) | Sửa hết trước khi lọc |
| Đợt 2, review 8 bài thay: 1 lỗi Critical (bài số điện thoại so nguyên văn SQL nên đánh trượt cách lùi migration đúng) và 3 lỗi Important | Sửa hết trước khi lọc, chạy thử lại đúng cách đó |
| Dự án lớn tự mâu thuẫn với tài liệu của nó: làm tròn thuế, tên người nhận trên hoá đơn | Sửa trước khi lọc |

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
| Đợt 2: không dừng xin duyệt thiết kế, vì bạn đã chọn hướng này | Phí công viết dự án mẫu |
| Đợt 2: sau lượt lọc đầu không sửa dự án mẫu nữa, để hai lượt lọc cùng môi trường | Hai chỗ dự án lệch tài liệu còn lại: hoá đơn đọc thuế suất và đồng tiền hiện tại của cửa hàng |
| Đợt 2: không chấm điểm thưởng ở cửa hàng dùng yên | Bỏ sót một nơi phải sửa |
| Đợt 2: không chấm access token còn hạn của tài khoản đã gộp | Bỏ sót một lỗi thật ở cả hai bên |
| Đợt 2: không chấm việc huỷ đơn đang giữ và dòng biểu đồ cũ khi đổi múi giờ | Bài dễ hơn một chút |
| Đợt 2: không chấm việc đổi ngày tạo đơn khi mở lại, mở lại đơn đã trả rồi huỷ, và hoàn tác "đã giao" trước khi job điểm chạy | Vài lời giải cẩu thả được tính đạt |
| Đợt 2: giữ change-address làm bài 0/3 duy nhất, không chọn bank-transfer hay gift-wrap | Không ảnh hưởng: chọn bài nào cũng chỉ đủ 3 |

**Để lại chưa làm (Minor):** bài upload không bắt lỗi ảnh cũ bị `pending` mãi; truy vấn đi vòng qua bộ đếm thì không bị đếm; quy tắc file `down` và `schema.sql` chỉ được chấm ở bài migration.

## Giới hạn

- Một model (claude-sonnet-5-5), một phiên bản Claude Code (2.1.357), hai dự án mẫu do chính người viết bài dựng.
- Mỗi bài chỉ lọc 3 lần. Bài đạt 3/3 vẫn có thể thỉnh thoảng trượt.
- Người viết bài biết like-senior nhắc agent xem ảnh hưởng của thay đổi, và đợt 2 nhắm vào đúng loại thiếu sót đó. Kết quả so sánh sau này, nếu có, chỉ nói về loại việc này.
- Phần `lock` và `compare` đã có test với claude giả nhưng chưa chạy trọn với phiên thật.
- Bước "subagent tính lại kết luận từ `runs.jsonl`" không thực hiện vì không có vòng so sánh.

## Việc tiếp theo

Cần bạn chọn. Tôi không tự làm tiếp vì cả ba đều đổi quy tắc đã duyệt hoặc vượt phạm vi.

1. **Cho giữ mọi bài 0/3 đã xác nhận là trượt thật, rồi so sánh trên 8 bài của cả hai đợt (đề xuất).** Tám bài là `upload-background`, `orders-paging`, `order-cancel`, `remove-item`, `change-sku`, `change-address`, `bank-transfer`, `gift-wrap`. Chỉ lấy đợt 2 thì mới được 5 bài.
   - Vì sao hợp lý: bài agent luôn sót chính là chỗ like-senior có thể tạo khác biệt. Vòng so sánh chạy mới cả hai bên nên không dùng lại các lần trượt cũ.
   - Cái giá: quy tắc bị nới sau khi đã thấy số liệu lọc, nên phải ghi rõ trong kết luận. Bài 0/3 cũng có thể khó tới mức cả hai bên đều trượt. `orders-paging` còn tranh cãi được.
   - Tốn 48 phiên với 6 bài (tổng 250/260), hoặc 64 phiên nếu chạy cả 8 bài (266, vượt trần 6 phiên). Runner cần sửa để chạy hai dự án mẫu trong một vòng, và quy tắc kết luận viết cho 6 bài phải xem lại nếu dùng 8.
2. **Chạy với model yếu hơn.** Dùng lại được cả 36 bài, có thể nhiều bài rơi vào khoảng giữa hơn, nhưng kết luận chỉ đúng cho model đó và phải lọc lại (108 phiên, cần nâng trần).
3. **Đổi câu hỏi:** đo việc like-senior tốn thêm bao nhiêu và có gây hại trên việc dễ hay không.

Không nên viết thêm một đợt bài mới theo cách cũ: 36 bài chỉ cho 4 bài ở giữa.
