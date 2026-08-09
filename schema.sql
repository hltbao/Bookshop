-- ============================================================
-- BOOK CORNER — Lược đồ cơ sở dữ liệu SQLite (bookshop.db)
-- ============================================================

DROP TABLE IF EXISTS books;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS feedback;
DROP TABLE IF EXISTS users;

-- Tài khoản người dùng (khách hàng tự đăng ký + quản trị viên)
-- is_admin = 0: khách hàng thường · is_admin = 1: được vào /admin
CREATE TABLE users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE,
    phone         TEXT,
    password_hash TEXT NOT NULL,
    is_admin      INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE categories (
    id   INTEGER PRIMARY KEY,
    name TEXT NOT NULL
);

CREATE TABLE books (
    id          INTEGER PRIMARY KEY,
    title       TEXT NOT NULL,
    author      TEXT NOT NULL,
    year        INTEGER,
    category_id INTEGER NOT NULL REFERENCES categories (id),
    price       INTEGER NOT NULL DEFAULT 0,
    in_stock    INTEGER NOT NULL DEFAULT 1,
    image       TEXT
);

CREATE INDEX idx_books_category ON books (category_id);

-- Lưu các phản hồi / liên hệ gửi từ trang Liên hệ
-- status: new (mới) · read (đã xem) · replied (đã phản hồi) — admin cập nhật thủ công
CREATE TABLE feedback (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    email      TEXT NOT NULL,
    phone      TEXT,
    subject    TEXT NOT NULL,
    message    TEXT NOT NULL,
    status     TEXT NOT NULL DEFAULT 'new',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
