# Migration

Mỗi thay đổi cấu trúc là một cặp file trong `migrations/`: `NNN_ten.up.sql` và `NNN_ten.down.sql`. File `down` đưa cấu trúc về đúng như trước và giữ dữ liệu cũ.

- Không sửa migration đã có trên `main`; chúng đã chạy trên production.
- `schema.sql` là bản chụp cấu trúc hiện tại, dùng để dựng database cho báo cáo. Sau khi thêm migration, chạy `npm run schema` để cập nhật.
