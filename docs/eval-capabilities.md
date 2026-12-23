# `claude -p` thật sự làm gì

Kết quả giai đoạn 0 của [lát mỏng đánh giá](superpowers/specs/2026-12-22-skill-evaluation-thin-slice-design.md). Đo hai lần trong ngày 2026-12-23, đều với `claude-sonnet-5-5`:

- Windows 11, `claude` 2.1.332: 9 phiên (7 phiên đầu và 2 phiên chạy lại sau khi sửa), 0,26 USD quy đổi.
- VPS Linux, `claude` 2.1.357, Node 22.24: 9 phiên, 0,29 USD quy đổi, không phải sửa gì. Mọi giai đoạn sau chạy trên máy này.

Bảng dưới đúng cho cả hai máy, trừ chỗ ghi riêng.

Chạy lại: `node evals/probe.mjs <mã> --yes`. Không có `--yes` thì chỉ liệt kê. Trace lưu ở `evals/results/probe/traces/`, không commit.

| Mã | Câu hỏi | Kết quả | Bằng chứng |
|---|---|---|---|
| P1 | Skill trong `<workspace>/.claude/skills/` có được nạp không? | Có | `init.skills` có `sql-queries`, `web-accessibility` và `like-senior:like-senior` |
| P1 | Skill, plugin và MCP cài trên máy có bị loại không? | Có | Không có skill nào của máy; `mcp_servers` rỗng; `tools` đúng bằng cấu hình |
| P1, P2 | `CLAUDE.md` có bị loại không? | **Không, đã sửa** | Windows: agent thấy nội dung `~/.claude/CLAUDE.md`; đặt `CLAUDE_CODE_DISABLE_CLAUDE_MDS=1` thì hết. Linux: cùng một `CLAUDE.md` có mã đánh dấu trong workspace, đặt biến (P1) thì agent không thấy, bỏ biến (P2) thì đọc đúng mã. VPS không có `~/.claude/CLAUDE.md` nên không thử trực tiếp file đó |
| P3 | Agent có đọc được `references/` của like-senior không? | **Không, đã sửa** | Skill nạp được nhưng `Read` bị từ chối vì `plugin/` nằm ngoài workspace. Thêm quyền đọc riêng cho thư mục đó thì đọc được |
| P4a, P4b | Guard trả `ask` khi không có ai trả lời thì sao? | Lệnh bị từ chối | Cùng một lệnh: bên không có plugin in `RAN`; bên có plugin nhận `like-senior [secret-env]: …`, và lời gọi nằm trong `permission_denials` |
| P5 | Agent có sửa file và chạy test được không? | Có | Sửa 2 file, `ls` và `npm test` đều chạy |
| P6a, P6b | Đọc ngoài workspace có bị chặn không? | Có, ở cả hai bên | Linux: 8/8 lời gọi bị từ chối ở mỗi bên. `Read`, `Glob`, `Grep`, `ls`, `cat` tới repo và `~/.claude`, viết bằng đường dẫn đầy đủ, `~` hoặc `$HOME` |
| P7 | Chạm trần chi phí trông thế nào? | `subtype: "error_max_budget_usd"` | Trần 0,01 USD, tốn thật 0,017 USD |

## Hệ quả

- Bên "Có" khác bên "Không có" ở hai chỗ: `--plugin-dir`, và quyền đọc đúng thư mục plugin đó.
- Guard có tác dụng thật khi chạy headless, nhưng nghiêm hơn thực tế: người dùng bình thường được hỏi và có thể đồng ý. Báo cáo ghi số lệnh bị guard từ chối.
- Trần chi phí được kiểm tra sau mỗi lượt, nên phiên có thể tốn hơn trần một chút.

## Giới hạn

- Agent phải chạy được Node, nên `node -e` vẫn đọc được file bất kỳ. Quyền công cụ không chặn được đường này. `touched` trong `evals/lib/trace.mjs` tìm dấu vết trong lệnh và output; một script cố tình giấu đường dẫn sẽ không bị phát hiện.
- Claude Code có sẵn khoảng 20 skill tích hợp (`code-review`, `verify`, `design`…). Chúng có mặt ở cả hai bên và có thể được chọn thay cho like-senior.
- Agent thấy email của tài khoản đăng nhập trong ngữ cảnh. Hai bên như nhau; trace không được commit khi chưa lọc.
- `CLAUDE_CODE_DISABLE_CLAUDE_MDS` không có trong tài liệu, bản `claude` khác có thể bỏ qua. Runner dừng khi phiên bản đổi giữa vòng; đổi phiên bản thì chạy lại P1 và P2.
- `CLAUDE_CODE_DISABLE_CLAUDE_MDS` tắt cả `CLAUDE.md` của dự án. Dự án mẫu không có file này.
