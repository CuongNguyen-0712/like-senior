# like-senior — Thiết kế đóng gói đa host

**Ngày:** 2026-11-26 · **Trạng thái:** đang triển khai theo `PLAN.md` · **Bổ sung cho:** "Meta-Skill & Skill Orchestration Plan v1.0" (`docs/plan-v1.0.md`)

Tài liệu này chỉ quyết định *like-senior được đóng gói và chạy trên nhiều host như thế nào*. Nội dung điều phối (discovery, routing, composition, governance, evaluation) giữ nguyên theo Plan v1.0, trừ các điểm ghi rõ ở mục 7.

Quy ước: **[Bạn chốt]** là điều người dùng đã quyết định; **[Đề xuất]** là lựa chọn của người viết, có thể sửa.

## 1. Mục đích và lý do

like-senior là lớp điều phối: tìm skill đang có, chọn 1–3 skill chuyên môn, phối hợp chúng, kiểm duyệt skill bên ngoài, và buộc kết luận phải có bằng chứng. Nó không chứa kiến thức chuyên ngành.

Một skill thuần không đáp ứng được hai yêu cầu của Plan:

1. **Kích hoạt.** Skill chỉ được nạp khi mô tả khớp yêu cầu; một meta-skill cần có mặt trước mọi task kỹ thuật thì dễ bị bỏ qua.
2. **Thực thi.** Các mức quyền L0–L4 và các điều cấm (đọc `.env`, ghi production) trong skill chỉ là lời dặn.

Cả hai đều giải được bằng hook của host, mà hook chỉ phân phối được qua plugin.

## 2. Mục tiêu, ngoài phạm vi, điều phải tránh

**Mục tiêu**

- Một nguồn logic duy nhất, chạy được trên nhiều host. **[Bạn chốt: đa host]**
- Host có hook: like-senior được nạp sẵn mỗi phiên và có một "sàn" bảo mật được chặn thật.
- Host không có hook: skill vẫn dùng được ở mức hướng dẫn và nói rõ là đang ở mức đó.

**Ngoài phạm vi v1** (giữ theo Plan): MCP server riêng, agent runtime riêng, policy engine riêng, tự cài/tự cập nhật skill ngoài, bước build sinh gói theo host.

**Điều phải tránh** (xảy ra thì coi là thất bại dù vẫn chạy)

- Logic nằm trong lớp bọc host, khiến các host hành xử khác nhau.
- Skill báo "đang được bảo vệ" khi không có hook nào chạy.
- Hook chặn nhầm công việc bình thường đến mức người dùng tắt nó đi.
- Kiến trúc CodeDev bị ghi cứng vào lõi.

## 3. Ràng buộc đã xác minh (2026-11-26)

Theo tài liệu Codex hiện hành:

- Codex quét skill ở `.agents/skills` (repo), `$HOME/.agents/skills` (user), `/etc/codex/skills` (admin).
- `agents/openai.yaml` trong thư mục skill: metadata giao diện, `policy.allow_implicit_invocation`, `dependencies.tools`.
- Codex có plugin (`.codex-plugin/plugin.json`) gói được skill và hook (`hooks/hooks.json` mặc định, hoặc khoá `hooks` trong manifest).
- Hook Codex bật mặc định; có `SessionStart` (stdout hoặc `hookSpecificOutput.additionalContext` thành ngữ cảnh) và `PreToolUse` (chặn bằng `permissionDecision: "deny"` hoặc exit code 2) cho Bash, sửa file, MCP. Công cụ hosted như WebSearch không được phủ. Hook không do admin quản lý phải được người dùng duyệt qua `/hooks` trước khi chạy.

Claude Code/Cowork có cơ chế tương đương (`.claude-plugin/plugin.json`, hook `SessionStart` và `PreToolUse`). Hai host dùng lược đồ hook gần giống nhau, nên chia sẻ được script.

**Chưa xác minh, thuộc Phase 0:** hai manifest có cùng tồn tại ở gốc một repo mà không xung đột hay không; Codex có quyết định kiểu "hỏi người dùng" (`ask`) trong `PreToolUse` hay chỉ `deny`.

**Kết quả Phase 0 theo tài liệu (2026-11-26, chưa thử trên host thật):** hai manifest cùng tồn tại được vì mỗi host chỉ đọc thư mục của mình, với điều kiện không có `hooks/hooks.json` ở gốc; Codex parse `ask` nhưng chưa hỗ trợ, nên guard dùng `deny` cho Codex. Chi tiết và nguồn ở `docs/host-capabilities.md`.

## 4. Các hướng đã cân nhắc

| Hướng | Mô tả | Đánh đổi |
|---|---|---|
| A. Skill thuần | Một thư mục skill, copy vào từng host | Đơn giản nhất; không đảm bảo kích hoạt, chính sách chỉ là lời dặn |
| **B. Lõi skill + lớp bọc mỏng theo host** | Skill là nguồn duy nhất; mỗi host thêm manifest và hook | Phải giữ bảng năng lực theo host và chạy eval từng host |
| C. Sinh gói theo host từ template | Bước build tạo gói riêng cho mỗi host | Tối ưu từng host; cần pipeline, dễ lệch, quá mức v1 |
| D. MCP server làm lớp chung | — | Loại: Plan đặt ngoài phạm vi v1 |

**[Bạn chốt: B.]** Lý do: giữ lớp điều phối độc lập (nguyên tắc 8 của Plan), giải được kích hoạt và thực thi, và sau này vẫn thêm được C lên trên.

## 5. Thiết kế

### 5.1. Bố cục repo

**[Đề xuất]** like-senior là một repo git riêng, không nằm trong CodeDev, vì mục tiêu là dùng lại giữa các dự án. Gốc repo đồng thời là gốc plugin của cả hai host (cả hai đều đòi manifest ở gốc plugin, nên không dùng thư mục `adapters/` như phác thảo ban đầu).

```text
like-senior/
├── .claude-plugin/plugin.json      ← lớp bọc Claude: chỉ khai báo, trỏ tới skills/ và hooks/
├── .codex-plugin/plugin.json       ← lớp bọc Codex: như trên
├── skills/like-senior/             ← LÕI, chuẩn Agent Skills, mọi logic ở đây
│   ├── SKILL.md
│   ├── agents/openai.yaml
│   ├── references/                 ← như Plan mục 4, trừ codedev-project-map.md
│   ├── templates/
│   └── scripts/                    ← validate-skill.mjs, check-references.mjs
├── hooks/
│   ├── claude.hooks.json           ← khai báo hook theo lược đồ từng host
│   ├── codex.hooks.json
│   └── scripts/                    ← dùng chung: session-start.mjs, guard.mjs
├── evals/                          ← kịch bản dương/âm của Plan mục 10
└── docs/                           ← bảng năng lực host, hướng dẫn cài
```

Quy tắc: file trong `.claude-plugin/`, `.codex-plugin/` và `hooks/*.hooks.json` chỉ được khai báo và trỏ đường dẫn. Mọi hành vi nằm trong `skills/like-senior/` hoặc `hooks/scripts/`.

### 5.2. Ba cách cài

| Cách cài | Host | Mức |
|---|---|---|
| Plugin Claude | Claude Code, Cowork | Có hook |
| Plugin Codex | Codex | Có hook (sau khi người dùng duyệt qua `/hooks`) |
| Copy `skills/like-senior/` vào `.agents/skills/` hoặc thư mục skill của host | Host khác | Chỉ hướng dẫn |

**[Đề xuất]** v1 chỉ test đầy đủ Claude và Codex. Host khác dùng cách thứ ba, không cam kết.

### 5.3. Hai mức vận hành và cách skill biết mình ở mức nào

- **Có hook (enforced):** `session-start.mjs` chèn vào ngữ cảnh một đoạn ngắn gồm (a) lời nhắc dùng like-senior cho task kỹ thuật không tầm thường, (b) một dòng đánh dấu, ví dụ `like-senior: hooks=active host=<tên>`.
- **Chỉ hướng dẫn (advisory):** không có dòng đánh dấu.

SKILL.md yêu cầu: nếu không thấy dòng đánh dấu trong phiên, coi như đang ở mức advisory và ghi điều đó trong báo cáo cuối. Skill không bao giờ tự suy ra là đang được bảo vệ.

**[Đề xuất]** Hook lúc mở phiên chỉ chèn đoạn ngắn (dưới khoảng 150 từ), không chèn toàn bộ SKILL.md, để giữ ngân sách ngữ cảnh theo mục 9 của Plan.

### 5.4. Hook chặn: một cái sàn, không phải policy engine

`guard.mjs` chạy ở `PreToolUse`, là script Node không phụ thuộc gói ngoài, đọc một danh sách mẫu cố định. **[Đề xuất]** v1 chỉ phủ hai nhóm:

1. Đọc hoặc in file bí mật: `.env*`, khoá riêng (`*.pem`, `id_rsa*`), file credential quen thuộc.
2. Lệnh phá huỷ hoặc chạm production rõ ràng: xoá đệ quy ngoài thư mục làm việc, `git push --force` lên nhánh chính, `DROP`/`TRUNCATE` qua CLI cơ sở dữ liệu, lệnh deploy production.

Khi khớp: dùng quyết định "hỏi người dùng" nếu host hỗ trợ, ngược lại từ chối kèm lý do và hướng dẫn xin duyệt.

Giới hạn phải ghi rõ trong tài liệu sử dụng: hook không phủ công cụ hosted; danh sách mẫu không thay thế phán đoán L3/L4, phần đó vẫn do `approval-policy.md` trong lõi hướng dẫn. Mọi mẫu trong danh sách phải có test.

### 5.5. Những gì thuộc về dự án dùng like-senior, không thuộc lõi

**[Đề xuất]** Hai thứ sống trong repo của dự án (ví dụ CodeDev), lõi chỉ đọc nếu có:

- `.agents/like-senior/project-map.md`: bảng topic → tài liệu (mục 8 của Plan). Thay cho `references/codedev-project-map.md`.
- `.agents/like-senior/approved-skills.yaml`: registry skill ngoài đã duyệt (mục 6.3 của Plan).

Không có hai file này thì like-senior vẫn chạy, chỉ thiếu bản đồ tài liệu và coi như chưa có skill ngoài nào được duyệt.

### 5.6. Discovery theo host

`references/skill-discovery.md` mô tả cho từng host: nguồn nào cho biết skill *đang khả dụng* trong phiên (danh sách host cung cấp), nguồn nào cho biết skill *đã cài* (các thư mục ở mục 3), và cách *kích hoạt* (công cụ gọi skill của host, hoặc đọc SKILL.md trực tiếp khi host không có công cụ đó). Ba trạng thái này phải được báo cáo tách biệt.

### 5.7. Kiểm thử

- Tự động: `validate-skill.mjs`, `check-references.mjs`, test đơn vị cho `guard.mjs` và `session-start.mjs`.
- **[Đề xuất]** Thủ công có checklist ở v1: 13 kịch bản của Plan mục 10, mỗi kịch bản chạy trên Claude và Codex, ghi kết quả vào `evals/results/<host>-<ngày>.md`. Tự động hoá việc chạy eval là việc của sau v1.

### 5.8. Quyết định bổ sung sau lượt kiểm tra độc lập

Tất cả là **[Đề xuất]**.

- **Vượt qua một lần chặn.** v1 không có cơ chế bỏ qua bên trong agent. Host hỗ trợ "hỏi người dùng" thì người dùng duyệt ngay trong hộp thoại. Host chỉ có `deny` thì người dùng tự chạy lệnh đó ngoài agent; việc tự chạy chính là sự phê duyệt. File mẫu như `.env.example` được loại khỏi danh sách chặn.
- **Cấu hình guard phía dự án.** Guard có danh sách chung cố định trong lõi, và đọc thêm `.agents/like-senior/guard.json` nếu có (nhánh được bảo vệ, lệnh deploy production của dự án). File này chỉ được *thêm* mẫu, không gỡ được mẫu chung. Guard chặn agent sửa mọi file trong `.agents/like-senior/`.
- **Dòng đánh dấu chứng nhận điều gì.** `session-start.mjs` chạy thử guard với một mẫu biết trước; chỉ khi guard trả đúng kết quả mới in `hooks=active`. Nếu guard lỗi khi đang chạy (thiếu Node, script hỏng) thì từ chối lệnh kèm thông báo lỗi rõ ràng, không cho qua im lặng. Nếu dòng đánh dấu không còn trong ngữ cảnh (subagent, sau khi nén ngữ cảnh), skill báo mức advisory.
- **Nếu hai manifest không cùng tồn tại được ở gốc repo.** Chuyển sang hai thư mục plugin mỏng `plugins/claude/` và `plugins/codex/` trỏ về `skills/` và `hooks/scripts/` dùng chung. Nếu host không cho trỏ ra ngoài thư mục plugin thì dùng một script phát hành copy lõi vào từng thư mục; đây là ngoại lệ duy nhất cho quy tắc "không có bước build".
- **Cowork.** v1 cam kết hành vi skill trên Cowork. Việc hook của plugin có chạy trên Cowork hay không được xác minh ở Phase 0; nếu không thì Cowork thuộc mức advisory. Ma trận eval vẫn là Claude Code và Codex.

## 6. Lộ trình điều chỉnh

| Phase | Việc | Sản phẩm |
|---|---|---|
| 0 | Xác minh hai điểm chưa rõ ở mục 3; lập bảng năng lực host; kiểm kê skill và tài liệu hiện có của CodeDev | `docs/host-capabilities.md`, báo cáo discovery |
| 1 | Lõi: SKILL.md, references điều phối, routing, composition, xử lý xung đột | Lõi v0.1 chạy ở mức advisory trên cả hai host |
| 2 | Lớp bọc Claude và Codex, hai hook, dòng đánh dấu | Plugin v0.2 ở mức enforced |
| 3 | Quy trình kiểm duyệt skill ngoài, registry phía dự án | Workflow đánh giá skill ngoài |
| 4 | Validator, kiểm tra tham chiếu, test hook, 13 kịch bản × 2 host | Bộ kiểm thử v0.3 |
| 5 | Chạy thử trên task thật của CodeDev, sửa routing sai, viết tài liệu dùng | v1.0 |

Khác Plan gốc: Phase 2 cũ (discovery và ngữ cảnh) gộp vào Phase 1; Phase 2 mới là lớp bọc host.

## 7. Thay đổi so với Plan v1.0

1. Vị trí: repo riêng có bố cục plugin, thay cho `.agents/skills/like-senior/` trong CodeDev.
2. `codedev-project-map.md` rời khỏi lõi, thành file phía dự án.
3. Thêm thư mục `hooks/` và hai manifest plugin.
4. Tiêu chí nghiệm thu thêm: "skill báo đúng mức enforced/advisory" và "mọi mẫu của guard có test".

Tiêu chí "không cần custom MCP hoặc policy engine" vẫn giữ: guard là một script danh sách mẫu, không phải engine.

## 8. Để lại cho người xây

Câu chữ SKILL.md và references; danh sách mẫu cụ thể của guard; cấu trúc bên trong các script; định dạng file kịch bản eval; nội dung chính xác của hai manifest sau khi Phase 0 xác minh.