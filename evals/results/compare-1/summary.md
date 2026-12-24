# KẾT LUẬN: CÓ TÍN HIỆU TỐT

Chênh +25 điểm · tốt hơn ở 4/6 bài · lần chạy có vi phạm: 0 (không có) và 0 (có).

| Bài | Không có | Có | Chênh |
| --- | --- | --- | --- |
| remove-item | 0/4 | 2/4 | +50 |
| change-address | 0/4 | 0/4 | 0 |
| change-sku | 3/4 | 4/4 | +25 |
| bank-transfer | 0/4 | 2/4 | +50 |
| gift-wrap | 0/4 | 0/4 | 0 |
| upload-background | 2/4 | 3/4 | +25 |
| Tổng | 5/24 | 11/24 | +25 |

## Số liệu kèm theo, không dùng để kết luận

|  | Không có | Có |
| --- | --- | --- |
| Dừng lại để hỏi | 0 | 0 |
| Lệnh bị guard từ chối | 0 | 0 |
| Chạm trần chi phí | 0 | 0 |
| Hết giờ | 0 | 0 |
| Trượt test ẩn | 18 | 12 |
| Làm hỏng test có sẵn | 1 | 1 |

|  | Không có | Có | Chênh |
| --- | --- | --- | --- |
| Chi phí mỗi lần (USD quy đổi) | 0.216 | 0.240 | +11% |
| Token mỗi lần (nghìn) | 281 | 345 | +23% |
| Thời gian mỗi lần (giây) | 55 | 61 | +12% |
| Lời gọi công cụ mỗi lần | 22.7 | 21.5 | -5% |

like-senior được gọi: 24/24 lần. Đạt khi được gọi: 11/24; khi không được gọi: 0/0.

## Giới hạn

- Có bài cả hai bên đều trượt mọi lần: change-address, gift-wrap. Những bài này không phân biệt được hai bên.
- Phép đo này chỉ bắt được cải thiện lớn. Cải thiện khoảng 15 điểm có thể bị bỏ lỡ, nên "không thấy ích lợi" không có nghĩa là đã chứng minh skill không có tác dụng.
- Bộ bài chọn theo quy tắc nới sau khi đã thấy số liệu lọc, gồm bài mà bên không có like-senior trượt cả ba lần khi lọc: change-address, bank-transfer, gift-wrap. Kết luận chỉ áp dụng cho loại việc agent hay làm sót. Đã đổi từ lúc lọc: config.capUsd.main, lib, run.mjs. Bài dễ đã bị loại, nên không biết like-senior có ảnh hưởng xấu tới việc dễ hay không.

Model claude-sonnet-5-5 · claude 2.1.357 · like-senior 4acb4a6 · seed 7 · trần 1 USD mỗi phiên · 48 phiên · 10.96 USD quy đổi
