# Chọn skill

## Bảy tiêu chí

Chấm từng skill ứng viên theo bảy tiêu chí. Loại skill trượt Trust hoặc Security, dù các tiêu chí khác tốt.

| Tiêu chí | Câu hỏi |
|---|---|
| Topic relevance | Skill có đúng chủ đề của task không? |
| Capability | Skill có làm được đúng việc cần làm không, hay chỉ cùng chủ đề? |
| Trust | Nguồn và nội dung có đáng tin không? Skill ngoài chưa duyệt là chưa tin. |
| Compatibility | Có hợp với host này và với stack của dự án không? |
| Maintenance | Có phiên bản và lịch sử cập nhật rõ ràng không? |
| Security | Có script, lệnh mạng hay quyền truy cập nguy hiểm không? |
| Overlap | Có trùng với skill đã chọn không? Trùng thì giữ skill hẹp và đúng hơn. |

## Thứ tự ưu tiên nguồn

1. Skill do host cung cấp.
2. Skill đã cài ở cấp user hoặc repository.
3. Skill trong plugin đã kết nối.
4. Skill ngoài từ nguồn người dùng yêu cầu hoặc nguồn đáng tin cậy, sau khi qua [external-skill-review](external-skill-review.md).

Hai skill ngang nhau: chọn skill ở nguồn ưu tiên cao hơn.

## Giới hạn

- Mặc định chọn 1–3 skill chuyên môn.
- Vượt 3 chỉ khi một dependency rõ ràng đòi thêm chuyên môn; ghi lý do.
- Ví dụ ghép: database → database design + engine cụ thể + performance; bảo mật → security audit + authentication; hạ tầng → architecture + nền tảng deploy; UI → frontend + accessibility.

## Khi không có skill phù hợp

- Nói rõ: "Không có skill chuyên môn phù hợp cho <chủ đề> trong phiên này."
- Không bịa tên skill, không mô tả nội dung của một skill không tồn tại.
- Tiếp tục bằng năng lực chung, và ghi điều đó trong phần Giới hạn của báo cáo.
- Có thể đề xuất một skill ngoài cụ thể để người dùng cân nhắc, nhưng không cài.

## Ghi lại lựa chọn

Báo cáo cuối liệt kê: skill đã chọn, lý do, trạng thái (khả dụng / đã cài / đã kích hoạt), và skill đã cân nhắc nhưng loại.
