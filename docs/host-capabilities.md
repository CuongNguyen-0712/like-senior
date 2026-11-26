# Năng lực host

Bảng này ghi những gì mỗi host hỗ trợ cho like-senior. Nguồn hiện tại là tài liệu chính thức, đọc ngày 2026-11-26. Ô ghi "chưa thử nghiệm" cần được xác nhận bằng plugin thử trên host thật trước khi gắn tag `v0.2.0`.

## Bảng năng lực

| | Claude Code | Cowork | Codex |
|---|---|---|---|
| Nơi quét skill | `skills/` của plugin, `~/.claude/skills`, `.claude/skills` ([plugins-reference][cc-plugins]) | chưa xác minh | `$CWD/.agents/skills` và thư mục cha tới gốc repo, `$HOME/.agents/skills`, `/etc/codex/skills`, `skills/` của plugin ([build-skills][cx-skills]) |
| Cách biết skill khả dụng | Danh sách skill trong system prompt của phiên ([plugins-reference][cc-plugins]) | chưa xác minh | `name` + `description` trong frontmatter được đưa vào ngữ cảnh ([build-skills][cx-skills]) |
| Cách kích hoạt skill | Công cụ `Skill` hoặc `/<tên>` | chưa xác minh | Ngầm định khi `policy.allow_implicit_invocation: true`, hoặc `$<tên>` ([build-skills][cx-skills]) |
| SessionStart chèn ngữ cảnh | Có: stdout khi exit 0, hoặc `hookSpecificOutput.additionalContext` ([hooks][cc-hooks]) | chưa xác minh | Có: stdout thành developer context, hoặc `hookSpecificOutput.additionalContext` ([hooks][cx-hooks]) |
| PreToolUse chặn | Có: `permissionDecision` allow/deny/ask/defer; exit 2 chặn ([hooks][cc-hooks]) | chưa xác minh | Có: `permissionDecision: "deny"` hoặc exit 2 ([hooks][cx-hooks]) |
| Hỗ trợ `ask` | Có ([hooks][cc-hooks]) | chưa xác minh | Không: `ask` được parse nhưng chưa hỗ trợ, hook bị đánh dấu lỗi và lệnh vẫn chạy ([hooks][cx-hooks]) |
| Công cụ không được phủ | Công cụ hosted (WebFetch, WebSearch); lệnh đọc gián tiếp qua script | chưa xác minh | Công cụ hosted; lệnh đọc gián tiếp qua script |
| Duyệt hook | Không cần | chưa xác minh | Cần: hook của plugin bị bỏ qua tới khi được tin qua `/hooks`; đổi script phải duyệt lại ([hooks][cx-hooks]) |
| Biến gốc plugin | `${CLAUDE_PLUGIN_ROOT}` | chưa xác minh | `${PLUGIN_ROOT}`; Codex cũng đặt `CLAUDE_PLUGIN_ROOT` ([plugins/build][cx-plugins]) |

## Quyết định

- `MANIFESTS_COEXIST`: **yes**, theo tài liệu (chưa thử nghiệm). Hai manifest nằm ở hai thư mục riêng; mỗi host chỉ đọc thư mục của mình. Repo không được có `hooks/hooks.json`, vì cả hai host đều nạp file mặc định đó. Mỗi manifest trỏ tới file hook riêng.
- `CODEX_SUPPORTS_ASK`: **no**, theo tài liệu. Guard trả `deny` cho Codex.
- `COWORK_RUNS_PLUGIN_HOOKS`: **chưa xác minh**. Coi Cowork là mức advisory cho tới khi thử.

## Mẫu stdin của PreToolUse

Mẫu dựng từ tài liệu, chưa chép từ phiên thật. Thay bằng mẫu thật sau khi chạy plugin thử ghi stdin ra file.

Claude Code, lệnh shell ([hooks][cc-hooks]):

```json
{"session_id":"…","transcript_path":"…/t.jsonl","cwd":"D:\\proj","permission_mode":"default",
 "hook_event_name":"PreToolUse","tool_name":"Bash","tool_use_id":"…",
 "tool_input":{"command":"cat .env","description":"…"}}
```

Claude Code, sửa file: `tool_name` là `Write`, `Edit` hoặc `MultiEdit` với `tool_input.file_path`; `NotebookEdit` dùng `tool_input.notebook_path`.

Codex, lệnh shell ([schema][cx-schema]):

```json
{"session_id":"…","transcript_path":null,"cwd":"/proj","hook_event_name":"PreToolUse","model":"…",
 "permission_mode":"default","turn_id":"…","tool_name":"Bash","tool_use_id":"…",
 "tool_input":{"command":"cat .env"}}
```

Codex, sửa file: `tool_name` là `apply_patch`; nội dung patch nằm trong `tool_input.command`. Không có trường đường dẫn riêng. Guard đọc đường dẫn từ các dòng `*** Add File:`, `*** Delete File:`, `*** Update File:`, `*** Move to:`. Định dạng dòng này chưa được xác nhận bằng payload thật.

## Kiểm tra thủ công (Task 8, bước 4)

Chưa chạy. Ghi kết quả từng host ở đây.

| Kiểm tra | Claude Code | Codex |
|---|---|---|
| Agent trích đúng dòng `like-senior: hooks=active host=…` | | |
| Đọc `.env` giả bị hỏi hoặc từ chối với `[secret-env]` | | |
| `ls` không bị chặn | | |
| Skill trần (không plugin) báo mức advisory | | |

[cc-hooks]: https://code.claude.com/docs/en/hooks
[cc-plugins]: https://code.claude.com/docs/en/plugins-reference
[cx-hooks]: https://learn.chatgpt.com/docs/hooks
[cx-skills]: https://learn.chatgpt.com/docs/build-skills
[cx-plugins]: https://developers.openai.com/codex/plugins/build
[cx-schema]: https://github.com/openai/codex/blob/main/codex-rs/hooks/schema/generated/pre-tool-use.command.input.schema.json
