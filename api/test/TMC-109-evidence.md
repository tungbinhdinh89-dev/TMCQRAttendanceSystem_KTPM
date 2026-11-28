# TMC-109 / #124 — Chứng cứ và hướng dẫn kiểm tra

Issue: https://github.com/tungbinhdinh89-dev/TMCQRAttendanceSystem_KTPM/issues/124

Chứng cứ đính kèm: [kết quả PostgreSQL](evidence/tmc-109/postgres-results.txt),
[kết quả browser mock](evidence/tmc-109/browser-results.json),
[desktop mock](evidence/tmc-109/desktop-mocked.png),
[mobile mock — QR đã che](evidence/tmc-109/phone-mocked.png).

Revision code đã kiểm chứng: f21cca294afa49e4cce289faf44885e86eb07659.
API build + 35 tests đạt, client build + 7 tests đạt; PostgreSQL integration 1/1 đạt.
Commit bổ sung chứng cứ sau revision này không thay đổi runtime code.

## Thay đổi

HR cấp/thu hồi quyền QR. EMP SELF đã đổi mật khẩu nhận token 60 giây qua POST
`/api/qr/self/token`; GET `/api/qr/self?tokenId=...` chỉ kiểm tra trạng thái.
Trang QR poll 4 giây, dùng đồng hồ monotonic và thời gian server cho đếm ngược.
Token chỉ được tiêu thụ cùng giao dịch ghi công và audit. Retry chính xác tra attempt cũ
trước xác thực token, nên vẫn trả kết quả sau khi token hết hạn.

Không đổi schema; tái sử dụng qr_tokens và qr_redemptions. Payload tĩnh cũ trong DB không
được đọc/phục vụ hoặc chấp nhận; credential ACTIVE cũ vẫn cấp token động. Không xóa công cũ.

## Ma trận chứng cứ

| AC / việc | Hiện thực / kiểm chứng | Kết quả và giới hạn |
| --- | --- | --- |
| AC1 / CV2 | QrService.self yêu cầu EMP SELF, chặn mật khẩu tạm; AuthService kiểm tra tài khoản/nhân viên; QR/account tests | ĐẠT kiểm tra tự động; không thay đổi onboarding |
| AC2 / CV1–3 | Chữ ký Ed25519, strict claims DYNAMIC/iat/exp, TTL 60 giây, token hash và key live checks; qr.test.mjs | ĐẠT unit, không dùng giờ điện thoại |
| AC3 / CV5–6 | Countdown performance.now, status polling 4s, refresh khi hết hạn/USED, abort/epoch khi offline/logout | Build đạt; chứng cứ trình duyệt mock được ghi trong PR |
| AC4 / CV4 | Hai station cùng/khác nhà máy đua token, employee lock + unique redemption; dynamic-qr-postgres.test.mjs | ĐẠT PostgreSQL thực: mỗi kịch bản 1 ALLOW, 1 DENIED, 1 redemption, 1 event |
| AC5 / CV4 | Gây lỗi record và audit trong transaction; thử lại sau rollback | ĐẠT PostgreSQL thực: không còn attempt/redemption/công dở dang |
| AC6 / CV7 | Retry chính xác sau khi nâng đồng hồ server 61 giây; so ID/giờ/số công; payload khác 409 | ĐẠT HTTP + PostgreSQL thực; mô phỏng response thất lạc bằng bỏ kết quả đầu và gửi lại |
| AC7 / CV3,7 | Lượt đầu đến sau hạn QR_EXPIRED; client time selector bị từ chối | ĐẠT PostgreSQL thực + scanner unit/HTTP |
| AC8 / CV8 | Chặn STATIC claims, giữ credential ACTIVE; trạng thái revoke/deactivate kiểm tra live | ĐẠT unit/service; không chạy chuyển dữ liệu trên DB đang dùng |
| AC9 / CV4 | Assignment lọc đúng station.factory_id, thời hạn theo server; missing grant/assignment không consume | ĐẠT PostgreSQL thực snapshot Long An và negative cases; phạm vi history có unit regression |
| AC10 / CV1,9–10 | Swagger/README, hash-only token, không persist raw QR browser, build và regression | ĐẠT kiểm tra tự động và review; chưa kiểm tra iPhone vật lý/tải cao |

## Lệnh kiểm chứng

Từ root:

```powershell
pnpm.cmd --dir api build
node --test api/test/qr.test.mjs api/test/scanner.test.mjs api/test/openapi.test.mjs api/test/attendance-history.test.mjs api/test/employee-account.test.mjs
pnpm.cmd --dir client build
node --test client/test/authorization.test.mjs
```

Kiểm tra PostgreSQL là opt-in, chỉ nhận QR_TEST_DATABASE_URL trỏ localhost:55424,
database `tmc_qr_124_test`. Không đọc DATABASE_URL/.env. Phải dùng container test mới,
không dùng DB tmc-local. Test apply migrations và seed fixture **chỉ trên DB test này**.
Sau khi đặt biến môi trường test riêng:

```powershell
node --test api/test/dynamic-qr-postgres.test.mjs
```

AuthService được stub trong HTTP test PostgreSQL để cô lập scanner; transaction, services,
audit, SQL và ràng buộc PostgreSQL là thực. Nâng đồng hồ server trong test là mô phỏng thời
gian để tránh chờ 60 giây; không phải thay đổi đồng hồ hệ điều hành hay chấp nhận giờ client.
Test mặc định không có biến opt-in sẽ SKIP; SKIP không phải PASS.

## Giới hạn

- Chỉ scanner mô phỏng CLASSROOM_DEMO, không chứng minh qua cổng thật hoặc tích hợp TCS.
- QR ngắn hạn không ngăn hoàn toàn chia sẻ mã ngay khi còn hạn.
- Không giữ payload qua reload; chỉ retry lượt pending trong bộ nhớ với cùng eventId/payload.
- Chưa đo tải/độ trễ hay kiểm tra iPhone vật lý. Không tuyên bố đạt các phần này.
- #123 chỉ được sửa điều kiện cần cho AC9 trong đường ghi công; không hoàn tất audit dữ liệu
  lịch sử hoặc tự sửa công cũ. #123 vẫn mở để nghiệm thu độc lập.
- Merge/main và đóng ticket chờ chủ repo review; không tự nghiệm thu.
