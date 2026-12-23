---
name: sql-queries
description: "Viết, sửa và tối ưu truy vấn SQL. Dùng khi một truy vấn chậm, khi thêm hoặc đổi truy vấn trong code, khi chọn index, hoặc khi cần ghép giá trị do người dùng nhập vào câu SQL."
---

# Truy vấn SQL

## Tìm nguyên nhân trước

1. Đếm số câu truy vấn cho một thao tác của người dùng. Số câu tăng theo số dòng dữ liệu nghĩa là có truy vấn nằm trong vòng lặp.
2. Xem kế hoạch thực thi (`EXPLAIN`, `EXPLAIN QUERY PLAN`) của câu chậm nhất.
3. Đo trên lượng dữ liệu gần với thật. Mười dòng không cho thấy gì.

## Truy vấn trong vòng lặp

Lấy dữ liệu con cho cả danh sách bằng một câu rồi ghép trong bộ nhớ:

```sql
SELECT * FROM comments WHERE post_id IN (?, ?, ?) ORDER BY post_id, position
```

- Danh sách rỗng: bỏ qua câu truy vấn, đừng sinh ra `IN ()`.
- Danh sách rất dài: chia lô, vì mỗi engine có giới hạn số tham số.
- `JOIN` cũng được, nhưng dòng cha bị lặp lại và cha không có con cần `LEFT JOIN`.
- Giữ nguyên thứ tự kết quả như trước khi sửa.

Khi tìm thấy một chỗ như vậy, tìm các chỗ khác đọc cùng dữ liệu theo cùng cách.

## Giá trị từ bên ngoài

- Luôn truyền giá trị bằng tham số, không nối chuỗi.
- Tham số chỉ thay được **giá trị**. Tên cột, tên bảng, `ASC`/`DESC` phải chọn từ một danh sách cho phép viết sẵn trong code.
- Với `LIKE`, đặt ký tự `%` vào giá trị tham số, không đặt vào câu SQL.

## Điều kiện lọc

- Bảng dùng chung cho nhiều khách hàng hoặc tổ chức: mọi câu đọc và ghi đều phải lọc theo chủ sở hữu.
- So sánh với `NULL` bằng `IS NULL`, không bằng `=`.

## Index

- Index theo cột dùng trong `WHERE`, rồi tới cột dùng để sắp xếp.
- Index làm chậm ghi. Chỉ thêm khi có truy vấn cần tới.

## Kiểm tra

- Kết quả trước và sau khi sửa giống nhau, kể cả danh sách rỗng, dòng không có con và giá trị trùng ở cột sắp xếp.
- Số câu truy vấn không còn phụ thuộc số dòng.
