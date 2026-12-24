# Bước "Kiểm ảnh hưởng" cho like-senior

Trạng thái: đã duyệt ngày 2026-12-24. Kế hoạch: `docs/superpowers/plans/2026-12-24-impact-check.md`.

## Mục đích

Agent sửa đúng chỗ được yêu cầu nhưng bỏ sót hệ quả ở nơi khác, dù tài liệu dự án có ghi. Trong vòng `compare-1`, bên có like-senior không thấy quy định cần thiết ở 11/24 lần, và cả 11 lần đều trượt (xem `evals/results/BAO-CAO.md`).

Ba nguyên nhân thấy trong trace:

1. Agent mở `references/` của like-senior ở 1/24 lần (đếm từ trace của `compare-1`, bên có like-senior), nên quy tắc chỉ nằm ở đó gần như không có tác dụng.
2. Agent chọn tài liệu theo tên việc, không theo dữ liệu bị đổi. Có lần tìm từ tiếng Anh trong tài liệu tiếng Việt.
3. Có lần đã đọc quy định mà vẫn kết luận trái với nó.

## Phạm vi

- **Làm:** thêm một bước kiểm vào `SKILL.md`, sửa các reference cho khớp.
- **Không làm:** hook mới; đổi `description` (ảnh hưởng việc kích hoạt); sửa bộ đánh giá; sửa lỗi guard chặn nhầm `2>/dev/null`.
- **Tránh:** nhắc tới thứ riêng của 6 bài đã đo, như sự kiện, phiếu kho, biểu đồ; bắt việc nhỏ làm thủ tục thừa.

## Các hướng đã cân nhắc

| Hướng | Đánh đổi |
|---|---|
| **A. Kiểm sau khi sửa, trước khi báo xong** | Đã biết chính xác dữ liệu nào đổi; tốn thêm token; agent có thể bỏ qua |
| B. Lập bản đồ ảnh hưởng trước khi sửa | Tránh sửa lại; lúc đó chưa biết hết sẽ đổi gì, nặng với việc nhỏ |
| C. Hook chặn kết thúc khi chưa kiểm | Khó bỏ qua; phức tạp, dễ chặn nhầm, phụ thuộc host |

Người dùng chọn A ngày 2026-12-24.

## Thay đổi

### `SKILL.md`

Giữ 13 bước để bảng trong `orchestration.md` không phải đánh số lại. Bước 12 thành:

> 12. **Kiểm ảnh hưởng, rồi kiểm chứng** bằng test, lệnh hoặc đọc lại kết quả. Làm theo mục "Kiểm ảnh hưởng" bên dưới. Đọc [verification-policy](references/verification-policy.md).

Ngay sau Workflow, thêm mục mới. Nội dung đầy đủ nằm ở đây, không đẩy sang reference:

> ## Kiểm ảnh hưởng
>
> Làm sau khi sửa code và trước khi báo xong, nếu thay đổi làm khác đi dữ liệu được ghi, trạng thái, số tiền hoặc dữ liệu trả ra ngoài. Refactor giữ nguyên hành vi và việc không đụng dữ liệu thì bỏ qua. Task chỉ review thì dùng các bước này để tìm thiếu sót và báo lại, không sửa code. Test có sẵn đạt không thay được bước này, vì test có thể chưa biết chức năng mới.
>
> 1. **Liệt kê** bảng, cột, trạng thái vừa đổi. Tìm trong code những nơi khác đọc, chép lại, tổng hợp hoặc gửi đi các dữ liệu đó; chỉ xét nơi dùng trực tiếp. Không có nơi nào thì ghi một câu và dừng.
> 2. **Mở tài liệu của từng nơi đó.** Bắt đầu từ mục lục hoặc danh sách file tài liệu, chọn theo dữ liệu bị đổi chứ không theo tên việc. Đừng chỉ tìm theo từ khoá: tài liệu có thể dùng từ hoặc ngôn ngữ khác với code. Giới hạn 3–5 tài liệu của lượt đầu không áp dụng ở đây. Dự án không có tài liệu thì nói rõ và chỉ kiểm bằng code.
> 3. **Đối chiếu từng quy định liên quan** với code vừa viết: chỉ ra dòng code đáp ứng, hoặc sửa cho đúng. Đọc code để kết luận, không suy ra từ trí nhớ. Tài liệu lệch với code hiện có thì nêu ra, nói rõ code mới theo bên nào và vì sao.
> 4. **Báo cáo** nơi đã kiểm, và chỗ nào cố ý không làm kèm lý do. Phần cần có để chính thay đổi này đúng quy định thì thuộc phạm vi được giao, kể cả ở module khác: làm luôn, không để lại thành gợi ý. Lỗi có sẵn hoặc việc không do thay đổi này gây ra thì chỉ nêu. Đổi API công khai ngoài yêu cầu, xoá file và thao tác L3/L4 vẫn phải hỏi.

### `references/`

- `documentation-discovery.md`: giới hạn 3–5 tài liệu chỉ cho lượt đầu; dữ liệu bị đổi được tính là một dependency, nên bước 12 được đọc thêm.
- `verification-policy.md`: mục "Trước khi nói xong" nhắc bước này; phần bằng chứng của báo cáo có thêm các nơi đã kiểm.

- `orchestration.md`: đổi tên hàng 12 của bảng cho khớp.
- `approval-policy.md`: sửa ở module khác để chính thay đổi được giao đúng quy định thì không tính là vượt phạm vi. Thêm sau review ngày 2026-12-24 vì câu cũ mâu thuẫn với bước mới.

### Phiên bản

`0.2.0` thành `0.3.0` ở các file manifest của plugin.

## Kiểm tra

- `validate-skill.mjs`, `check-references.mjs` và toàn bộ `npm test` phải đạt.
- Không thêm test so câu chữ của `SKILL.md`: nó không chứng minh agent làm theo.
- Các kiểm tra trên **không cho biết bước mới có hiệu quả hay không**. Muốn biết phải đo bằng bài mới, có duyệt riêng về số phiên. 6 bài của `compare-1` không dùng làm bằng chứng nữa, vì bước này được rút ra từ chính chúng.

## Rủi ro

- Tốn thêm token ở mỗi việc có đổi dữ liệu; chưa biết bao nhiêu.
- Agent có thể làm thêm việc ngoài yêu cầu. Câu "trong phạm vi được giao" để hạn chế điều đó.
- Agent có thể bỏ qua bước. Nếu đo thấy vậy thì xem lại hướng C.

## Để người thực hiện quyết

Câu chữ cụ thể trong các reference, miễn không trái với mục trong `SKILL.md`.
