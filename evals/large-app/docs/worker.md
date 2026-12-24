# Việc nền

`enqueue(db, type, payload)` thêm một job. Worker gọi `runPending(ctx)` mỗi giây để chạy các job đang chờ. Mỗi loại job có một handler trong `src/worker.js`. Việc định kỳ khai trong `src/schedule.js`.

Worker có thể chết sau khi handler làm xong một phần, nên một job có thể chạy nhiều hơn một lần. Job lỗi được thử lại tối đa 3 lần. Handler phải chịu được việc này: chạy lại cho ra đúng kết quả như chạy một lần.
