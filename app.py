"""
app.py — Flask app cho website cửa hàng sách Book Corner.
Chạy: python app.py   (hoặc: flask --app app run --debug)
"""
import os
from pathlib import Path

from flask import Flask, jsonify, redirect, render_template, request, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash

import db
from utils import EMAIL_RE, PHONE_RE

BASE_DIR = Path(__file__).resolve().parent


def create_app():
    app = Flask(__name__)
    app.config["DATABASE"] = str(BASE_DIR / "bookshop.db")
    # Khoá bí mật để ký session (cookie đăng nhập). Trong môi trường thật nên đặt
    # biến môi trường SECRET_KEY thay vì dùng giá trị mặc định bên dưới.
    app.secret_key = os.environ.get("SECRET_KEY", "book-corner-dev-secret-key")
    db.init_app(app)

    # Blueprint quản trị (/admin) — giao diện + API riêng biệt cho admin
    from admin import admin_bp
    app.register_blueprint(admin_bp)

    @app.context_processor
    def inject_current_user():
        """Bơm current_user vào mọi template để header hiển thị đúng trạng thái đăng nhập."""
        user = None
        if session.get("user_id"):
            user = {"id": session["user_id"], "name": session.get("user_name")}
        return {"current_user": user}

    # Tự động khởi tạo + nạp dữ liệu mẫu nếu bookshop.db chưa tồn tại
    with app.app_context():
        if not Path(app.config["DATABASE"]).exists():
            db.init_db()
            db.seed_books()
            db.seed_admin()
            print("→ Đã tự động tạo bookshop.db, nạp dữ liệu mẫu và tài khoản admin mặc định")

    # ---------------------------------------------------------------
    # TRANG GIAO DIỆN
    # ---------------------------------------------------------------
    @app.route("/")
    def home():
        return render_template("index.html")

    @app.route("/products")
    def products():
        return render_template("products.html")

    @app.route("/contact")
    def contact():
        return render_template("contact.html")

    @app.route("/register")
    def register():
        if session.get("user_id"):
            return redirect(url_for("home"))
        return render_template("register.html")

    @app.route("/login")
    def login():
        if session.get("user_id"):
            return redirect(url_for("home"))
        return render_template("login.html")

    @app.route("/logout")
    def logout():
        session.clear()
        return redirect(url_for("home"))

    # ---------------------------------------------------------------
    # API — DỮ LIỆU SÁCH (đọc từ bookshop.db)
    # ---------------------------------------------------------------
    @app.route("/api/books")
    def api_books():
        conn = db.get_db()
        categories = [dict(row) for row in conn.execute("SELECT id, name FROM categories ORDER BY id")]
        rows = conn.execute(
            """
            SELECT id, title, author, year, category_id, price, in_stock, image
            FROM books
            ORDER BY id
            """
        ).fetchall()
        books = [
            {
                "id": r["id"],
                "title": r["title"],
                "author": r["author"],
                "year": r["year"],
                "categoryId": r["category_id"],
                "price": r["price"],
                "inStock": bool(r["in_stock"]),
                "image": r["image"],
            }
            for r in rows
        ]
        return jsonify({"categories": categories, "books": books})

    # ---------------------------------------------------------------
    # API — NHẬN PHẢN HỒI TỪ FORM LIÊN HỆ (ghi vào bảng feedback)
    # ---------------------------------------------------------------
    @app.route("/api/contact", methods=["POST"])
    def api_contact():
        payload = request.get_json(silent=True) or request.form
        name = (payload.get("name") or "").strip()
        email = (payload.get("email") or "").strip()
        phone = (payload.get("phone") or "").strip()
        subject = (payload.get("subject") or "").strip()
        message = (payload.get("message") or "").strip()

        errors = {}
        if len(name) < 2:
            errors["name"] = "Vui lòng nhập họ tên hợp lệ."
        if not EMAIL_RE.match(email):
            errors["email"] = "Email không hợp lệ."
        if phone and not PHONE_RE.match(phone):
            errors["phone"] = "Số điện thoại không hợp lệ."
        if not subject:
            errors["subject"] = "Vui lòng chọn chủ đề."
        if len(message) < 10:
            errors["message"] = "Nội dung cần tối thiểu 10 ký tự."

        if errors:
            return jsonify({"ok": False, "errors": errors}), 400

        conn = db.get_db()
        conn.execute(
            """
            INSERT INTO feedback (name, email, phone, subject, message)
            VALUES (?, ?, ?, ?, ?)
            """,
            (name, email, phone or None, subject, message),
        )
        conn.commit()
        return jsonify({"ok": True, "message": "Gửi phản hồi thành công! Cảm ơn bạn đã liên hệ."})

    # ---------------------------------------------------------------
    # API — ĐĂNG KÝ / ĐĂNG NHẬP (bảng users)
    # ---------------------------------------------------------------
    @app.route("/api/register", methods=["POST"])
    def api_register():
        payload = request.get_json(silent=True) or request.form
        name = (payload.get("name") or "").strip()
        email = (payload.get("email") or "").strip().lower()
        phone = (payload.get("phone") or "").strip()
        password = payload.get("password") or ""
        confirm_password = payload.get("confirm_password") or ""

        errors = {}
        if len(name) < 2:
            errors["name"] = "Vui lòng nhập họ tên hợp lệ."
        if not EMAIL_RE.match(email):
            errors["email"] = "Email không hợp lệ."
        if phone and not PHONE_RE.match(phone):
            errors["phone"] = "Số điện thoại không hợp lệ."
        if len(password) < 6:
            errors["password"] = "Mật khẩu cần tối thiểu 6 ký tự."
        elif confirm_password != password:
            errors["confirm_password"] = "Mật khẩu xác nhận không khớp."

        conn = db.get_db()
        if not errors and conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone():
            errors["email"] = "Email này đã được đăng ký. Vui lòng đăng nhập."

        if errors:
            return jsonify({"ok": False, "errors": errors}), 400

        cur = conn.execute(
            """
            INSERT INTO users (name, email, phone, password_hash)
            VALUES (?, ?, ?, ?)
            """,
            (name, email, phone or None, generate_password_hash(password)),
        )
        conn.commit()

        # Tự động đăng nhập sau khi đăng ký thành công
        session.clear()
        session["user_id"] = cur.lastrowid
        session["user_name"] = name

        return jsonify({
            "ok": True,
            "message": "Đăng ký thành công! Chào mừng bạn đến với Book Corner.",
            "redirect": url_for("home"),
        })

    @app.route("/api/login", methods=["POST"])
    def api_login():
        payload = request.get_json(silent=True) or request.form
        email = (payload.get("email") or "").strip().lower()
        password = payload.get("password") or ""

        errors = {}
        if not EMAIL_RE.match(email):
            errors["email"] = "Email không hợp lệ."
        if not password:
            errors["password"] = "Vui lòng nhập mật khẩu."

        if errors:
            return jsonify({"ok": False, "errors": errors}), 400

        conn = db.get_db()
        user = conn.execute(
            "SELECT id, name, password_hash FROM users WHERE email = ?", (email,)
        ).fetchone()

        if not user or not check_password_hash(user["password_hash"], password):
            return jsonify({
                "ok": False,
                "errors": {"password": "Email hoặc mật khẩu không đúng."},
            }), 401

        session.clear()
        session["user_id"] = user["id"]
        session["user_name"] = user["name"]

        return jsonify({
            "ok": True,
            "message": "Đăng nhập thành công! Chào mừng bạn quay lại.",
            "redirect": url_for("home"),
        })

    return app


app = create_app()

if __name__ == "__main__":
    app.run(debug=True)
