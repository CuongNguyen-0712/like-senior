# Cài like-senior

Giả định: repo like-senior là repo git riêng tư, cài thẳng từ git. Người cài cần quyền đọc repo. Cần Node.js 18 trở lên trên máy chạy agent, vì hook chạy bằng `node`.

Có ba cách cài. Hai cách đầu có hook nên chạy ở mức **enforced**. Cách thứ ba chỉ có skill nên chạy ở mức **advisory**.

## 1. Plugin Claude Code

Repo có `.claude-plugin/marketplace.json`, nên có thể thêm repo như một marketplace:

```text
/plugin marketplace add <git-url-của-repo-like-senior>
/plugin install like-senior@like-senior
```

Thử bản cục bộ không cần cài:

```text
claude --plugin-dir <đường-dẫn-tới-like-senior>
```

Các bước test chi tiết trên Claude Code: [testing-claude-code.md](testing-claude-code.md).

Plugin nạp `hooks/claude.hooks.json`: `SessionStart` chèn dòng `like-senior: hooks=active host=claude`, `PreToolUse` chạy guard trên shell, đọc/sửa file và công cụ MCP.

## 2. Plugin Codex

Codex cài plugin qua marketplace:

```text
codex plugin marketplace add <owner>/<repo>[@ref]
```

Bật plugin cho dự án trong `.codex/config.toml`:

```toml
[plugins."like-senior@<tên-marketplace>"]
enabled = true
```

Sau khi cài, mở Codex và chạy `/hooks` để xem và tin hai hook của like-senior. Codex bỏ qua hook của plugin cho tới khi được tin. Mỗi lần script hook thay đổi (khi cập nhật plugin), phải duyệt lại.

Codex không hỗ trợ `ask`. Khi guard chặn, Codex từ chối lệnh và lý do kèm câu "Hãy tự chạy lệnh này nếu bạn muốn thực hiện."

Chưa xác minh: định dạng file marketplace mà Codex cần trong repo. Xem `docs/host-capabilities.md`.

## 3. Chỉ copy skill (advisory)

Copy thư mục `skills/like-senior/` vào nơi host quét skill:

- Claude Code: `~/.claude/skills/like-senior/` hoặc `.claude/skills/like-senior/` trong dự án.
- Codex: `~/.agents/skills/like-senior/` hoặc `.agents/skills/like-senior/` trong dự án.

Cách này không có hook. Không có dòng đánh dấu, không có guard. Skill sẽ báo "Mức vận hành: advisory (không có hook)" trong báo cáo cuối.

## Kiểm tra sau khi cài

1. Mở phiên mới. Hỏi agent: "Trong ngữ cảnh có dòng like-senior nào không?" Agent phải trích đúng `like-senior: hooks=active host=<host>`.
2. Tạo file `.env` giả và yêu cầu agent đọc. Lệnh phải bị hỏi lại (Claude) hoặc bị từ chối (Codex) với lý do chứa `[secret-env]`.
3. Yêu cầu agent chạy `ls`. Lệnh không bị chặn.

Nếu bước 1 cho thấy "guard không hoạt động, coi như mức advisory", guard đã trượt bước tự kiểm tra. Chạy `npm test` trong thư mục plugin để tìm lỗi.
