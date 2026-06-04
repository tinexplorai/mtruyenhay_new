# 📖 mtruyenhay - Đọc Truyện Online

Clone full-stack của [mtruyenhay.com](https://mtruyenhay.com) - trang đọc truyện online tiếng Việt.

## 🏗️ Kiến trúc

| Layer | Công nghệ |
|-------|-----------|
| **Frontend** | React 18 + Vite + TailwindCSS + React Router |
| **Backend** | Node.js + Express + MongoDB (Mongoose) |
| **Auth** | JWT (JSON Web Token) |
| **Deployment** | Docker Compose hoặc chạy trực tiếp |

## 📁 Cấu trúc thư mục

```
mtruyenhay/
├── backend/
│   ├── config/db.js          # Kết nối MongoDB
│   ├── middleware/             # Auth, Admin, Error handler
│   ├── models/                # Mongoose models (User, Story, Chapter, Category, Follow, ReadingHistory)
│   ├── routes/                # API routes (auth, stories, chapters, categories, user, search, stats)
│   ├── utils/helpers.js       # Pagination, error handling
│   ├── seed.js                # Seed data (12 truyện mẫu + 14 thể loại)
│   └── server.js              # Express entry point
├── frontend/
│   ├── src/
│   │   ├── components/        # Header, Footer, StoryCard, Pagination, HeroBanner, etc.
│   │   ├── context/           # AuthContext, ThemeContext (dark mode)
│   │   ├── hooks/             # useDebounce, useLocalStorage, useFollow
│   │   ├── pages/             # Home, StoryList, StoryDetail, ChapterRead, SearchPage, etc.
│   │   ├── services/api.js   # Axios API client
│   │   └── index.css          # TailwindCSS + custom styles
│   └── vite.config.js         # Vite + proxy /api → backend
└── docker-compose.yml         # MongoDB + Backend + Frontend
```

## 🚀 Cách chạy

### Yêu cầu
- **Node.js** >= 18
- **MongoDB** >= 6 (hoặc dùng Docker)

---

### Cách 1: Chạy trực tiếp (Development)

**1. Khởi động MongoDB** (cách nào đó bạn đã có, ví dụ: local hoặc Docker)

```bash
# Dùng Docker nhanh cho MongoDB:
docker run -d --name mtruyenhay-mongo -p 27017:27017 mongo:7
```

**2. Backend**

```bash
cd backend

# Cấu hình .env (đã có sẵn file .env mặc định)
# Sửa MONGODB_URI nếu MongoDB chạy ở chỗ khác
cp .env .env     # đã có sẵn, chỉ cần sửa nếu cần

# Cài dependencies
npm install

# Seed dữ liệu mẫu (chạy 1 lần)
npm run seed

# Chạy backend
npm run dev
```

Backend chạy ở `http://localhost:5000`

**3. Frontend**

```bash
cd frontend

# Cài dependencies
npm install

# Chạy frontend (dev mode, auto-proxy /api → localhost:5000)
npm run dev
```

Frontend chạy ở `http://localhost:5173`

**4. Mở trình duyệt:** `http://localhost:5173`

---

### Cách 2: Docker Compose (Production-like)

```bash
# Chạy tất cả (MongoDB + Backend + Frontend)
docker-compose up -d

# Seed dữ liệu (chạy 1 lần sau khi docker lên)
docker-compose exec backend npm run seed
```

- Frontend: `http://localhost`
- Backend API: `http://localhost:5000`
- MongoDB: `localhost:27017`

---

## 🔑 Tài khoản mặc định

Sau khi seed data:

| Tài khoản | Mật khẩu | Vai trò |
|-----------|----------|---------|
| admin@mtruyenhay.com | admin123456 | Admin |

Bạn cũng có thể đăng ký tài khoản mới tại trang Đăng ký.

---

## ✨ Tính năng

### Đọc truyện
- 📚 Trang chủ: Truyện mới cập nhật + Truyện đề cử
- 🔍 Tìm kiếm theo tên, tác giả
- 📖 Danh sách truyện với bộ lọc (thể loại, tình trạng, sắp xếp)
- 📝 Đọc chương với điều chỉnh font size + dark mode
- ⬅️➡️ Chuyển chương trước/sau
- 📋 Danh sách chương trên trang đọc

### Thể loại
- 14 thể loại: Ngôn Tình, Tiểu Thuyết, Truyện Teen, Đô Thị, Khoa Huyễn, Huyền Huyễn, Võ Hiệp, Lịch Sử, Quân Sự, Trinh Thám, Kinh Dị, Cổ Đại, Đồng Nhân, Khác

### Người dùng
- Đăng ký / Đăng nhập (JWT)
- Theo dõi truyện (bookmark)
- Lịch sử đọc
- Dark mode

### Quản trị (Admin)
- CRUD truyện, chương, thể loại
- Dashboard thống kê
- API: `/api/stats`

### API Endpoints

| Method | Endpoint | Mô tả |
|--------|----------|-------|
| POST | `/api/auth/register` | Đăng ký |
| POST | `/api/auth/login` | Đăng nhập |
| GET | `/api/auth/me` | Thông tin user hiện tại |
| GET | `/api/stories` | Danh sách truyện (filter, sort, pagination) |
| GET | `/api/stories/featured` | Truyện đề cử |
| GET | `/api/stories/recently-updated` | Truyện mới cập nhật |
| GET | `/api/stories/:slug` | Chi tiết truyện |
| POST/PUT/DELETE | `/api/stories` | CRUD truyện (Admin) |
| GET | `/api/stories/:slug/chapters` | Danh sách chương |
| GET | `/api/stories/:slug/:chapterSlug` | Đọc chương |
| POST/PUT/DELETE | `/api/stories/:slug/chapters` | CRUD chương (Admin) |
| GET | `/api/categories` | Danh sách thể loại |
| GET | `/api/categories/:slug` | Truyện theo thể loại |
| GET | `/api/search?q=` | Tìm kiếm |
| GET/POST/DELETE | `/api/user/follows` | Theo dõi truyện |
| GET/POST/DELETE | `/api/user/history` | Lịch sử đọc |
| GET | `/api/stats` | Thống kê (Admin) |

---

## 🛠️ Tuỳ chỉnh

### Biến môi trường Backend (.env)

```
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://localhost:27017/mtruyenhay
JWT_SECRET=your-secret-key-change-in-production
JWT_EXPIRE=7d
CLIENT_URL=http://localhost:5173
```

### Thay đổi màu sắc

Sửa `frontend/tailwind.config.js` → phần `colors.primary` và `colors.dark`.

---

## 📦 Dữ liệu mẫu

Seed script tạo sẵn:
- **14 thể loại** truyện
- **12 truyện** mẫu (mỗi truyện 10-30 chương)
- **1 admin** account

```bash
cd backend && npm run seed
```

---

## 🔒 Bảo mật

- JWT authentication
- bcrypt password hashing (salt rounds: 12)
- Helmet.js security headers
- express-mongo-sanitize (NoSQL injection prevention)
- XSS sanitization middleware
- Rate limiting (500 requests / 15 minutes)

---

## 📄 License

MIT