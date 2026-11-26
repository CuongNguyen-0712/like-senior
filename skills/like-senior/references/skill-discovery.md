# Discovery skill theo host

Mỗi host trả lời ba câu hỏi khác nhau. Báo cáo ba trạng thái tách biệt: **khả dụng**, **đã cài**, **đã kích hoạt**.

Thứ tự ưu tiên nguồn khi chọn: skill do host cung cấp → skill đã cài ở cấp user hoặc repository → skill trong plugin đã kết nối → skill ngoài từ nguồn được yêu cầu hoặc đáng tin cậy. Skill ngoài chưa cài đi qua [external-skill-review](external-skill-review.md).

## Claude Code

- **Khả dụng:** danh sách skill host đưa vào ngữ cảnh phiên (system prompt hoặc thông báo hệ thống liệt kê tên và mô tả).
- **Đã cài:** `~/.claude/skills/<tên>/`, `.claude/skills/<tên>/` trong dự án, và `skills/<tên>/` bên trong plugin đã bật.
- **Kích hoạt:** gọi công cụ `Skill` với tên skill. Chỉ coi là đã kích hoạt khi nội dung SKILL.md đã được trả về trong phiên.

## Cowork

- **Khả dụng:** danh sách skill host đưa vào ngữ cảnh phiên, giống Claude Code.
- **Đã cài:** do plugin hoặc cấu hình của tổ chức cung cấp; thường không xem được thư mục trực tiếp.
- **Kích hoạt:** công cụ gọi skill của host nếu có. Hook của plugin trên Cowork chưa được xác minh, nên mặc định coi là mức advisory.

## Codex

- **Khả dụng:** tên và mô tả skill được Codex đưa vào ngữ cảnh. Skill có `policy.allow_implicit_invocation: false` chỉ chạy khi được gọi bằng `$<tên>`.
- **Đã cài:** `.agents/skills/<tên>/` ở thư mục hiện tại và các thư mục cha tới gốc repo, `$HOME/.agents/skills/<tên>/`, `/etc/codex/skills/<tên>/`, và `skills/` của plugin đã bật.
- **Kích hoạt:** Codex tự nạp khi mô tả khớp, hoặc người dùng gọi `$<tên>`. Có thể đọc SKILL.md trực tiếp; khi đó ghi rõ "đã đọc trực tiếp".

## Host không xác định

- Không đoán danh sách skill khả dụng.
- Nếu biết đường dẫn một skill trên đĩa, đọc SKILL.md của nó trực tiếp và ghi "đọc trực tiếp, host không có cơ chế gọi skill".
- Nói rõ giới hạn trong báo cáo: không xác định được skill khả dụng, chỉ dùng được skill đã đọc.

## Khi skill được nhắc tới nhưng không khả dụng

Báo "skill X không khả dụng trong phiên này", nêu cách người dùng có thể cài hoặc bật, rồi tiếp tục bằng năng lực chung. Không giả lập nội dung của skill đó.
