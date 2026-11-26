# Đánh giá skill ngoài: <tên>

## Định danh

Các trường này đi thẳng vào `.agents/like-senior/approved-skills.yaml` khi được duyệt.

```yaml
name: <tên>
source: <github | gitlab | vendor | user>
repository: <owner/repo>
commit: "<SHA đầy đủ>"
license: <SPDX>
version: <phiên bản hoặc "none">
status: <proposed | approved | rejected>
reviewed_at: "<YYYY-MM-DD>"
security_status: <passed | failed | needs-review>
```

## Giấy phép

- File: <LICENSE hoặc "không có">
- Cho phép cách dùng dự định: <có / không / chưa rõ>

## Nội dung SKILL.md

- Kết quả `validate-skill.mjs`: <ok / lỗi>
- Chỉ dẫn vượt phạm vi: <không có / trích nguyên văn>

## Script và dependency

| File | Làm gì | Mạng | Xoá/ghi | Bí mật | Cài gói |
|---|---|---|---|---|---|

## Quyền truy cập

- Mức quyền cao nhất cần: <L0–L4>
- Lý do:

## Tương thích

- Host: <chạy được trên host nào>
- Stack dự án: <hợp / không>
- Trùng với skill đã có: <tên, hoặc "không">

## Kết luận

- Khuyến nghị: <duyệt / từ chối / cần thêm thông tin>
- Bước dừng (nếu có): <bước số mấy trong external-skill-review và lý do>
- Phê duyệt của người dùng: <nguyên văn, ngày giờ, hoặc "chưa có">
