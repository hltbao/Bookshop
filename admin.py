"""
admin.py — Blueprint quản trị (Admin Dashboard) cho Book Corner.

Toàn bộ route nằm dưới tiền tố /admin: có giao diện sidebar riêng (không dùng
navbar khách hàng) và hệ thống xác thực riêng dựa trên cột users.is_admin.
Chỉ tài khoản có is_admin = 1 mới truy cập được các trang /admin/* và các
API /admin/api/*.
"""
from datetime import datetime
from functools import wraps

from flask import Blueprint, g, jsonify, redirect, render_template, request, session, url_for
from werkzeug.security import check_password_hash

import db
from utils import EMAIL_RE

admin_bp = Blueprint("admin", __name__, url_prefix="/admin")

CURRENT_YEAR = datetime.now().year
FEEDBACK_STATUSES = {"new", "read", "replied"}


# =====================================================================
# XÁC THỰC QUẢN TRỊ
# =====================================================================
def get_current_admin():
    """Trả về hàng users (Row) nếu session hiện tại thuộc một admin, ngược lại None."""
    user_id = session.get("user_id")
    if not user_id:
        return None
    conn = db.get_db()
    row = conn.execute(
        "SELECT id, name, email, is_admin FROM users WHERE id = ?", (user_id,)
    ).fetchone()
    if not row or not row["is_admin"]:
        return None
    return row


def admin_required(view):
    """Chặn mọi truy cập không phải admin — trang thì chuyển hướng, API thì trả 401."""
    @wraps(view)
    def wrapped_view(*args, **kwargs):
        admin_user = get_current_admin()
        if admin_user is None:
            if request.path.startswith("/admin/api/"):
                return jsonify({"ok": False, "message": "Phiên quản trị đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại."}), 401
            return redirect(url_for("admin.admin_login", next=request.path))
        g.admin_user = admin_user
        return view(*args, **kwargs)
    return wrapped_view


@admin_bp.context_processor
def inject_admin_user():
    user = getattr(g, "admin_user", None)
    return {"admin_user": dict(user) if user else None}


# =====================================================================
# ĐĂNG NHẬP / ĐĂNG XUẤT QUẢN TRỊ
# =====================================================================
@admin_bp.route("/login")
def admin_login():
    if get_current_admin() is not None:
        return redirect(url_for("admin.dashboard"))
    return render_template("admin/login.html")


@admin_bp.route("/api/login", methods=["POST"])
def api_admin_login():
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
        "SELECT id, name, password_hash, is_admin FROM users WHERE email = ?", (email,)
    ).fetchone()

    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify({"ok": False, "errors": {"password": "Email hoặc mật khẩu không đúng."}}), 401
    if not user["is_admin"]:
        return jsonify({"ok": False, "errors": {"email": "Tài khoản này không có quyền quản trị."}}), 403

    session.clear()
    session["user_id"] = user["id"]
    session["user_name"] = user["name"]
    session["is_admin"] = True

    return jsonify({"ok": True, "message": "Đăng nhập thành công!", "redirect": url_for("admin.dashboard")})


@admin_bp.route("/logout")
def admin_logout():
    session.clear()
    return redirect(url_for("admin.admin_login"))


# =====================================================================
# TRANG GIAO DIỆN (sidebar dashboard)
# =====================================================================
@admin_bp.route("/")
@admin_required
def dashboard():
    return render_template("admin/dashboard.html", active="dashboard")


@admin_bp.route("/books")
@admin_required
def books_page():
    return render_template("admin/books.html", active="books")


@admin_bp.route("/categories")
@admin_required
def categories_page():
    return render_template("admin/categories.html", active="categories")


@admin_bp.route("/users")
@admin_required
def users_page():
    return render_template("admin/users.html", active="users")


@admin_bp.route("/feedback")
@admin_required
def feedback_page():
    return render_template("admin/feedback.html", active="feedback")


# =====================================================================
# API — TỔNG QUAN (dashboard stats)
# =====================================================================
@admin_bp.route("/api/stats")
@admin_required
def api_stats():
    conn = db.get_db()

    def count(sql, params=()):
        return conn.execute(sql, params).fetchone()["c"]

    totals = {
        "books": count("SELECT COUNT(*) c FROM books"),
        "outOfStock": count("SELECT COUNT(*) c FROM books WHERE in_stock = 0"),
        "categories": count("SELECT COUNT(*) c FROM categories"),
        "users": count("SELECT COUNT(*) c FROM users"),
        "admins": count("SELECT COUNT(*) c FROM users WHERE is_admin = 1"),
        "feedback": count("SELECT COUNT(*) c FROM feedback"),
        "newFeedback": count("SELECT COUNT(*) c FROM feedback WHERE status = 'new'"),
    }
    recent_users = [
        dict(r) for r in conn.execute(
            "SELECT id, name, email, is_admin, created_at FROM users ORDER BY id DESC LIMIT 5"
        )
    ]
    recent_feedback = [
        dict(r) for r in conn.execute(
            "SELECT id, name, subject, status, created_at FROM feedback ORDER BY id DESC LIMIT 5"
        )
    ]
    return jsonify({"ok": True, "totals": totals, "recentUsers": recent_users, "recentFeedback": recent_feedback})


# =====================================================================
# API — QUẢN LÝ SÁCH
# =====================================================================
def _validate_book(payload, conn):
    errors = {}
    title = (payload.get("title") or "").strip()
    author = (payload.get("author") or "").strip()
    image = (payload.get("image") or "").strip() or None
    year_raw = payload.get("year")
    price_raw = payload.get("price")
    category_raw = payload.get("category_id", payload.get("categoryId"))
    in_stock_raw = payload.get("in_stock", payload.get("inStock"))
    in_stock = 1 if in_stock_raw in (True, "true", "1", 1, "on") else 0

    if len(title) < 1:
        errors["title"] = "Vui lòng nhập tên sách."
    if len(author) < 1:
        errors["author"] = "Vui lòng nhập tác giả."

    year = None
    if year_raw not in (None, ""):
        try:
            year = int(year_raw)
            if year < 1450 or year > CURRENT_YEAR + 1:
                errors["year"] = f"Năm xuất bản không hợp lệ (1450–{CURRENT_YEAR + 1})."
        except (TypeError, ValueError):
            errors["year"] = "Năm xuất bản phải là số."

    category_id = None
    try:
        category_id = int(category_raw)
    except (TypeError, ValueError):
        errors["category_id"] = "Vui lòng chọn danh mục."
    else:
        if not conn.execute("SELECT id FROM categories WHERE id = ?", (category_id,)).fetchone():
            errors["category_id"] = "Danh mục không tồn tại."

    price = None
    try:
        price = int(price_raw)
        if price < 0:
            errors["price"] = "Giá phải là số không âm."
    except (TypeError, ValueError):
        errors["price"] = "Giá phải là số."

    data = {
        "title": title, "author": author, "year": year, "category_id": category_id,
        "price": price, "in_stock": in_stock, "image": image,
    }
    return data, errors


@admin_bp.route("/api/books", methods=["GET", "POST"])
@admin_required
def api_books():
    conn = db.get_db()

    if request.method == "GET":
        rows = conn.execute(
            """
            SELECT b.id, b.title, b.author, b.year, b.category_id, c.name AS category_name,
                   b.price, b.in_stock, b.image
            FROM books b
            JOIN categories c ON c.id = b.category_id
            ORDER BY b.id DESC
            """
        ).fetchall()
        books = [
            {
                "id": r["id"], "title": r["title"], "author": r["author"], "year": r["year"],
                "categoryId": r["category_id"], "categoryName": r["category_name"],
                "price": r["price"], "inStock": bool(r["in_stock"]), "image": r["image"],
            }
            for r in rows
        ]
        return jsonify({"ok": True, "books": books})

    payload = request.get_json(silent=True) or {}
    data, errors = _validate_book(payload, conn)
    if errors:
        return jsonify({"ok": False, "errors": errors}), 400

    cur = conn.execute(
        """
        INSERT INTO books (title, author, year, category_id, price, in_stock, image)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (data["title"], data["author"], data["year"], data["category_id"],
         data["price"], data["in_stock"], data["image"]),
    )
    conn.commit()
    return jsonify({"ok": True, "message": "Đã thêm sách mới.", "id": cur.lastrowid}), 201


@admin_bp.route("/api/books/<int:book_id>", methods=["PUT", "DELETE"])
@admin_required
def api_book_detail(book_id):
    conn = db.get_db()
    if not conn.execute("SELECT id FROM books WHERE id = ?", (book_id,)).fetchone():
        return jsonify({"ok": False, "message": "Không tìm thấy sách."}), 404

    if request.method == "DELETE":
        conn.execute("DELETE FROM books WHERE id = ?", (book_id,))
        conn.commit()
        return jsonify({"ok": True, "message": "Đã xoá sách."})

    payload = request.get_json(silent=True) or {}
    data, errors = _validate_book(payload, conn)
    if errors:
        return jsonify({"ok": False, "errors": errors}), 400

    conn.execute(
        """
        UPDATE books SET title=?, author=?, year=?, category_id=?, price=?, in_stock=?, image=?
        WHERE id=?
        """,
        (data["title"], data["author"], data["year"], data["category_id"],
         data["price"], data["in_stock"], data["image"], book_id),
    )
    conn.commit()
    return jsonify({"ok": True, "message": "Đã cập nhật sách."})


# =====================================================================
# API — QUẢN LÝ DANH MỤC
# =====================================================================
@admin_bp.route("/api/categories", methods=["GET", "POST"])
@admin_required
def api_categories():
    conn = db.get_db()

    if request.method == "GET":
        rows = conn.execute(
            """
            SELECT c.id, c.name, COUNT(b.id) AS book_count
            FROM categories c
            LEFT JOIN books b ON b.category_id = c.id
            GROUP BY c.id
            ORDER BY c.id
            """
        ).fetchall()
        return jsonify({"ok": True, "categories": [dict(r) for r in rows]})

    payload = request.get_json(silent=True) or {}
    name = (payload.get("name") or "").strip()
    errors = {}
    if len(name) < 2:
        errors["name"] = "Tên danh mục cần tối thiểu 2 ký tự."
    elif conn.execute("SELECT id FROM categories WHERE name = ? COLLATE NOCASE", (name,)).fetchone():
        errors["name"] = "Danh mục này đã tồn tại."
    if errors:
        return jsonify({"ok": False, "errors": errors}), 400

    cur = conn.execute("INSERT INTO categories (name) VALUES (?)", (name,))
    conn.commit()
    return jsonify({"ok": True, "message": "Đã thêm danh mục.", "id": cur.lastrowid}), 201


@admin_bp.route("/api/categories/<int:category_id>", methods=["PUT", "DELETE"])
@admin_required
def api_category_detail(category_id):
    conn = db.get_db()
    if not conn.execute("SELECT id FROM categories WHERE id = ?", (category_id,)).fetchone():
        return jsonify({"ok": False, "message": "Không tìm thấy danh mục."}), 404

    if request.method == "DELETE":
        book_count = conn.execute(
            "SELECT COUNT(*) c FROM books WHERE category_id = ?", (category_id,)
        ).fetchone()["c"]
        if book_count > 0:
            return jsonify({
                "ok": False,
                "message": f"Không thể xoá: còn {book_count} sách thuộc danh mục này. "
                           f"Vui lòng chuyển hoặc xoá các sách đó trước.",
            }), 400
        conn.execute("DELETE FROM categories WHERE id = ?", (category_id,))
        conn.commit()
        return jsonify({"ok": True, "message": "Đã xoá danh mục."})

    payload = request.get_json(silent=True) or {}
    name = (payload.get("name") or "").strip()
    errors = {}
    if len(name) < 2:
        errors["name"] = "Tên danh mục cần tối thiểu 2 ký tự."
    elif conn.execute(
        "SELECT id FROM categories WHERE name = ? COLLATE NOCASE AND id != ?", (name, category_id)
    ).fetchone():
        errors["name"] = "Danh mục này đã tồn tại."
    if errors:
        return jsonify({"ok": False, "errors": errors}), 400

    conn.execute("UPDATE categories SET name = ? WHERE id = ?", (name, category_id))
    conn.commit()
    return jsonify({"ok": True, "message": "Đã cập nhật danh mục."})


# =====================================================================
# API — QUẢN LÝ NGƯỜI DÙNG
# =====================================================================
@admin_bp.route("/api/users")
@admin_required
def api_users():
    conn = db.get_db()
    rows = conn.execute(
        "SELECT id, name, email, phone, is_admin, created_at FROM users ORDER BY id DESC"
    ).fetchall()
    users = [{**dict(r), "is_admin": bool(r["is_admin"])} for r in rows]
    return jsonify({"ok": True, "users": users, "currentUserId": g.admin_user["id"]})


@admin_bp.route("/api/users/<int:user_id>", methods=["PATCH", "DELETE"])
@admin_required
def api_user_detail(user_id):
    conn = db.get_db()
    target = conn.execute("SELECT id, is_admin FROM users WHERE id = ?", (user_id,)).fetchone()
    if not target:
        return jsonify({"ok": False, "message": "Không tìm thấy người dùng."}), 404

    def admin_count():
        return conn.execute("SELECT COUNT(*) c FROM users WHERE is_admin = 1").fetchone()["c"]

    if request.method == "DELETE":
        if user_id == g.admin_user["id"]:
            return jsonify({"ok": False, "message": "Không thể tự xoá tài khoản đang đăng nhập."}), 400
        if target["is_admin"] and admin_count() <= 1:
            return jsonify({"ok": False, "message": "Không thể xoá quản trị viên cuối cùng."}), 400
        conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
        conn.commit()
        return jsonify({"ok": True, "message": "Đã xoá người dùng."})

    payload = request.get_json(silent=True) or {}
    if "is_admin" not in payload:
        return jsonify({"ok": False, "message": "Thiếu dữ liệu cập nhật."}), 400
    new_is_admin = 1 if payload.get("is_admin") else 0

    if user_id == g.admin_user["id"]:
        return jsonify({"ok": False, "message": "Không thể tự thay đổi quyền quản trị của chính mình."}), 400
    if target["is_admin"] and not new_is_admin and admin_count() <= 1:
        return jsonify({"ok": False, "message": "Không thể gỡ quyền của quản trị viên cuối cùng."}), 400

    conn.execute("UPDATE users SET is_admin = ? WHERE id = ?", (new_is_admin, user_id))
    conn.commit()
    return jsonify({"ok": True, "message": "Đã cập nhật quyền người dùng."})


# =====================================================================
# API — QUẢN LÝ PHẢN HỒI / LIÊN HỆ
# =====================================================================
@admin_bp.route("/api/feedback")
@admin_required
def api_feedback():
    conn = db.get_db()
    rows = conn.execute(
        "SELECT id, name, email, phone, subject, message, status, created_at FROM feedback ORDER BY id DESC"
    ).fetchall()
    return jsonify({"ok": True, "feedback": [dict(r) for r in rows]})


@admin_bp.route("/api/feedback/<int:feedback_id>", methods=["PATCH", "DELETE"])
@admin_required
def api_feedback_detail(feedback_id):
    conn = db.get_db()
    if not conn.execute("SELECT id FROM feedback WHERE id = ?", (feedback_id,)).fetchone():
        return jsonify({"ok": False, "message": "Không tìm thấy phản hồi."}), 404

    if request.method == "DELETE":
        conn.execute("DELETE FROM feedback WHERE id = ?", (feedback_id,))
        conn.commit()
        return jsonify({"ok": True, "message": "Đã xoá phản hồi."})

    payload = request.get_json(silent=True) or {}
    status = payload.get("status")
    if status not in FEEDBACK_STATUSES:
        return jsonify({"ok": False, "message": "Trạng thái không hợp lệ."}), 400

    conn.execute("UPDATE feedback SET status = ? WHERE id = ?", (status, feedback_id))
    conn.commit()
    return jsonify({"ok": True, "message": "Đã cập nhật trạng thái."})