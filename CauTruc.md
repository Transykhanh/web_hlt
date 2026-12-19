# Cấu trúc dự án

Website học lập trình trực tuyến, gồm giao diện React, REST API Node.js/Express và MongoDB. Docker Compose chạy các dịch vụ; Nginx phục vụ frontend và chuyển tiếp request API.

## Thư mục và tệp chính

### `frontend/` — Giao diện React + Vite

- `src/pages/`: Các trang theo chức năng: trang chủ, danh sách/chi tiết khóa học, học bài và quiz; trang cá nhân, đơn hàng, khóa học/đánh giá của học viên; dashboard giảng viên; các trang quản trị.
- `src/components/`: Thành phần dùng chung như header/footer, layout học viên/quản trị, đăng ký khóa học, đánh giá và upload ảnh đại diện.
- `src/services/api.js`: Cấu hình kết nối frontend với backend.
- `src/context/`: Context dùng để chia sẻ trạng thái giữa các component.
- `src/assets/`: Hình ảnh và tài nguyên giao diện.
- `src/main.jsx`, `src/index.css`: Khởi tạo ứng dụng và CSS toàn cục.
- `vite.config.js`, `nginx.conf`, `Dockerfile`: Cấu hình Vite, Nginx và container frontend.

### `backend/` — REST API Node.js + Express

- `src/routes/`: Định nghĩa API cho xác thực, khóa học, học tập, ghi danh, đơn hàng, thanh toán, đánh giá, upload và quản trị.
- `src/controllers/`: Xử lý nghiệp vụ cho các API, bao gồm học viên, giảng viên và admin.
- `src/models/`: Schema MongoDB như User, Course, Chapter, Lesson, Enrollment, Order, Payment, Review và Quiz.
- `src/middlewares/`: Xác thực, phân quyền và kiểm tra quyền giảng viên/admin.
- `src/services/`: Các nghiệp vụ dùng chung như email, ghi danh và hồ sơ giảng viên.
- `src/config/`: Kết nối MongoDB, cấu hình Cloudinary.
- `src/scripts/`: Script migration dữ liệu.
- `src/utils/`: Hàm tiện ích dùng chung.
- `server.js`, `src/app.js`: Khởi tạo server và cấu hình Express.
- `Dockerfile`: Đóng gói backend thành container.

### Dữ liệu và triển khai

- `database/`: JSON mẫu cho các collection, tài liệu database, chỉ mục và script import dữ liệu.
- `docker-compose.yml`: Khai báo và kết nối các service frontend, backend, MongoDB.
- `.env` hoặc biến môi trường Docker: Cấu hình kết nối database, JWT, email và Cloudinary; không đưa thông tin bí mật lên Git.

### Tài liệu dự án

- `README.md`: Công nghệ, yêu cầu và hướng dẫn cài đặt/chạy dự án.
- `CauTruc.md`: Tài liệu cấu trúc thư mục.
- `usecase.md`, `usecase.html`: Đặc tả use case.
