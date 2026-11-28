# TMC-110 / #123 — Phân công đúng nhà máy khi ghi công

Issue: https://github.com/tungbinhdinh89-dev/TMCQRAttendanceSystem_KTPM/issues/123

## Phạm vi và baseline

Nhánh bắt đầu từ `92182ee` (main sau PR #125). Bản sửa truy vấn Scanner đã có từ
`39f5b02`: lọc nhân viên + nhà máy trạm + hiệu lực tại thời điểm server sau khi lấy
khóa nhân viên. Ticket này hoàn tất bảo vệ ở nơi ghi revision, kiểm chứng hồi quy và
công cụ rà soát lịch sử; không tái hiện lại toàn bộ tính năng QR.

Quy tắc chọn xác định của Scanner: `valid_from DESC, id DESC`, sau khi lọc đúng nhà
máy và khoảng hiệu lực `[valid_from, valid_to)`. `access_grants` được kiểm tra riêng;
có grant không cho phép dùng phân công của nhà máy khác. Không có phân công hợp lệ
trả `EMPLOYEE_ASSIGNMENT_REQUIRED`, không ghi công hoặc tiêu thụ token.

`DemoAttendanceRecorder.record` kiểm tra lại assignment thuộc đúng nhân viên/nhà máy
và còn hiệu lực tại `occurredAt` trước khi ghi event/revision. Khóa `FOR SHARE` giữ
snapshot ổn định trong transaction. Mismatch trả 409 `ATTENDANCE_ASSIGNMENT_INVALID`;
caller transaction rollback cả attempt/redemption, không để lượt ALLOW dở dang.

## Rà soát dữ liệu lịch sử (chỉ đọc)

File: `api/scripts/audit-attendance-assignments.sql`. Chọn rõ DB đích rồi chạy bằng
psql hoặc SQL client. File dùng transaction REPEATABLE READ READ ONLY và kết thúc
ROLLBACK; không seed/migrate/update/delete dữ liệu. Không đưa connection string vào
log/chứng cứ. Ví dụ với psql đã cấu hình kết nối an toàn ngoài dòng lệnh:

```sh
psql -X --set ON_ERROR_STOP=1 --file api/scripts/audit-attendance-assignments.sql
```

Báo cáo tách `CURRENT_NON_VOIDED` và `ALL_REVISIONS`, gồm số lượng lệch nhà máy,
nhân viên, hiệu lực, thiếu assignment và khoảng thời gian lỗi nhà máy. Chi tiết chỉ có
reference băm một chiều và thời điểm, không có họ tên/mã nhân viên/HRS/QR. Reference
là pseudonymization, vẫn phải kiểm soát quyền truy cập báo cáo.

Đã chạy chỉ đọc ngày 28/11/2026 trên Docker local `tmc-local` (cổng 5432):
**7 revision được kiểm tra, 3 revision hiện hành bị lệch nhà máy**; không có lệch nhân
viên/hiệu lực hoặc thiếu phân công. Khoảng lỗi: 24/11/2026 14:23:26.900–14:23:51.625,
giờ Việt Nam. Transaction đã ROLLBACK, không sửa dữ liệu. Xem
[báo cáo tổng hợp](evidence/tmc-110/local-audit-summary.json).

## Xử lý dữ liệu cũ

1. Lưu báo cáo chỉ đọc tại revision/môi trường/thời điểm đã xác định; tách công hiện
   hành và revision cũ/voided để đánh giá ảnh hưởng quyền đọc.
2. HR có thẩm quyền đối chiếu phân công thực tế và bằng chứng vào/ra tại thời điểm sự
   kiện. Nếu thiếu/mơ hồ phân công, chuyển trường hợp để đối soát, không tự chọn mới nhất.
3. Đề xuất ticket hiệu chỉnh riêng: giữ revision cũ, tạo revision hiệu chỉnh có lý do,
   actor, audit và kiểm tra version/transaction. Không UPDATE hàng loạt lịch sử tại đây.
4. Sau khi kế hoạch được review, kiểm chứng lại scope HR/SUP/EMP và chạy audit lần nữa.

Không thay quyền role, không chuyển nhân viên/nhà máy, không nối TCS/HRS hoặc tính lương.

## Chứng cứ nghiệm thu

| Việc / AC | Chứng cứ cần đối chiếu | Trạng thái |
| --- | --- | --- |
| CV1 / AC1 | Truy vấn legacy trước PR125 và truy vấn hiện tại trên cùng fixture hai nhà máy | Chờ QA tích hợp |
| CV2–4 / AC2–4 | BD/LA IN/OUT, biên valid_from/valid_to, tương lai/hết hạn, thiếu grant/assignment | Chờ QA tích hợp |
| CV5 / AC5 | Retry cùng event/payload, lỗi revision/audit rollback và bảo vệ recorder | Chờ QA tích hợp |
| CV6 / AC6 | Ma trận role/phạm vi trên lịch sử snapshot | Chờ QA tích hợp |
| CV7–8 / AC7 | SQL chỉ đọc, kết quả DB được chỉ định hoặc CHƯA CHẠY kèm lý do; kế hoạch hiệu chỉnh riêng | Công cụ và hướng dẫn đã có; chưa chạy DB thực |
| AC8 | Build, lệnh kiểm tra, SHA, PR và kết quả từng AC | Coordinator cập nhật khi bàn giao |
