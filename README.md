# 📚 Book Corner — Website Cửa hàng Sách

Website bán sách online xây dựng bằng **Flask (Python) + SQLite**, gồm giao diện
khách hàng (trang chủ, sản phẩm, liên hệ, đăng ký/đăng nhập) và một khu vực
**quản trị (Admin Dashboard)** riêng biệt để quản lý toàn bộ dữ liệu cửa hàng.

---

## 1. Công nghệ sử dụng

| Thành phần       | Công nghệ                                             |
|------------------|--------------------------------------------------------|
| Backend          | Python 3.12, Flask 3.0                                 |
| Cơ sở dữ liệu    | SQLite (`bookshop.db`)                                 |
| Frontend         | HTML/Jinja2, CSS thuần, JavaScript thuần (không framework) |
| Xác thực         | Flask session (cookie), mật khẩu băm bằng `werkzeug.security` |
| Font chữ         | Be Vietnam Pro (Google Fonts)                           |

Không dùng ORM (SQLAlchemy) — toàn bộ truy vấn là SQL thuần qua module
[`db.py`](db.py) để dễ đọc, dễ chỉnh sửa cho mục đích học tập/đồ án.

---

## 2. Cấu trúc thư mục

```
Bookshop/
├── app.py                 # App Flask chính — route khách hàng + API công khai
├── admin.py                # Blueprint /admin — route + API quản trị
├── db.py                   # Kết nối SQLite, khởi tạo & seed dữ liệu, lệnh CLI
├── utils.py                 # Hàm/regex dùng chung (validate email, số điện thoại)
├── schema.sql               # Lược đồ CSDL (users, categories, books, feedback)
├── requirements.txt          # Flask==3.0.3
├── bookshop.db               # File CSDL SQLite (tự tạo khi chạy lần đầu)
├── data/
│   └── books.json            # Dữ liệu mẫu: danh mục + sách để nạp lúc khởi tạo
├── static/
│   ├── css/
│   │   ├── style.css          # Giao diện khách hàng (Navy + Gold theo logo)
│   │   └── admin.css           # Giao diện khu vực quản trị (sidebar riêng)
│   ├── js/
│   │   ├── main.js             # Tương tác trang khách hàng (giỏ hàng, form, slider…)
│   │   └── admin.js             # Tương tác trang quản trị (CRUD, modal, phân trang…)
│   └── images/                  # Logo + ảnh bìa sách
└── templates/
    ├── base.html                 # Khung layout khách hàng (header/footer/nav)
    ├── index.html, products.html, contact.html
    ├── register.html, login.html  # Đăng ký / đăng nhập khách hàng
    └── admin/
        ├── layout.html            # Khung sidebar quản trị (không dùng navbar khách hàng)
        ├── login.html               # Đăng nhập quản trị (trang độc lập)
        ├── dashboard.html            # Tổng quan số liệu
        ├── books.html                 # Quản lý sách
        ├── categories.html             # Quản lý danh mục
        ├── users.html                   # Quản lý người dùng
        └── feedback.html                 # Quản lý phản hồi/liên hệ
```

---

## 3. Cài đặt & chạy dự án

```bash
# 1. Cài thư viện
pip install -r requirements.txt

# 2. Chạy ứng dụng (tự tạo bookshop.db + nạp dữ liệu mẫu nếu chưa có)
python app.py
# hoặc: flask --app app run --debug
```

Mặc định Flask chạy ở **http://127.0.0.1:5000**.

- Trang khách hàng: <http://127.0.0.1:5000/>
- Trang quản trị: <http://127.0.0.1:5000/admin/login>

### Lệnh CLI hữu ích

```bash
# Khởi tạo lại toàn bộ CSDL (XOÁ dữ liệu cũ) + nạp lại dữ liệu mẫu + tài khoản admin mặc định
flask --app app init-db

# Tạo tài khoản quản trị mới, hoặc nâng quyền admin cho một tài khoản đã tồn tại
flask --app app create-admin <email> <mật_khẩu> [--name "Tên hiển thị"]
```

---

## 4. Tài khoản quản trị mặc định

Được tự động tạo khi CSDL khởi tạo lần đầu:

```
Email:    admin@bookcorner.vn
Mật khẩu: Admin@123456
```

> ⚠️ Đây là tài khoản demo — hãy đổi mật khẩu hoặc tạo tài khoản admin khác
> bằng lệnh `flask --app app create-admin` trước khi dùng cho môi trường thật.

Tài khoản khách hàng **không** có sẵn — người dùng tự đăng ký tại `/register`.

---

## 5. Tính năng

### 5.1 Giao diện khách hàng

- Trang chủ, danh sách sản phẩm (tìm kiếm, lọc theo danh mục, phân trang), trang liên hệ.
- Xem chi tiết sách, giỏ hàng lưu ở `localStorage` (chưa có thanh toán/đặt hàng thật).
- Gửi phản hồi/liên hệ (lưu vào bảng `feedback`).
- **Đăng ký tài khoản** (`/register`) và **đăng nhập** (`/login`) bằng email + mật khẩu
  (mật khẩu được băm, không lưu dạng thô). Sau khi đăng nhập, header hiển thị
  tên người dùng và nút đăng xuất.

### 5.2 Khu vực quản trị — `/admin`

Sidebar riêng biệt, **không dùng chung navbar khách hàng**, chỉ tài khoản có
`is_admin = 1` mới truy cập được (kiểm tra qua session ở mọi request, cả trang
lẫn API).

| Trang                | Chức năng |
|-----------------------|-----------|
| **Tổng quan** (`/admin`) | Số liệu: tổng số sách, sách hết hàng, danh mục, người dùng, phản hồi mới + danh sách người dùng/phản hồi gần đây |
| **Quản lý sách** (`/admin/books`) | Tìm kiếm, lọc theo danh mục, thêm/sửa/xoá sách (modal), phân trang |
| **Quản lý danh mục** (`/admin/categories`) | Thêm/sửa/xoá danh mục — chặn xoá nếu còn sách thuộc danh mục đó |
| **Quản lý người dùng** (`/admin/users`) | Xem danh sách, bật/tắt quyền admin, xoá tài khoản — có chốt an toàn (không tự xoá/tự hạ quyền chính mình, không xoá/hạ quyền admin cuối cùng) |
| **Quản lý phản hồi** (`/admin/feedback`) | Xem chi tiết, cập nhật trạng thái (Mới / Đã xem / Đã phản hồi), xoá |

---

## 6. Cơ sở dữ liệu (`schema.sql`)

| Bảng         | Mô tả |
|--------------|-------|
| `users`      | Tài khoản chung cho khách hàng lẫn quản trị viên. `is_admin` (0/1) phân quyền. Mật khẩu lưu dạng băm (`password_hash`). |
| `categories` | Danh mục sách. |
| `books`      | Sách: tên, tác giả, năm XB, danh mục, giá, tồn kho, ảnh bìa. |
| `feedback`   | Phản hồi/liên hệ từ khách. `status`: `new` / `read` / `replied`. |

---

## 7. Danh sách route chính

### Trang khách hàng
`/`, `/products`, `/contact`, `/register`, `/login`, `/logout`

### API khách hàng
`GET /api/books`, `POST /api/contact`, `POST /api/register`, `POST /api/login`

### Trang quản trị (yêu cầu đăng nhập admin)
`/admin/login`, `/admin/logout`, `/admin/`, `/admin/books`, `/admin/categories`,
`/admin/users`, `/admin/feedback`

### API quản trị (yêu cầu đăng nhập admin)
```
POST   /admin/api/login
GET    /admin/api/stats
GET    /admin/api/books            POST /admin/api/books
PUT    /admin/api/books/<id>       DELETE /admin/api/books/<id>
GET    /admin/api/categories       POST /admin/api/categories
PUT    /admin/api/categories/<id>  DELETE /admin/api/categories/<id>
GET    /admin/api/users
PATCH  /admin/api/users/<id>       DELETE /admin/api/users/<id>
GET    /admin/api/feedback
PATCH  /admin/api/feedback/<id>    DELETE /admin/api/feedback/<id>
```

---

## 8. Hạn chế hiện tại / hướng phát triển thêm

- Chưa có chức năng đặt hàng/thanh toán thật (giỏ hàng chỉ lưu tạm ở `localStorage`).
- Ảnh bìa sách nhập bằng **tên tệp thủ công** (chưa có upload ảnh trực tiếp trong trang quản trị).
- Chưa có bảo vệ CSRF cho các form (phù hợp mức độ đồ án học tập, cần bổ sung nếu triển khai thật).
- `SECRET_KEY` mặc định dùng cho môi trường dev — khi triển khai thật cần đặt qua biến môi trường:
  ```bash
  set SECRET_KEY=chuoi-bi-mat-cua-ban   # Windows
  export SECRET_KEY=chuoi-bi-mat-cua-ban # macOS/Linux
  ```
