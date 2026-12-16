# TMC Access — Hệ thống chấm công & kiểm soát ra vào bằng QR

TMC Access là hệ thống chấm công và quản lý ra vào bằng mã QR dành cho môi trường nhà máy. Nhân viên sử dụng QR cá nhân khi vào, ra; bộ phận bảo vệ quét mã tại cổng, còn nhân sự và người quản lý theo dõi dữ liệu chấm công trong phạm vi được phân quyền.

Dự án sử dụng **React 19, Vite và Tailwind CSS 4** cho giao diện, **NestJS, TypeORM và PostgreSQL** cho phía máy chủ. Mã nguồn được tổ chức theo kiến trúc Modular Monolith, gồm sáu mô-đun: IAM, EQR, GATE, ATT, RPT và CFG.

## Tính năng đã triển khai

- **Quản lý tài khoản và phân quyền:** hỗ trợ đăng nhập, đăng xuất và đổi mật khẩu tạm trong lần sử dụng đầu tiên. Máy chủ kiểm tra quyền thao tác lẫn phạm vi dữ liệu của từng tài khoản; các hoạt động quan trọng được lưu vào nhật ký kiểm toán và lọc thông tin nhạy cảm.
- **Quản lý nhân viên và mã QR:** nhân sự có thể tạo hồ sơ, nhập danh sách từ CSV, phân công tổ chức, cấp tài khoản và quyền ra vào nhà máy. QR được ký bằng Ed25519, có hiệu lực **60 giây** và chỉ dùng thành công **một lần**. Việc cấp hoặc thu hồi quyền QR đều cần ghi rõ lý do.
- **Quét QR tại cổng:** bảo vệ chọn trạm vào hoặc ra, sau đó quét mã bằng camera hoặc tải ảnh QR. Hệ thống kiểm tra tính hợp lệ của mã và quyền vào nhà máy, chặn quét lặp trong 10 giây, đồng thời lưu lại cả lượt được phép và bị từ chối.
- **Theo dõi chấm công và quản trị:** người dùng tra cứu lịch sử, chi tiết công hoặc số liệu tổng hợp tùy theo vai trò. Quản trị viên có thể quản lý cơ cấu tổ chức, trạm cổng, cấu hình tích hợp và phân quyền.

Phiên bản hiện tại hoạt động ở chế độ **CLASSROOM_DEMO**, ghi nhận chấm công mô phỏng để phục vụ trình diễn và kiểm thử. Kết nối cổng TCS vật lý, xuất lô dữ liệu sang HRS và vận hành Edge/offline chưa được triển khai.

## Vai trò và luồng xử lý

| Vai trò | Nghiệp vụ chính | Trang |
| --- | --- | --- |
| EMP — Nhân viên | Xem QR và lịch sử chấm công của bản thân | `/qr`, `/attendance` |
| HR — Nhân sự | Quản lý hồ sơ, tài khoản, quyền QR và theo dõi công trong phạm vi phụ trách | `/management`, `/attendance` |
| SUP — Giám sát | Theo dõi chấm công của tổ được giao | `/attendance` |
| SEC — Bảo vệ | Quét QR và xem nhật ký cổng tại nhà máy được phân công | `/scanner`, `/gate-history` |
| ADM — Quản trị | Quản lý tổ chức, trạm, tích hợp, phân quyền và nhật ký kiểm toán | `/management`, `/audit` |
| EXE — Điều hành | Xem số liệu tổng hợp theo ngày và nhà máy | `/attendance-summary` |

Mỗi tài khoản chỉ được thao tác và xem dữ liệu trong phạm vi đã cấp. Nhân sự và bảo vệ cũng có thể xem nhật ký kiểm toán nếu được gán quyền `audit:read` phù hợp.

Luồng sử dụng chính bắt đầu từ việc chuẩn bị dữ liệu, sau đó mới đến cấp QR và ghi nhận chấm công:

1. **Chuẩn bị nhân sự:** quản trị viên tạo nhà máy và trạm cổng. Nhân sự thêm hồ sơ, phân công nhân viên rồi cấp tài khoản và quyền sử dụng QR.
2. **Nhân viên nhận mã:** sau khi đăng nhập bằng mật khẩu tạm, nhân viên đổi mật khẩu và đăng nhập lại. Trang QR hiển thị mã động cùng thời gian còn lại, tự làm mới khi mã hết hạn hoặc đã sử dụng.
3. **Quét và ghi công:** bảo vệ chọn trạm rồi quét mã. Hệ thống xác minh QR, kiểm tra quyền ra vào và ghi nhận công theo hướng IN/OUT của trạm. Lượt quét, trạng thái sử dụng mã, dữ liệu công và nhật ký kiểm toán được lưu trong cùng giao dịch. Nếu gửi lại cùng `eventId` và nội dung yêu cầu, hệ thống trả kết quả đã lưu để tránh ghi công trùng.
4. **Theo dõi và thu hồi:** nhân viên xem công cá nhân; nhân sự và giám sát theo dõi trong phạm vi phụ trách; ban điều hành xem số liệu tổng hợp. Khi cần thu hồi QR, nhân sự nhập lý do và xác nhận; các mã chưa dùng sẽ không còn được chấp nhận.

## Setup và chạy dự án

Trước khi bắt đầu, hãy cài **Git, Node.js 22.x từ phiên bản 22.12 và pnpm 10.34.3**, đồng thời mở Docker Desktop ở chế độ Linux containers. Các lệnh bên dưới được chạy tại **thư mục gốc của dự án**. Docker Compose dùng để chạy PostgreSQL; frontend và backend chạy bằng Node.js trên máy.

### 1. Cài đặt và khởi động database

```sh
git clone https://github.com/tungbinhdinh89-dev/TMCQRAttendanceSystem_KTPM.git
cd TMCQRAttendanceSystem_KTPM
npm install --global pnpm@10.34.3
pnpm install --frozen-lockfile
docker compose up -d --wait
docker compose ps
node scripts/setup-local-env.mjs
```

Lệnh `setup-local-env.mjs` tạo hoặc cập nhật địa chỉ kết nối trong `api/.env`, đồng thời giữ lại các cấu hình khác đã có:

```dotenv
DATABASE_URL="postgresql://admin:123456@127.0.0.1:5432/tmc-local"
```

PostgreSQL chạy từ image `postgres:18`, mở tại `127.0.0.1:5432` và lưu dữ liệu trong volume `postgres-data`. Tài khoản trên chỉ dùng cho môi trường local. Nếu terminal đang có biến `DATABASE_URL` từ một lần cấu hình trước, hãy xóa biến đó để ứng dụng đọc kết nối trong `api/.env`.

### 2. Khóa QR, migration và dữ liệu mẫu

Với lần cài đặt đầu tiên, cần tạo khóa Ed25519 để máy chủ ký mã QR. Lệnh dưới đây lưu khóa vào `api/.env` mà không in khóa bí mật ra terminal. Nếu dự án đã có khóa, hãy giữ nguyên khóa đang dùng; khi thiếu cấu hình này, chức năng lấy QR sẽ trả lỗi 503.

```sh
node -e "const fs=require('node:fs'),c=require('node:crypto');const p='api/.env',s=fs.readFileSync(p,'utf8');if(/^\s*(?:export\s+)?QR_(KEY_ID|PRIVATE_KEY_PEM)\s*=/m.test(s))throw Error('Da co cau hinh QR: giu nguyen khoa hien tai.');const k=c.generateKeyPairSync('ed25519').privateKey.export({type:'pkcs8',format:'pem'});fs.appendFileSync(p,'\nQR_KEY_ID=tmc-local-ed25519-v1\nQR_PRIVATE_KEY_PEM='+JSON.stringify(k)+'\n',{mode:0o600});console.log('Da luu khoa QR vao api/.env; khong in private key.');"
```

```sh
node scripts/project.mjs check
node scripts/project.mjs update
node scripts/seed-data.mjs
```

Trong ba lệnh trên, `check` kiểm tra kết nối và trạng thái migration, `update` tạo hoặc cập nhật các bảng theo migration, còn `seed-data` thêm dữ liệu mẫu vào database `tmc-local` trên localhost.

Bộ dữ liệu mẫu gồm hai nhà máy Bình Dương và Long An, bốn trạm IN/OUT cùng sáu tài khoản: **`emp.local`, `hr.local`, `sup.local`, `sec.local`, `adm.local`, `exe.local`**. Mật khẩu mặc định là **`TmcLocal@123456`**; có thể đặt `DEMO_PASSWORD` trước lần seed đầu để dùng mật khẩu khác. Sau khi đăng nhập, dùng tài khoản HR cấp quyền QR cho nhân viên trước khi thử quét.

Giữ `.env` và khóa bí mật ở máy local, không đưa lên Git hoặc tự đổi khóa QR khi database đã có dữ liệu sử dụng. Lệnh `pnpm --dir api seed:demo` dành cho bộ dữ liệu kiểm thử riêng; để chạy demo theo hướng dẫn này, dùng `seed-data.mjs` như trên.

### 3. Chạy ứng dụng

```sh
pnpm dev
# Tương đương: node scripts/project.mjs run
```

Khi ứng dụng khởi động xong, mở **http://localhost:5173/login** để đăng nhập. Đường dẫn cũ `/dang-nhap` vẫn chuyển tiếp đến trang đăng nhập và giữ các tham số đi kèm. Các ô mật khẩu có nút ẩn/hiện để tiện kiểm tra khi nhập. Tài liệu và giao diện thử API nằm tại **http://localhost:3000/api/docs**.

Các danh sách nhân viên, lịch sử công, nhật ký cổng, tổng hợp và audit đều hỗ trợ phân trang với lựa chọn 10, 15, 20, 25, 50 hoặc 100 dòng. Khi đổi số dòng, danh sách quay về trang đầu và giữ nguyên bộ lọc; các nút chuyển trang tạm khóa trong lúc tải dữ liệu.

Giữ terminal mở trong lúc sử dụng và nhấn `Ctrl+C` khi muốn dừng. Nếu vừa sửa mã backend hoặc cấu hình `.env`, hãy dừng rồi chạy lại để ứng dụng build và nạp thay đổi.

### Scripts thường dùng

| Lệnh từ root | Mục đích |
| --- | --- |
| `pnpm dev:client` / `pnpm dev:api` | Chỉ chạy frontend / backend |
| `pnpm db:check` / `pnpm db:update` | Kiểm tra / áp dụng migration |
| `pnpm db:add AddEmployeeEmail` | Sinh migration từ chênh lệch entity/database |
| `pnpm db:add AddEmployeeEmail --empty` | Tạo migration trống |
| `node scripts/seed-data.mjs --dry-run` | Kiểm tra seed trong giao dịch rồi rollback |
| `pnpm --dir client build` / `pnpm --dir api build` | Build frontend / backend |
| `pnpm --dir client preview` | Xem bản frontend đã build |
| `pnpm test:scripts` / `pnpm --dir api test` | Kiểm thử launcher / bộ test API mặc định |

Bạn cũng có thể gọi trực tiếp các script trong thư mục `scripts/`: trên Windows dùng `.\scripts\run.ps1`, `check.ps1`, `update.ps1`, `add.ps1` hoặc `seed-data.ps1`; trên macOS/Linux dùng `bash scripts/<tên>.sh` với cùng tham số.

Để theo dõi hoặc dừng database, dùng các lệnh Compose sau:

```sh
docker compose logs --tail 50 postgres  # Xem log database
docker compose stop                   # Dừng, giữ dữ liệu
docker compose start                  # Chạy lại
docker compose down                   # Gỡ container/network, giữ volume
```

`docker compose down` vẫn giữ dữ liệu trong volume. Chỉ thêm `-v` khi thực sự muốn xóa dữ liệu đó. Các thay đổi cấu trúc database được quản lý bằng migration; dự án không dùng TypeORM synchronize.

### Camera trên điện thoại (tùy chọn)

Để thử quét QR bằng camera Safari, điện thoại và máy tính cần kết nối cùng mạng LAN. Máy tính cần có OpenSSL để tạo chứng chỉ HTTPS local. Chạy lệnh dưới đây và thay IP mẫu bằng địa chỉ của máy tính:

```sh
node scripts/lan-https.mjs --ip 192.168.1.53 --serve-ca
```

Trên iPhone, mở `http://192.168.1.53:5194/tmc-local-ca.cer` để tải và cài hồ sơ chứng chỉ. Sau đó vào **Cài đặt → Cài đặt chung → Giới thiệu → Cài đặt tin cậy chứng nhận**, bật tin cậy đầy đủ cho **TMC Classroom Local CA**.

Cài xong chứng chỉ, dừng terminal đang phục vụ CA rồi chạy lại `pnpm dev`. Trên điện thoại, mở `https://192.168.1.53:5173/scanner`, đăng nhập bằng tài khoản SEC và cho phép truy cập camera.

## Cấu trúc dự án

```text
client/             Web React, các trang theo vai trò và scanner
api/                NestJS, TypeORM, migration và nghiệp vụ
contracts/          Kiểu dữ liệu dùng chung frontend/backend
scripts/            Chạy dự án, setup local, migration, seed và HTTPS
docker-compose.yml  PostgreSQL local
presentation.pdf    Slide thuyết trình và video evidence
```

## Video evidence

Các video dưới đây minh họa những luồng đã triển khai và được tổng hợp trong [slide thuyết trình](presentation.pdf). Video cuối ghi lại quá trình khởi động dự án.

| Nội dung | Video |
| --- | --- |
| Tổng quan tính năng đã triển khai | [Xem video](https://youtu.be/HMmgy7GwdSM) |
| HR tạo nhân viên, cấp tài khoản và QR | [Xem video](https://youtu.be/D0k4asopMd8) |
| EMP đăng nhập, đổi mật khẩu và lấy QR | [Xem video](https://youtu.be/2H682_wbB8k) |
| Scanner quét QR và nhật ký cổng | [Xem video](https://youtu.be/G5yDOQpSvUk) |
| Xem công theo EMP, HR, SUP | [Xem video](https://youtu.be/sgKjD_tDnxg) |
| ADM tra cứu audit hệ thống | [Xem video](https://youtu.be/NWPiyBZJiEg) |
| Chặn truy cập vượt phạm vi | [Xem video](https://youtu.be/403fusrY9OI) |
| HR thu hồi QR nhân viên | [Xem video](https://youtu.be/w8I2xGHtPaE) |
| ADM cấu hình hệ thống | [Xem video](https://youtu.be/Lld6OiB4CoI) |
| **Khởi động dự án** | **[Xem video](https://youtu.be/hAFfvuUhi2w)** |
