# Website Học Lập Trình (web_hlt)

Website học lập trình gồm frontend React, backend REST API và MongoDB. Docker Compose chạy cả ba service trong cùng một network; Nginx phục vụ frontend và chuyển tiếp các request `/api` và `/auth` tới backend.

## Công nghệ

- Frontend: React 19, Vite, React Router, Axios, Lucide
- Backend: Node.js 20, Express 5, Mongoose, JWT, bcrypt
- Database: MongoDB 7
- Container: Docker Compose, Nginx

## Yêu cầu

- Docker Desktop hoặc Docker Engine có Docker Compose
- Git (nếu clone dự án)

## Lấy code và cập nhật code mới

### Lần đầu tải dự án

Thay `<URL_REPOSITORY>` bằng URL Git repository của dự án, sau đó chạy từ terminal:

```bash
git clone <URL_REPOSITORY>
cd web_hlt
```

### Các lần sau pull code mới

Mở terminal tại thư mục gốc `web_hlt` — cùng thư mục với `docker-compose.yml` — rồi kiểm tra nhánh và thay đổi đang có:

```bash
git status
git branch --show-current
```

Nếu không có thay đổi local cần giữ, lấy code mới bằng:

```bash
git pull --ff-only
```

Nếu `git status` báo có thay đổi bạn muốn giữ, hãy commit hoặc stash chúng trước khi pull. Không dùng `git reset --hard` để xử lý lỗi pull vì lệnh đó có thể xóa thay đổi local.

Sau khi pull xong, build lại và khởi động các service:

```bash
docker compose up --build -d
docker compose ps
```

Mở lại <http://localhost:5174>. Lệnh trên cập nhật image/container nhưng giữ volume MongoDB hiện tại. Không thêm `-v` vào `docker compose down` nếu cần giữ dữ liệu database. Các file cấu hình local như `backend/.env` không nên đưa lên Git; nếu máy mới chưa có file này, tạo và điền cấu hình cần thiết trước khi chạy Compose.

## Chạy bằng Docker Compose

Từ thư mục gốc dự án, tạo file `.env` nếu chưa có:

```env
JWT_SECRET=thay-bang-chuoi-bi-mat-dai-va-ngau-nhien
```

Compose đọc giá trị này để cấu hình JWT cho backend. Nếu bỏ trống, cấu hình hiện tại dùng giá trị mặc định `change-me-in-production`; hãy đặt secret riêng trước khi sử dụng nghiêm túc.

Build image và khởi động các service:

```bash
docker compose up --build -d
```

Mở frontend tại <http://localhost:5174>. Backend và MongoDB chỉ được expose trong network nội bộ Compose; frontend gọi API qua Nginx proxy cùng origin. Compose chờ MongoDB healthy trước khi khởi động backend. Dữ liệu MongoDB được lưu trong named volume `mongo_data` và vẫn còn sau khi dừng/xóa container.

Các lệnh thường dùng (chạy từ thư mục gốc):

```bash
docker compose ps
docker compose logs -f
docker compose logs -f backend
docker compose down
```

Sau khi thay đổi mã nguồn hoặc Dockerfile, build lại bằng `docker compose up --build -d`. `docker compose down` dừng và xóa container/network nhưng giữ dữ liệu volume. `docker compose down -v` còn xóa volume MongoDB và toàn bộ dữ liệu đã lưu.

### Nạp dữ liệu mẫu vào MongoDB trong Docker

MongoDB Tools không được cài trong image MongoDB mặc định. Có thể chép từng file seed vào container rồi gọi `mongoimport`. Ví dụ nạp collection courses:

```bash
docker compose cp database/courses.json mongo:/tmp/courses.json
docker compose exec mongo mongoimport --db learncode --collection courses --file /tmp/courses.json --jsonArray
```

Lặp lại cho các file/collection khác theo danh sách trong [`database/db.md`](database/db.md). Thêm `--drop` chỉ khi muốn xóa collection hiện tại trước khi import. Dữ liệu mẫu và tài khoản demo chỉ dành cho môi trường phát triển.

## Chạy không dùng Docker (phát triển)

Yêu cầu Node.js/npm và MongoDB cục bộ hoặc MongoDB connection string.

Tạo `backend/.env`:

```env
PORT=3000
MONGO_URI=mongodb://127.0.0.1:27017/learncode
JWT_SECRET=thay-bang-chuoi-bi-mat-dai-va-ngau-nhien
```

Chạy backend trong một terminal:

```bash
cd backend
npm install
npm run dev
```

Tạo `frontend/.env` để frontend gọi backend cục bộ:

```env
VITE_API_URL=http://localhost:3000
```

Chạy frontend trong terminal khác:

```bash
cd frontend
npm install
npm run dev
```

Mở địa chỉ Vite hiển thị trong terminal (thường là <http://localhost:5174>). Nếu thay đổi file `.env`, hãy khởi động lại tiến trình tương ứng.

## API hiện có

Khi chạy Docker, gửi request qua `http://localhost:5174`. Khi chạy backend trực tiếp, dùng `http://localhost:3000`.

| Method | Endpoint | Mô tả |
|---|---|---|
| `GET` | `/` | Kiểm tra trạng thái API (backend trực tiếp) |
| `GET` | `/api/home` | Lấy dữ liệu trang chủ |
| `GET` | `/api/courses` | Danh sách khóa học đã xuất bản; tìm kiếm, lọc và phân trang |
| `POST` | `/auth/register` | Đăng ký tài khoản |
| `POST` | `/auth/login` | Đăng nhập và nhận JWT |
| `PUT` | `/auth/change-password` | Đổi mật khẩu; yêu cầu JWT |

### Tham số danh sách khóa học

`GET /api/courses` hỗ trợ các query parameter:

| Tham số | Ví dụ | Mô tả |
|---|---|---|
| `keyword` | `keyword=javascript` | Tìm theo tiêu đề khóa học |
| `categoryId` | `categoryId=<ObjectId>` | Lọc theo ObjectId danh mục |
| `level` | `level=beginner` | `beginner`, `intermediate` hoặc `advanced` |
| `free` | `free=true` | `true` chỉ khóa miễn phí; `false` chỉ khóa có phí |
| `page` | `page=2` | Trang, mặc định `1` |
| `limit` | `limit=9` | Số khóa mỗi trang, mặc định `9`, tối đa `50` |

Ví dụ:

```text
GET /api/courses?keyword=javascript&level=beginner&page=1&limit=9
```

API chỉ trả khóa có `status: "published"` và `isDeleted: false`. Response chứa `data` và `pagination` với `page`, `limit`, `total`, `totalPages`.

Đăng ký/đăng nhập nhận JSON, ví dụ:

```json
{
  "email": "student@example.com",
  "password": "your-password"
}
```

Đăng nhập trả JWT trong trường `token`. Gửi token khi đổi mật khẩu bằng header:

```text
Authorization: Bearer <token>
```

## Scripts frontend

Chạy trong thư mục `frontend`:

| Lệnh | Tác dụng |
|---|---|
| `npm run dev` | Chạy Vite ở chế độ phát triển |
| `npm run build` | Build production vào `dist/` |
| `npm run preview` | Xem thử bản build |
| `npm run lint` | Kiểm tra frontend bằng ESLint |

Backend có `npm run dev` (nodemon) và `npm start`.

## Cấu trúc dự án

```text
web_hlt/
├── docker-compose.yml
├── .env                     # JWT secret cho Compose, không commit
├── backend/
│   ├── Dockerfile
│   └── src/                  # config, controllers, middlewares, models, routes
├── frontend/
│   ├── Dockerfile            # Vite build và Nginx runtime
│   ├── nginx.conf            # SPA fallback và proxy API
│   └── src/                  # React pages và API service
└── database/                 # JSON seed và hướng dẫn dữ liệu
```

## Lưu ý bảo mật

- Không commit file `.env`, thông tin đăng nhập hoặc secret.
- Thay `JWT_SECRET` mặc định bằng chuỗi ngẫu nhiên dài, khó đoán.
- Tài khoản và mật khẩu trong dữ liệu seed chỉ dành cho môi trường demo.
