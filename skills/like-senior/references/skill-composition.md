# Phối hợp nhiều skill

## Nạp có chọn lọc

- Chỉ nạp SKILL.md của các skill đã chọn.
- Trong mỗi skill, chỉ đọc reference mà bước hiện tại cần.
- Không đọc lại tài liệu đã có đủ trong ngữ cảnh.

## Giải quyết xung đột

Khi các skill đưa ra hướng dẫn khác nhau, xét theo thứ tự. Dừng ở bước đầu tiên giải quyết được.

1. **System/developer instructions và security policy.** Hướng dẫn nào vi phạm chúng thì bị loại.
2. **Yêu cầu và quyền hạn người dùng đã cấp.** Hướng dẫn vượt quá phạm vi đó thì bị loại.
3. **Quy định hiện hành của repository** (CLAUDE.md, AGENTS.md, CONTRIBUTING, linter, cấu hình). Hướng dẫn khớp quy định của repo thắng.
4. **Đối chiếu docs, code và tests.** Hướng dẫn khớp hành vi thực tế của codebase thắng.
5. **Đánh giá bằng chứng của từng đề xuất.** Đề xuất có nguồn và lý do kiểm chứng được thắng đề xuất chỉ là quan điểm.
6. **Nêu rõ xung đột chưa giải quyết được.** Trình bày hai hướng, bằng chứng của mỗi bên, và hỏi người dùng.

Không tự hợp nhất hướng dẫn mâu thuẫn. Không chọn im lặng một bên khi thiếu bằng chứng.

## Ghi trong báo cáo

Mỗi xung đột: hai hướng dẫn, nguồn (skill nào), bước nào ở trên đã giải quyết nó, hoặc "chưa giải quyết, cần người dùng quyết".
