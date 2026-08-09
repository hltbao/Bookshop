/* =========================================================
   BOOK CORNER — admin.js
   Toàn bộ logic tương tác của khu vực quản trị (/admin).
   Tách biệt hoàn toàn với main.js (giao diện khách hàng).
   ========================================================= */
(function () {
  "use strict";

  const CONFIG = window.ADMIN_CONFIG || {};
  const $ = (sel, ctx) => (ctx || document).querySelector(sel);
  const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));

  const SUBJECT_LABELS = {
    order: "Hỏi về đơn hàng",
    bulk: "Đặt sách số lượng lớn",
    feedback: "Góp ý / Phản hồi",
    partner: "Hợp tác kinh doanh",
    other: "Khác"
  };

  const ICON = {
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>',
    alert: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="7.5" x2="12" y2="13"/><circle cx="12" cy="16.3" r=".6" fill="currentColor" stroke="none"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><polyline points="8 12.5 11 15.5 16 9"/>'
  };

  /* ---------------------------------------------------------
   * 0. TIỆN ÍCH DÙNG CHUNG
   * ------------------------------------------------------- */
  function escapeHTML(str) {
    if (str === null || str === undefined) return "";
    return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function truncate(str, n) {
    if (!str) return "";
    return str.length > n ? str.slice(0, n - 1).trim() + "…" : str;
  }

  function formatPrice(price) {
    if (!price || price <= 0) return "Liên hệ";
    return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(price);
  }

  function formatDate(str) {
    if (!str) return "—";
    const [datePart, timePart] = str.split(" ");
    if (!datePart) return str;
    const [y, m, d] = datePart.split("-");
    return `${d}/${m}/${y}${timePart ? " " + timePart.slice(0, 5) : ""}`;
  }

  function subjectLabel(code) {
    return SUBJECT_LABELS[code] || code;
  }

  function statusBadge(status) {
    const map = {
      new: '<span class="admin-badge gold">Mới</span>',
      read: '<span class="admin-badge muted">Đã xem</span>',
      replied: '<span class="admin-badge success">Đã phản hồi</span>'
    };
    return map[status] || `<span class="admin-badge muted">${escapeHTML(status)}</span>`;
  }

  function debounce(fn, wait) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  function paginate(list, page, pageSize) {
    const start = (page - 1) * pageSize;
    return list.slice(start, start + pageSize);
  }

  function renderPagination(container, total, page, pageSize, onPageChange) {
    if (!container) return;
    container.innerHTML = "";
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    if (pageCount <= 1) return;
    const mk = (label, target, opts = {}) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = label;
      if (opts.active) btn.classList.add("active");
      if (opts.disabled) btn.disabled = true;
      btn.addEventListener("click", () => onPageChange(target));
      return btn;
    };
    container.appendChild(mk("‹", Math.max(1, page - 1), { disabled: page === 1 }));
    for (let p = 1; p <= pageCount; p++) container.appendChild(mk(String(p), p, { active: p === page }));
    container.appendChild(mk("›", Math.min(pageCount, page + 1), { disabled: page === pageCount }));
  }

  /* ---------------------------------------------------------
   * 1. TOAST THÔNG BÁO
   * ------------------------------------------------------- */
  function ensureToastWrap() {
    let wrap = $(".toast-wrap");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "toast-wrap";
      document.body.appendChild(wrap);
    }
    return wrap;
  }

  function showToast(message, type = "success") {
    const wrap = ensureToastWrap();
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${type === "error" ? ICON.alert : ICON.checkCircle}</svg><span>${escapeHTML(message)}</span>`;
    wrap.appendChild(el);
    requestAnimationFrame(() => el.classList.add("show"));
    setTimeout(() => {
      el.classList.remove("show");
      setTimeout(() => el.remove(), 400);
    }, 3200);
  }

  /* ---------------------------------------------------------
   * 2. MODAL (dùng chung: mở/đóng + hộp xác nhận xoá)
   * ------------------------------------------------------- */
  function openModal(id) {
    $(`#${id}`)?.classList.add("open");
  }
  function closeModal(el) {
    el?.classList.remove("open");
  }
  function initModals() {
    document.addEventListener("click", (e) => {
      const closeTrigger = e.target.closest("[data-modal-close]");
      if (closeTrigger) closeModal(closeTrigger.closest(".admin-modal-overlay"));
      if (e.target.classList.contains("admin-modal-overlay")) closeModal(e.target);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") $$(".admin-modal-overlay.open").forEach(closeModal);
    });
  }

  function confirmAction({ title, message, confirmLabel = "Xoá", onConfirm }) {
    const modal = $("#confirmModal");
    if (!modal) { onConfirm?.(); return; }
    $("#confirmModalTitle").textContent = title || "Xác nhận xoá";
    $("#confirmModalMessage").textContent = message || "Bạn có chắc chắn muốn xoá mục này?";
    const oldBtn = $("#confirmModalConfirm");
    const btn = oldBtn.cloneNode(true); // gỡ mọi listener cũ để tránh gọi trùng callback
    oldBtn.parentNode.replaceChild(btn, oldBtn);
    btn.textContent = confirmLabel;
    btn.addEventListener("click", () => { closeModal(modal); onConfirm?.(); }, { once: true });
    openModal("confirmModal");
  }

  /* ---------------------------------------------------------
   * 3. SIDEBAR (mobile toggle)
   * ------------------------------------------------------- */
  function initSidebar() {
    const sidebar = $("#adminSidebar");
    const toggle = $("#adminMenuToggle");
    const overlay = $("#adminOverlay");
    if (!sidebar || !toggle) return;
    const open = () => { sidebar.classList.add("open"); overlay?.classList.add("show"); };
    const close = () => { sidebar.classList.remove("open"); overlay?.classList.remove("show"); };
    toggle.addEventListener("click", () => (sidebar.classList.contains("open") ? close() : open()));
    overlay?.addEventListener("click", close);
    $$(".admin-nav a").forEach((a) => a.addEventListener("click", close));
  }

  function updateFeedbackBadgeValue(count) {
    const badge = $("#feedbackBadge");
    if (!badge) return;
    if (count > 0) {
      badge.textContent = count > 99 ? "99+" : String(count);
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
  }

  function loadFeedbackBadge() {
    // Trang tổng quan và trang phản hồi tự cập nhật badge từ dữ liệu đã tải sẵn
    if (!$("#feedbackBadge") || $("#statGrid") || $("#feedbackTableBody")) return;
    fetch(CONFIG.statsUrl)
      .then((r) => r.json())
      .then((data) => { if (data.ok) updateFeedbackBadgeValue(data.totals.newFeedback); })
      .catch(() => {});
  }

  /* ---------------------------------------------------------
   * 4. TRANG ĐĂNG NHẬP QUẢN TRỊ
   * ------------------------------------------------------- */
  function initAdminLoginPage() {
    const form = $("#adminLoginForm");
    if (!form) return;

    const fields = {
      email: { el: $("#al-email"), validate: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()), msg: "Email không hợp lệ." },
      password: { el: $("#al-password"), validate: (v) => v.length > 0, msg: "Vui lòng nhập mật khẩu." }
    };

    function validateField(key) {
      const f = fields[key];
      const ok = f.validate(f.el.value);
      f.el.closest(".form-group").classList.toggle("has-error", !ok);
      return ok;
    }

    Object.keys(fields).forEach((key) => {
      const el = fields[key].el;
      el.addEventListener("blur", () => validateField(key));
      el.addEventListener("input", () => { if (el.closest(".form-group").classList.contains("has-error")) validateField(key); });
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!Object.keys(fields).map(validateField).every(Boolean)) {
        showToast("Vui lòng nhập đầy đủ thông tin đăng nhập.", "error");
        return;
      }
      const btn = $("#al-submit");
      btn.disabled = true;
      const original = btn.innerHTML;
      btn.innerHTML = "Đang đăng nhập…";

      fetch(CONFIG.loginApiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: fields.email.el.value.trim(), password: fields.password.el.value })
      })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) {
            if (data.errors) {
              Object.keys(data.errors).forEach((k) => fields[k]?.el.closest(".form-group").classList.add("has-error"));
              const firstMsg = Object.values(data.errors)[0];
              throw new Error(firstMsg || "Đăng nhập thất bại.");
            }
            throw new Error(data.message || "Đăng nhập thất bại.");
          }
          $("#formSuccess")?.classList.add("show");
          showToast(data.message || "Đăng nhập thành công!");
          setTimeout(() => { window.location.href = data.redirect || CONFIG.dashboardUrl || "/admin"; }, 600);
        })
        .catch((err) => showToast(err.message, "error"))
        .finally(() => { btn.disabled = false; btn.innerHTML = original; });
    });
  }

  /* ---------------------------------------------------------
   * 5. TRANG TỔNG QUAN (dashboard)
   * ------------------------------------------------------- */
  function initDashboardPage() {
    const grid = $("#statGrid");
    if (!grid) return;

    fetch(CONFIG.statsUrl)
      .then((res) => res.json())
      .then((data) => {
        if (!data.ok) throw new Error();
        const t = data.totals;
        $("#statBooks").textContent = t.books;
        $("#statOutOfStock").textContent = t.outOfStock;
        $("#statCategories").textContent = t.categories;
        $("#statUsers").textContent = t.users;
        $("#statUsersLabel").textContent = `Người dùng (${t.admins} quản trị)`;
        $("#statNewFeedback").textContent = t.newFeedback;
        updateFeedbackBadgeValue(t.newFeedback);

        const usersBody = $("#recentUsersTable tbody");
        if (usersBody) {
          usersBody.innerHTML = data.recentUsers.length
            ? data.recentUsers.map((u) => `
              <tr>
                <td class="admin-cell-title">${escapeHTML(u.name)}</td>
                <td>${escapeHTML(u.email)}</td>
                <td>${u.is_admin ? '<span class="admin-badge navy">Quản trị</span>' : '<span class="admin-badge muted">Khách hàng</span>'}</td>
                <td>${formatDate(u.created_at)}</td>
              </tr>`).join("")
            : `<tr><td colspan="4" class="admin-table-empty">Chưa có người dùng nào.</td></tr>`;
        }

        const fbBody = $("#recentFeedbackTable tbody");
        if (fbBody) {
          fbBody.innerHTML = data.recentFeedback.length
            ? data.recentFeedback.map((f) => `
              <tr>
                <td class="admin-cell-title">${escapeHTML(f.name)}</td>
                <td>${escapeHTML(subjectLabel(f.subject))}</td>
                <td>${statusBadge(f.status)}</td>
                <td>${formatDate(f.created_at)}</td>
              </tr>`).join("")
            : `<tr><td colspan="4" class="admin-table-empty">Chưa có phản hồi nào.</td></tr>`;
        }
      })
      .catch(() => showToast("Không thể tải dữ liệu tổng quan.", "error"));
  }

  /* ---------------------------------------------------------
   * 6. TRANG QUẢN LÝ SÁCH
   * ------------------------------------------------------- */
  function initBooksPage() {
    const tbody = $("#booksTableBody");
    if (!tbody) return;

    const state = { books: [], categories: [], search: "", categoryId: "", page: 1 };
    const PAGE_SIZE = 8;

    function loadCategories() {
      return fetch(CONFIG.categoriesUrl).then((r) => r.json()).then((data) => {
        if (!data.ok) throw new Error();
        state.categories = data.categories;
        const filterSel = $("#bookCategoryFilter");
        const formSel = $("#bk-category");
        filterSel.innerHTML = ['<option value="">Tất cả danh mục</option>']
          .concat(data.categories.map((c) => `<option value="${c.id}">${escapeHTML(c.name)}</option>`)).join("");
        formSel.innerHTML = data.categories.map((c) => `<option value="${c.id}">${escapeHTML(c.name)}</option>`).join("");
      });
    }

    function loadBooks() {
      tbody.innerHTML = `<tr><td colspan="8" class="admin-table-empty">Đang tải…</td></tr>`;
      return fetch(CONFIG.booksUrl).then((r) => r.json()).then((data) => {
        if (!data.ok) throw new Error();
        state.books = data.books;
        render();
      });
    }

    function filtered() {
      const q = state.search.trim().toLowerCase();
      return state.books.filter((b) => {
        const matchesQ = !q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q);
        const matchesCat = !state.categoryId || String(b.categoryId) === String(state.categoryId);
        return matchesQ && matchesCat;
      });
    }

    function rowHTML(b) {
      const imgSrc = b.image ? CONFIG.productImageBase + b.image : "";
      return `
        <tr data-id="${b.id}">
          <td class="col-thumb">${imgSrc ? `<img class="admin-thumb" src="${imgSrc}" alt="" onerror="this.style.visibility='hidden'" />` : ""}</td>
          <td class="admin-cell-title">${escapeHTML(b.title)}</td>
          <td>${escapeHTML(b.author)}</td>
          <td>${b.year || "—"}</td>
          <td>${escapeHTML(b.categoryName)}</td>
          <td>${formatPrice(b.price)}</td>
          <td>${b.inStock ? '<span class="admin-badge success">Còn hàng</span>' : '<span class="admin-badge danger">Hết hàng</span>'}</td>
          <td class="col-actions">
            <div class="admin-row-actions">
              <button type="button" class="a-icon-btn" data-action="edit" title="Sửa">${ICON.edit}</button>
              <button type="button" class="a-icon-btn danger" data-action="delete" title="Xoá">${ICON.trash}</button>
            </div>
          </td>
        </tr>`;
    }

    function render() {
      const list = filtered();
      const pageItems = paginate(list, state.page, PAGE_SIZE);
      tbody.innerHTML = pageItems.length ? pageItems.map(rowHTML).join("") : `<tr><td colspan="8" class="admin-table-empty">Không tìm thấy sách phù hợp.</td></tr>`;
      renderPagination($("#booksPagination"), list.length, state.page, PAGE_SIZE, (p) => { state.page = p; render(); });

      $$('#booksTableBody tr[data-id]').forEach((tr) => {
        const id = Number(tr.dataset.id);
        const book = state.books.find((b) => b.id === id);
        tr.querySelector('[data-action="edit"]')?.addEventListener("click", () => openBookModal(book));
        tr.querySelector('[data-action="delete"]')?.addEventListener("click", () => {
          confirmAction({
            title: "Xoá sách?",
            message: `Bạn có chắc chắn muốn xoá "${book.title}"? Hành động này không thể hoàn tác.`,
            onConfirm: () => deleteBook(id)
          });
        });
      });
    }

    function deleteBook(id) {
      fetch(`${CONFIG.booksUrl}/${id}`, { method: "DELETE" })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) throw new Error(data.message || "Xoá thất bại.");
          showToast(data.message || "Đã xoá sách.");
          return loadBooks();
        })
        .catch((err) => showToast(err.message, "error"));
    }

    const modal = $("#bookModal");
    const form = $("#bookForm");

    function openBookModal(book) {
      form.reset();
      $$("#bookForm .form-group").forEach((g) => g.classList.remove("has-error"));
      $("#bk-id").value = book ? book.id : "";
      $("#bookModalTitle").textContent = book ? "Sửa thông tin sách" : "Thêm sách mới";
      $("#bk-title").value = book ? book.title : "";
      $("#bk-author").value = book ? book.author : "";
      $("#bk-category").value = book ? book.categoryId : (state.categories[0]?.id || "");
      $("#bk-year").value = book && book.year ? book.year : "";
      $("#bk-price").value = book ? book.price : "";
      $("#bk-image").value = book && book.image ? book.image : "";
      $("#bk-instock").checked = book ? book.inStock : true;
      openModal("bookModal");
    }

    $("#addBookBtn")?.addEventListener("click", () => openBookModal(null));

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      $$("#bookForm .form-group").forEach((g) => g.classList.remove("has-error"));

      const id = $("#bk-id").value;
      const payload = {
        title: $("#bk-title").value.trim(),
        author: $("#bk-author").value.trim(),
        category_id: $("#bk-category").value,
        year: $("#bk-year").value.trim(),
        price: $("#bk-price").value.trim(),
        image: $("#bk-image").value.trim(),
        in_stock: $("#bk-instock").checked
      };

      const url = id ? `${CONFIG.booksUrl}/${id}` : CONFIG.booksUrl;
      const method = id ? "PUT" : "POST";
      const btn = $("#bk-submit");
      btn.disabled = true;
      const original = btn.textContent;
      btn.textContent = "Đang lưu…";

      fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) {
            if (data.errors) {
              const map = { category_id: "bk-category" };
              Object.keys(data.errors).forEach((key) => {
                const fieldId = map[key] || `bk-${key}`;
                document.getElementById(fieldId)?.closest(".form-group")?.classList.add("has-error");
              });
            }
            throw new Error(data.message || "Không thể lưu sách. Vui lòng kiểm tra lại thông tin.");
          }
          showToast(data.message || "Đã lưu sách.");
          closeModal(modal);
          loadBooks();
        })
        .catch((err) => showToast(err.message, "error"))
        .finally(() => { btn.disabled = false; btn.textContent = original; });
    });

    $("#bookSearch")?.addEventListener("input", debounce(() => { state.search = $("#bookSearch").value; state.page = 1; render(); }, 250));
    $("#bookCategoryFilter")?.addEventListener("change", () => { state.categoryId = $("#bookCategoryFilter").value; state.page = 1; render(); });

    Promise.all([loadCategories(), loadBooks()]).catch(() => showToast("Không thể tải dữ liệu sách.", "error"));
  }

  /* ---------------------------------------------------------
   * 7. TRANG QUẢN LÝ DANH MỤC
   * ------------------------------------------------------- */
  function initCategoriesPage() {
    const tbody = $("#categoriesTableBody");
    if (!tbody) return;

    const state = { categories: [], search: "" };

    function load() {
      tbody.innerHTML = `<tr><td colspan="4" class="admin-table-empty">Đang tải…</td></tr>`;
      return fetch(CONFIG.categoriesUrl).then((r) => r.json()).then((data) => {
        if (!data.ok) throw new Error();
        state.categories = data.categories;
        render();
      });
    }

    function render() {
      const q = state.search.trim().toLowerCase();
      const list = state.categories.filter((c) => !q || c.name.toLowerCase().includes(q));
      tbody.innerHTML = list.length ? list.map((c) => `
        <tr data-id="${c.id}">
          <td>#${c.id}</td>
          <td class="admin-cell-title">${escapeHTML(c.name)}</td>
          <td>${c.book_count} sách</td>
          <td class="col-actions">
            <div class="admin-row-actions">
              <button type="button" class="a-icon-btn" data-action="edit" title="Sửa">${ICON.edit}</button>
              <button type="button" class="a-icon-btn danger" data-action="delete" title="Xoá">${ICON.trash}</button>
            </div>
          </td>
        </tr>`).join("") : `<tr><td colspan="4" class="admin-table-empty">Không tìm thấy danh mục phù hợp.</td></tr>`;

      $$('#categoriesTableBody tr[data-id]').forEach((tr) => {
        const id = Number(tr.dataset.id);
        const cat = state.categories.find((c) => c.id === id);
        tr.querySelector('[data-action="edit"]')?.addEventListener("click", () => openCategoryModal(cat));
        tr.querySelector('[data-action="delete"]')?.addEventListener("click", () => {
          confirmAction({
            title: "Xoá danh mục?",
            message: `Bạn có chắc chắn muốn xoá danh mục "${cat.name}"?`,
            onConfirm: () => deleteCategory(id)
          });
        });
      });
    }

    function deleteCategory(id) {
      fetch(`${CONFIG.categoriesUrl}/${id}`, { method: "DELETE" })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) throw new Error(data.message || "Xoá thất bại.");
          showToast(data.message || "Đã xoá danh mục.");
          return load();
        })
        .catch((err) => showToast(err.message, "error"));
    }

    const modal = $("#categoryModal");
    const form = $("#categoryForm");

    function openCategoryModal(cat) {
      form.reset();
      $("#cat-name").closest(".form-group").classList.remove("has-error");
      $("#cat-id").value = cat ? cat.id : "";
      $("#categoryModalTitle").textContent = cat ? "Sửa danh mục" : "Thêm danh mục";
      $("#cat-name").value = cat ? cat.name : "";
      openModal("categoryModal");
    }

    $("#addCategoryBtn")?.addEventListener("click", () => openCategoryModal(null));

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const id = $("#cat-id").value;
      const name = $("#cat-name").value.trim();
      if (name.length < 2) {
        $("#cat-name").closest(".form-group").classList.add("has-error");
        return;
      }
      const url = id ? `${CONFIG.categoriesUrl}/${id}` : CONFIG.categoriesUrl;
      const method = id ? "PUT" : "POST";
      const btn = $("#cat-submit");
      btn.disabled = true;

      fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) {
            if (data.errors?.name) {
              $("#cat-name-error").textContent = data.errors.name;
              $("#cat-name").closest(".form-group").classList.add("has-error");
            }
            throw new Error(data.message || "Không thể lưu danh mục.");
          }
          showToast(data.message || "Đã lưu danh mục.");
          closeModal(modal);
          load();
        })
        .catch((err) => showToast(err.message, "error"))
        .finally(() => { btn.disabled = false; });
    });

    $("#categorySearch")?.addEventListener("input", debounce(() => { state.search = $("#categorySearch").value; render(); }, 250));

    load().catch(() => showToast("Không thể tải danh mục.", "error"));
  }

  /* ---------------------------------------------------------
   * 8. TRANG QUẢN LÝ NGƯỜI DÙNG
   * ------------------------------------------------------- */
  function initUsersPage() {
    const tbody = $("#usersTableBody");
    if (!tbody) return;

    const state = { users: [], search: "", role: "", page: 1, currentUserId: null };
    const PAGE_SIZE = 10;

    function load() {
      tbody.innerHTML = `<tr><td colspan="6" class="admin-table-empty">Đang tải…</td></tr>`;
      return fetch(CONFIG.usersUrl).then((r) => r.json()).then((data) => {
        if (!data.ok) throw new Error();
        state.users = data.users;
        state.currentUserId = data.currentUserId;
        render();
      });
    }

    function filtered() {
      const q = state.search.trim().toLowerCase();
      return state.users.filter((u) => {
        const matchesQ = !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
        const matchesRole = !state.role || (state.role === "admin" ? u.is_admin : !u.is_admin);
        return matchesQ && matchesRole;
      });
    }

    function rowHTML(u) {
      const isSelf = u.id === state.currentUserId;
      return `
        <tr data-id="${u.id}">
          <td class="admin-cell-title">${escapeHTML(u.name)}${isSelf ? ' <span class="admin-badge muted">Bạn</span>' : ""}</td>
          <td>${escapeHTML(u.email)}</td>
          <td>${escapeHTML(u.phone || "—")}</td>
          <td>
            <label class="a-switch-label">
              <span class="a-switch"><input type="checkbox" data-action="toggle-admin" ${u.is_admin ? "checked" : ""} ${isSelf ? "disabled" : ""} /><span class="a-switch-track"></span></span>
              ${u.is_admin ? "Quản trị" : "Khách hàng"}
            </label>
          </td>
          <td>${formatDate(u.created_at)}</td>
          <td class="col-actions">
            <div class="admin-row-actions">
              <button type="button" class="a-icon-btn danger" data-action="delete" title="Xoá" ${isSelf ? "disabled" : ""}>${ICON.trash}</button>
            </div>
          </td>
        </tr>`;
    }

    function render() {
      const list = filtered();
      const pageItems = paginate(list, state.page, PAGE_SIZE);
      tbody.innerHTML = pageItems.length ? pageItems.map(rowHTML).join("") : `<tr><td colspan="6" class="admin-table-empty">Không tìm thấy người dùng phù hợp.</td></tr>`;
      renderPagination($("#usersPagination"), list.length, state.page, PAGE_SIZE, (p) => { state.page = p; render(); });

      $$('#usersTableBody tr[data-id]').forEach((tr) => {
        const id = Number(tr.dataset.id);
        const user = state.users.find((u) => u.id === id);
        tr.querySelector('[data-action="toggle-admin"]')?.addEventListener("change", (e) => toggleAdmin(id, e.target.checked, e.target));
        tr.querySelector('[data-action="delete"]')?.addEventListener("click", () => {
          confirmAction({
            title: "Xoá người dùng?",
            message: `Bạn có chắc chắn muốn xoá tài khoản "${user.name}" (${user.email})?`,
            onConfirm: () => deleteUser(id)
          });
        });
      });
    }

    function toggleAdmin(id, isAdmin, checkbox) {
      fetch(`${CONFIG.usersUrl}/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ is_admin: isAdmin })
      })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) throw new Error(data.message || "Cập nhật thất bại.");
          showToast(data.message || "Đã cập nhật quyền.");
          return load();
        })
        .catch((err) => { checkbox.checked = !isAdmin; showToast(err.message, "error"); });
    }

    function deleteUser(id) {
      fetch(`${CONFIG.usersUrl}/${id}`, { method: "DELETE" })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) throw new Error(data.message || "Xoá thất bại.");
          showToast(data.message || "Đã xoá người dùng.");
          return load();
        })
        .catch((err) => showToast(err.message, "error"));
    }

    $("#userSearch")?.addEventListener("input", debounce(() => { state.search = $("#userSearch").value; state.page = 1; render(); }, 250));
    $("#userRoleFilter")?.addEventListener("change", () => { state.role = $("#userRoleFilter").value; state.page = 1; render(); });

    load().catch(() => showToast("Không thể tải danh sách người dùng.", "error"));
  }

  /* ---------------------------------------------------------
   * 9. TRANG QUẢN LÝ PHẢN HỒI
   * ------------------------------------------------------- */
  function initFeedbackPage() {
    const tbody = $("#feedbackTableBody");
    if (!tbody) return;

    const state = { items: [], search: "", status: "", page: 1 };
    const PAGE_SIZE = 10;

    function load() {
      tbody.innerHTML = `<tr><td colspan="7" class="admin-table-empty">Đang tải…</td></tr>`;
      return fetch(CONFIG.feedbackUrl).then((r) => r.json()).then((data) => {
        if (!data.ok) throw new Error();
        state.items = data.feedback;
        render();
        updateFeedbackBadgeValue(state.items.filter((f) => f.status === "new").length);
      });
    }

    function filtered() {
      const q = state.search.trim().toLowerCase();
      return state.items.filter((f) => {
        const matchesQ = !q || f.name.toLowerCase().includes(q) || f.email.toLowerCase().includes(q) || f.subject.toLowerCase().includes(q);
        const matchesStatus = !state.status || f.status === state.status;
        return matchesQ && matchesStatus;
      });
    }

    function rowHTML(f) {
      return `
        <tr data-id="${f.id}">
          <td class="admin-cell-title">${escapeHTML(f.name)}</td>
          <td><div>${escapeHTML(f.email)}</div><div class="admin-cell-sub">${escapeHTML(f.phone || "—")}</div></td>
          <td>${escapeHTML(subjectLabel(f.subject))}</td>
          <td>${escapeHTML(truncate(f.message, 60))}</td>
          <td>${statusBadge(f.status)}</td>
          <td>${formatDate(f.created_at)}</td>
          <td class="col-actions">
            <div class="admin-row-actions">
              <button type="button" class="a-icon-btn" data-action="view" title="Xem chi tiết">${ICON.eye}</button>
              <button type="button" class="a-icon-btn danger" data-action="delete" title="Xoá">${ICON.trash}</button>
            </div>
          </td>
        </tr>`;
    }

    function render() {
      const list = filtered();
      const pageItems = paginate(list, state.page, PAGE_SIZE);
      tbody.innerHTML = pageItems.length ? pageItems.map(rowHTML).join("") : `<tr><td colspan="7" class="admin-table-empty">Không tìm thấy phản hồi phù hợp.</td></tr>`;
      renderPagination($("#feedbackPagination"), list.length, state.page, PAGE_SIZE, (p) => { state.page = p; render(); });

      $$('#feedbackTableBody tr[data-id]').forEach((tr) => {
        const id = Number(tr.dataset.id);
        const item = state.items.find((f) => f.id === id);
        tr.querySelector('[data-action="view"]')?.addEventListener("click", () => openDetail(item));
        tr.querySelector('[data-action="delete"]')?.addEventListener("click", () => {
          confirmAction({
            title: "Xoá phản hồi?",
            message: `Bạn có chắc chắn muốn xoá phản hồi của "${item.name}"?`,
            onConfirm: () => deleteFeedback(id)
          });
        });
      });
    }

    function deleteFeedback(id) {
      fetch(`${CONFIG.feedbackUrl}/${id}`, { method: "DELETE" })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) throw new Error(data.message || "Xoá thất bại.");
          showToast(data.message || "Đã xoá phản hồi.");
          return load();
        })
        .catch((err) => showToast(err.message, "error"));
    }

    const modal = $("#feedbackDetailModal");
    let activeId = null;

    function openDetail(item) {
      activeId = item.id;
      $("#fbDetailSubject").textContent = subjectLabel(item.subject);
      $("#fbDetailFrom").textContent = `${item.name} · ${item.email}${item.phone ? " · " + item.phone : ""}`;
      $("#fbDetailDate").textContent = formatDate(item.created_at);
      $("#fbDetailMessage").textContent = item.message;
      $("#fbDetailStatus").value = item.status;
      openModal("feedbackDetailModal");
    }

    $("#fbDetailSave")?.addEventListener("click", () => {
      if (!activeId) return;
      const status = $("#fbDetailStatus").value;
      fetch(`${CONFIG.feedbackUrl}/${activeId}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status })
      })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) throw new Error(data.message || "Cập nhật thất bại.");
          showToast(data.message || "Đã cập nhật trạng thái.");
          closeModal(modal);
          return load();
        })
        .catch((err) => showToast(err.message, "error"));
    });

    $("#feedbackSearch")?.addEventListener("input", debounce(() => { state.search = $("#feedbackSearch").value; state.page = 1; render(); }, 250));
    $("#feedbackStatusFilter")?.addEventListener("change", () => { state.status = $("#feedbackStatusFilter").value; state.page = 1; render(); });

    load().catch(() => showToast("Không thể tải danh sách phản hồi.", "error"));
  }

  /* ---------------------------------------------------------
   * INIT
   * ------------------------------------------------------- */
  document.addEventListener("DOMContentLoaded", () => {
    initModals();
    initSidebar();
    loadFeedbackBadge();
    initAdminLoginPage();
    initDashboardPage();
    initBooksPage();
    initCategoriesPage();
    initUsersPage();
    initFeedbackPage();
  });
})();
