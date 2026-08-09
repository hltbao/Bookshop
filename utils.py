"""
utils.py — Tiện ích dùng chung giữa app.py (khách hàng) và admin.py (quản trị).
"""
import re

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
PHONE_RE = re.compile(r"^[0-9+\s]{9,12}$")