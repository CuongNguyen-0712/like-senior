# Thiết lập phía dự án

like-senior đọc ba file tuỳ chọn trong thư mục `.agents/like-senior/` ở gốc repo của dự án. Guard tìm `guard.json` từ thư mục hiện tại của agent đi lên, dừng ở thư mục có `.git`. Không có file nào thì like-senior vẫn chạy: không có bản đồ tài liệu, chưa có skill ngoài nào được duyệt, guard chỉ dùng mẫu chung.

Guard chặn agent ghi vào thư mục này (`self-protect`). Người dùng tự sửa các file này.

## `project-map.md`

Bảng markdown hai cột `Topic | Tài liệu`. Mỗi ô tài liệu là một hoặc nhiều đường dẫn tương đối từ gốc repo, ngăn bằng dấu phẩy. Agent xác minh đường dẫn tồn tại trước khi đọc; chỉ ghi đường dẫn đã có thật.

```markdown
| Topic | Tài liệu |
|---|---|
| Architecture | README.md, docs/architecture.md |
| Authentication | docs/auth.md |
| Database | db/README.md, db/migrations/ |
| API | docs/api-conventions.md |
| Performance | docs/performance-plan.md |
| Background jobs | docs/queue-execution-plan.md |
```

## `approved-skills.yaml`

Danh sách skill ngoài đã qua kiểm duyệt. Mỗi mục có đủ chín khoá. Agent chỉ đề xuất mục mới; người dùng thêm vào file.

```yaml
- name: postgres-specialist
  source: github
  repository: owner/repository
  commit: "3f2a9c1e5b7d4e8a9c217d4e5f6a8b90c1d2e3f4"
  license: MIT
  version: 1.0.0
  status: approved
  reviewed_at: "2026-11-26"
  security_status: passed
```

| Khoá | Giá trị |
|---|---|
| `name` | Tên thư mục skill |
| `source` | `github`, `gitlab`, `vendor`, `user` |
| `repository` | `owner/repo` hoặc URL |
| `commit` | SHA đầy đủ đã ghim |
| `license` | Mã SPDX |
| `version` | Phiên bản phát hành, hoặc `none` |
| `status` | `approved`, `rejected`, `deprecated` |
| `reviewed_at` | Ngày duyệt `YYYY-MM-DD` |
| `security_status` | `passed`, `failed`, `needs-review` |

File rỗng hoặc `[]` nghĩa là chưa có skill ngoài nào được duyệt.

## `guard.json`

Thêm mẫu cho guard. Mọi khoá đều tuỳ chọn. File chỉ thêm được mẫu; không có cách gỡ mẫu chung.

```json
{
  "protectedBranches": ["release", "production"],
  "productionCommands": ["vercel --prod", "npm run deploy:prod"],
  "extraSecretPaths": ["secrets/*.json", "config/**/*.key.txt"]
}
```

| Khoá | Kiểu | Tạo mẫu | Bắt |
|---|---|---|---|
| `protectedBranches` | mảng chuỗi | `project-force-push` | Force push vào các nhánh này |
| `productionCommands` | mảng chuỗi | `project-prod-command` | Lệnh chứa chuỗi này (khoảng trắng được chuẩn hoá) |
| `extraSecretPaths` | mảng glob | `project-secret-path` | Đường dẫn khớp glob; `*` là một cấp thư mục, `**` là mọi cấp |

File hỏng (JSON sai, sai kiểu, khoá lạ như `disable`) làm guard từ chối mọi lời gọi công cụ, với thông báo nêu `.agents/like-senior/guard.json`. Sửa file rồi thử lại.
