"""
db.py — Lớp truy cập CSDL SQLite (bookshop.db) cho ứng dụng Book Corner.
"""
import json
import sqlite3
from pathlib import Path

import click
from flask import current_app, g
from werkzeug.security import generate_password_hash

BASE_DIR = Path(__file__).resolve().parent
SCHEMA_PATH = BASE_DIR / "schema.sql"
SEED_JSON_PATH = BASE_DIR / "data" / "books.json"

# Tài khoản quản trị mặc định — được tạo tự động khi khởi tạo CSDL lần đầu.
# ⚠️ Hãy đổi mật khẩu này sau khi triển khai thực tế.
DEFAULT_ADMIN_EMAIL = "admin@bookcorner.vn"
DEFAULT_ADMIN_PASSWORD = "Admin@123456"
DEFAULT_ADMIN_NAME = "Quản trị viên"


def get_db():
    """Mở (hoặc tái sử dụng) kết nối SQLite cho request hiện tại."""
    if "db" not in g:
        g.db = sqlite3.connect(
            current_app.config["DATABASE"],
            detect_types=sqlite3.PARSE_DECLTYPES,
        )
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
    return g.db


def close_db(e=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    """Tạo lại toàn bộ bảng theo schema.sql (xoá dữ liệu cũ nếu có)."""
    db = get_db()
    with open(SCHEMA_PATH, "r", encoding="utf-8") as f:
        db.executescript(f.read())


def seed_books():
    """Nạp dữ liệu mẫu từ data/books.json vào bảng categories & books."""
    db = get_db()
    with open(SEED_JSON_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    db.executemany(
        "INSERT INTO categories (id, name) VALUES (:id, :name)",
        data["categories"],
    )
    db.executemany(
        """
        INSERT INTO books (id, title, author, year, category_id, price, in_stock, image)
        VALUES (:id, :title, :author, :year, :categoryId, :price, :inStock, :image)
        """,
        [
            {**b, "inStock": 1 if b.get("inStock", True) else 0}
            for b in data["books"]
        ],
    )
    db.commit()


def seed_admin():
    """Tạo tài khoản quản trị viên mặc định (nếu chưa có) để đăng nhập /admin."""
    db = get_db()
    existing = db.execute(
        "SELECT id FROM users WHERE email = ?", (DEFAULT_ADMIN_EMAIL,)
    ).fetchone()
    if existing:
        return
    db.execute(
        """
        INSERT INTO users (name, email, phone, password_hash, is_admin)
        VALUES (?, ?, NULL, ?, 1)
        """,
        (DEFAULT_ADMIN_NAME, DEFAULT_ADMIN_EMAIL, generate_password_hash(DEFAULT_ADMIN_PASSWORD)),
    )
    db.commit()


def init_app(app):
    """Đăng ký hàm dọn kết nối DB và lệnh CLI `flask init-db` với app Flask."""
    app.teardown_appcontext(close_db)
    app.cli.add_command(init_db_command)
    app.cli.add_command(create_admin_command)


@click.command("init-db")
def init_db_command():
    """Lệnh CLI: `flask --app app init-db` — khởi tạo lại CSDL và nạp dữ liệu mẫu."""
    init_db()
    seed_books()
    seed_admin()
    click.echo("Đã khởi tạo bookshop.db, nạp dữ liệu mẫu và tài khoản admin mặc định thành công.")


@click.command("create-admin")
@click.argument("email")
@click.argument("password")
@click.option("--name", default="Quản trị viên", help="Tên hiển thị của quản trị viên.")
def create_admin_command(email, password, name):
    """Lệnh CLI: `flask --app app create-admin <email> <password>` — tạo hoặc nâng quyền admin cho một tài khoản."""
    db = get_db()
    row = db.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
    if row:
        db.execute("UPDATE users SET is_admin = 1 WHERE id = ?", (row["id"],))
        db.commit()
        click.echo(f"Đã nâng quyền admin cho tài khoản có sẵn: {email}")
    else:
        db.execute(
            "INSERT INTO users (name, email, phone, password_hash, is_admin) VALUES (?, ?, NULL, ?, 1)",
            (name, email, generate_password_hash(password)),
        )
        db.commit()
        click.echo(f"Đã tạo tài khoản admin mới: {email}")
