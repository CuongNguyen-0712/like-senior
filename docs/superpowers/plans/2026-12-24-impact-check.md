# Kiểm ảnh hưởng Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** like-senior bắt agent kiểm hệ quả của thay đổi dữ liệu trước khi báo xong.

**Architecture:** Chỉ sửa văn bản của skill. Quy tắc đầy đủ nằm trong `SKILL.md`; hai reference sửa cho khớp.

**Tech Stack:** Markdown, Node 22 (script kiểm tra có sẵn).

**Spec:** `docs/superpowers/specs/2026-12-24-impact-check-design.md`

## Global Constraints

- Giữ 13 bước; không đổi `description`; không thêm hook; không sửa `evals/`.
- Không nhắc sự kiện, phiếu kho, biểu đồ hay thứ riêng khác của 6 bài đã đo.
- Không chạy phiên model nào: việc đo cần duyệt riêng.
- Làm trên nhánh `impact-check`.

## Review Focus

Thay đổi chỉ có văn bản nên không có test tự động cho các điểm này; reviewer đọc và kết luận.

- Việc nhỏ không đổi dữ liệu: agent phải bỏ qua bước này.
- Dự án không có tài liệu: bước này vẫn làm được bằng code và phải nói rõ là không có tài liệu.
- Quy định đòi thao tác L3/L4: vẫn phải xin duyệt.
- Tài liệu lệch với code: nêu sự lệch, không âm thầm làm theo tài liệu.
- Task chỉ review hoặc đánh giá: không được tự sửa code.

### Task 1: Sửa skill

**Files:** `skills/like-senior/SKILL.md`, `references/{documentation-discovery,verification-policy,orchestration}.md`; `version` trong `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`, `package.json`.

- [ ] **Step 1:** Bước 12 và mục "Kiểm ảnh hưởng" theo đúng thiết kế, cộng một câu cho các trường hợp ở Review Focus.
- [ ] **Step 2:** Sửa reference theo thiết kế; hàng 12 của bảng trong `orchestration.md` đổi tên cho khớp.
- [ ] **Step 3:** Phiên bản `0.2.0` thành `0.3.0`.
- [ ] **Step 4:** Chạy `validate-skill.mjs`, `check-references.mjs`, toàn bộ test. Expected: `ok`, 0 fail.
- [ ] **Step 5:** Commit, cho một reviewer độc lập đọc, sửa lỗi Critical và Important, chạy lại Step 4.
