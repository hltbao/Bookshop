/* =========================================================
   BOOK CORNER — main.js
   Toàn bộ logic dữ liệu + hiệu ứng tương tác của website
   ========================================================= */
(function () {
  "use strict";

  /* ---------------------------------------------------------
   * 0. HẰNG SỐ & TIỆN ÍCH DÙNG CHUNG
   * ------------------------------------------------------- */
  const CONFIG = window.APP_CONFIG || {};
  const DATA_URL = CONFIG.booksApiUrl || "/api/books";
  const CONTACT_URL = CONFIG.contactApiUrl || "/api/contact";
  const REGISTER_URL = CONFIG.registerApiUrl || "/api/register";
  const LOGIN_URL = CONFIG.loginApiUrl || "/api/login";
  const HOME_URL = CONFIG.homeUrl || "/";
  const PRODUCT_IMG_BASE = CONFIG.productImageBase || "images/products/";
  const LOGO_URL = CONFIG.logoUrl || "images/logo.png";
  const PRODUCTS_URL = CONFIG.productsUrl || "/products";
  const CART_KEY = "bookcorner_cart";
  const PAGE_SIZE = 8;

  const $ = (sel, ctx) => (ctx || document).querySelector(sel);
  const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));

  const ICONS = {
    eye: '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/>',
    cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h2l2.4 12.2a2 2 0 0 0 2 1.9h7.8a2 2 0 0 0 2-1.6L21 8H6"/>',
    close: '<line x1="5" y1="5" x2="19" y2="19"/><line x1="19" y1="5" x2="5" y2="19"/>',
    chevronLeft: '<polyline points="15 18 9 12 15 6"/>',
    chevronRight: '<polyline points="9 18 15 12 9 6"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><polyline points="8 12.5 11 15.5 16 9"/>',
    alert: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="7.5" x2="12" y2="13"/><circle cx="12" cy="16.3" r=".6" fill="currentColor" stroke="none"/>',
    search: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    inbox: '<path d="M3 12h5l2 3h4l2-3h5"/><path d="M5.4 5h13.2L21 12v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6L5.4 5z"/>'
  };
  function icon(name, cls) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${cls || ""}">${ICONS[name] || ""}</svg>`;
  }

  function formatPrice(price) {
    if (!price || price <= 0) return "Liên hệ";
    return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(price);
  }

  function debounce(fn, wait) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  /* ---------------------------------------------------------
   * 1. NẠP DỮ LIỆU SÁCH (data/books.json)
   * ------------------------------------------------------- */
  let DB = { categories: [], books: [] };

  async function loadData() {
    if (DB.books.length) return DB;
    const res = await fetch(DATA_URL);
    if (!res.ok) throw new Error("Không tải được dữ liệu sách (" + res.status + ")");
    DB = await res.json();
    return DB;
  }

  function categoryName(catId) {
    const c = DB.categories.find((c) => c.id === Number(catId));
    return c ? c.name : "Khác";
  }

  /* ---------------------------------------------------------
   * 2. TOAST THÔNG BÁO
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
    el.innerHTML = `${icon(type === "error" ? "alert" : "checkCircle")}<span>${message}</span>`;
    wrap.appendChild(el);
    requestAnimationFrame(() => el.classList.add("show"));
    setTimeout(() => {
      el.classList.remove("show");
      setTimeout(() => el.remove(), 400);
    }, 3200);
  }

  /* ---------------------------------------------------------
   * 3. GIỎ HÀNG (localStorage) — hiệu ứng badge + toast
   * ------------------------------------------------------- */
  function getCart() {
    try {
      return JSON.parse(localStorage.getItem(CART_KEY)) || [];
    } catch (e) {
      return [];
    }
  }
  function saveCart(cart) {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    updateCartBadge();
  }
  function cartCount() {
    return getCart().reduce((sum, i) => sum + i.qty, 0);
  }
  function updateCartBadge() {
    const badge = $("#cartBadge");
    if (!badge) return;
    const count = cartCount();
    badge.textContent = count > 99 ? "99+" : count;
    badge.classList.toggle("show", count > 0);
  }
  function addToCart(book, btnEl) {
    const cart = getCart();
    const existing = cart.find((i) => i.id === book.id);
    if (existing) existing.qty += 1;
    else cart.push({ id: book.id, title: book.title, price: book.price, qty: 1 });
    saveCart(cart);
    showToast(`Đã thêm "${truncate(book.title, 38)}" vào giỏ hàng`);
    if (btnEl) {
      btnEl.classList.add("bump");
      setTimeout(() => btnEl.classList.remove("bump"), 300);
    }
    const badge = $("#cartBadge");
    if (badge) {
      badge.animate(
        [{ transform: "scale(1)" }, { transform: "scale(1.4)" }, { transform: "scale(1)" }],
        { duration: 350, easing: "ease-out" }
      );
    }
  }

  function truncate(str, n) {
    return str.length > n ? str.slice(0, n - 1).trim() + "…" : str;
  }

  /* ---------------------------------------------------------
   * 4. HEADER: sticky shadow, mobile menu, search redirect
   * ------------------------------------------------------- */
  function initHeader() {
    const header = $(".site-header");
    if (header) {
      const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
    }

    const toggle = $(".menu-toggle");
    const nav = $(".main-nav");
    if (toggle && nav) {
      toggle.addEventListener("click", () => {
        const open = nav.classList.toggle("mobile-open");
        toggle.innerHTML = icon(open ? "close" : "menu", "");
        toggle.setAttribute("aria-expanded", open);
      });
    }

    $$(".header-search-form").forEach((form) => {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const val = $("input", form).value.trim();
        window.location.href = PRODUCTS_URL + (val ? "?search=" + encodeURIComponent(val) : "");
      });
    });

    updateCartBadge();
  }

  /* ---------------------------------------------------------
   * 5. BACK TO TOP
   * ------------------------------------------------------- */
  function initBackToTop() {
    const btn = $(".back-to-top");
    if (!btn) return;
    window.addEventListener(
      "scroll",
      () => btn.classList.toggle("show", window.scrollY > 420),
      { passive: true }
    );
    btn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

  /* ---------------------------------------------------------
   * 6. SCROLL REVEAL (IntersectionObserver)
   * ------------------------------------------------------- */
  function initReveal(root) {
    const targets = $$("[data-reveal]", root);
    if (!targets.length) return;
    if (!("IntersectionObserver" in window)) {
      targets.forEach((t) => t.classList.add("in-view"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const delay = entry.target.dataset.revealDelay || 0;
            setTimeout(() => entry.target.classList.add("in-view"), delay);
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    targets.forEach((t) => io.observe(t));
  }

  /* ---------------------------------------------------------
   * 7. HERO CAROUSEL
   * ------------------------------------------------------- */
  function initCarousel() {
    const root = $(".hero");
    if (!root) return;
    const slides = $$(".carousel-slide", root);
    const dotsWrap = $(".carousel-dots", root);
    if (!slides.length) return;

    let index = slides.findIndex((s) => s.classList.contains("active"));
    if (index < 0) index = 0;
    let timer = null;

    if (dotsWrap) {
      dotsWrap.innerHTML = slides.map((_, i) => `<button aria-label="Slide ${i + 1}"></button>`).join("");
    }
    const dots = dotsWrap ? $$("button", dotsWrap) : [];

    function render() {
      slides.forEach((s, i) => s.classList.toggle("active", i === index));
      dots.forEach((d, i) => d.classList.toggle("active", i === index));
    }
    function go(i) {
      index = (i + slides.length) % slides.length;
      render();
    }
    function next() { go(index + 1); }
    function prev() { go(index - 1); }
    function play() {
      stop();
      timer = setInterval(next, 5500);
    }
    function stop() {
      if (timer) clearInterval(timer);
    }

    $(".carousel-next", root)?.addEventListener("click", () => { next(); play(); });
    $(".carousel-prev", root)?.addEventListener("click", () => { prev(); play(); });
    dots.forEach((d, i) => d.addEventListener("click", () => { go(i); play(); }));
    root.addEventListener("mouseenter", stop);
    root.addEventListener("mouseleave", play);

    // Vuốt cảm ứng (touch swipe) trên di động
    let startX = 0;
    root.addEventListener("touchstart", (e) => (startX = e.touches[0].clientX), { passive: true });
    root.addEventListener(
      "touchend",
      (e) => {
        const diff = e.changedTouches[0].clientX - startX;
        if (Math.abs(diff) > 40) diff < 0 ? next() : prev();
        play();
      },
      { passive: true }
    );

    render();
    play();
  }

  /* ---------------------------------------------------------
   * 8. MODAL XEM NHANH SẢN PHẨM
   * ------------------------------------------------------- */
  function ensureModal() {
    let overlay = $("#quickViewModal");
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.id = "quickViewModal";
    overlay.innerHTML = `
      <div class="modal-box" role="dialog" aria-modal="true">
        <button class="modal-close" aria-label="Đóng">${icon("close")}</button>
        <img src="" alt="" id="modalImg" />
        <div class="modal-info">
          <div class="product-cat" id="modalCat"></div>
          <h2 id="modalTitle"></h2>
          <p class="modal-author" id="modalAuthor"></p>
          <div class="modal-meta" id="modalMeta"></div>
          <div class="modal-price" id="modalPrice"></div>
          <button class="btn btn-primary btn-block" id="modalAddCart">${icon("cart")}<span>Thêm vào giỏ hàng</span></button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeModal();
    });
    $(".modal-close", overlay).addEventListener("click", closeModal);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeModal();
    });
    return overlay;
  }
  function closeModal() {
    const overlay = $("#quickViewModal");
    if (overlay) overlay.classList.remove("open");
    document.body.style.overflow = "";
  }
  function openModal(book) {
    const overlay = ensureModal();
    $("#modalImg", overlay).src = PRODUCT_IMG_BASE + book.image;
    $("#modalImg", overlay).alt = book.title;
    $("#modalCat", overlay).textContent = categoryName(book.categoryId);
    $("#modalTitle", overlay).textContent = book.title;
    $("#modalAuthor", overlay).textContent = "Tác giả: " + book.author;
    $("#modalMeta", overlay).innerHTML = `
      <span>Năm XB: ${book.year}</span>
      <span>${book.inStock ? "Còn hàng" : "Hết hàng"}</span>`;
    $("#modalPrice", overlay).textContent = formatPrice(book.price);
    const addBtn = $("#modalAddCart", overlay);
    addBtn.disabled = !book.inStock;
    addBtn.onclick = () => addToCart(book, addBtn);
    overlay.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  /* ---------------------------------------------------------
   * 9. PRODUCT CARD (dùng chung cho trang chủ & trang sản phẩm)
   * ------------------------------------------------------- */
  function productCardHTML(book) {
    const outOfStock = !book.inStock;
    return `
    <article class="product-card" data-reveal data-id="${book.id}">
      <div class="product-thumb">
        <span class="product-badge ${outOfStock ? "out" : ""}">${outOfStock ? "Hết hàng" : categoryName(book.categoryId)}</span>
        <div class="product-quick">
          <button class="js-quickview" title="Xem nhanh" aria-label="Xem nhanh">${icon("eye")}</button>
        </div>
        <img src="${PRODUCT_IMG_BASE}${book.image}" alt="${escapeHTML(book.title)}" loading="lazy"
             onerror="this.onerror=null; this.src='${LOGO_URL}'; this.style.objectFit='contain'; this.style.padding='20px'; this.style.background='#fff3d9';">
      </div>
      <div class="product-body">
        <div class="product-cat">${categoryName(book.categoryId)}</div>
        <h3 class="product-title">${escapeHTML(book.title)}</h3>
        <p class="product-author">${escapeHTML(book.author)}</p>
        <div class="product-foot">
          <div class="product-price">${formatPrice(book.price)}<small>${book.year}</small></div>
          <button class="add-cart-btn js-addcart" title="Thêm vào giỏ hàng" aria-label="Thêm vào giỏ hàng" ${outOfStock ? "disabled" : ""}>${icon("cart")}</button>
        </div>
      </div>
    </article>`;
  }

  function escapeHTML(str) {
    const d = document.createElement("div");
    d.textContent = str;
    return d.innerHTML;
  }

  function bindProductCardEvents(container, books) {
    $$(".js-addcart", container).forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.closest(".product-card").dataset.id);
        const book = books.find((b) => b.id === id);
        if (book && book.inStock) addToCart(book, btn);
      });
    });
    $$(".js-quickview", container).forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.closest(".product-card").dataset.id);
        const book = books.find((b) => b.id === id);
        if (book) openModal(book);
      });
    });
    $$(".product-thumb img", container).forEach((img) => {
      img.addEventListener("click", () => {
        const id = Number(img.closest(".product-card").dataset.id);
        const book = books.find((b) => b.id === id);
        if (book) openModal(book);
      });
    });
  }

  /* ---------------------------------------------------------
   * 10. TRANG CHỦ — sản phẩm mới nhất + danh mục nổi bật
   * ------------------------------------------------------- */
  async function initHomePage() {
    const grid = $("#newestGrid");
    const catGrid = $("#categoryGrid");
    if (!grid && !catGrid) return;

    try {
      const { categories, books } = await loadData();

      if (grid) {
        const newest = [...books]
          .sort((a, b) => b.year - a.year || b.id - a.id)
          .slice(0, 8);
        grid.innerHTML = newest.map(productCardHTML).join("");
        bindProductCardEvents(grid, books);
        initReveal(grid);
      }

      if (catGrid) {
        const CAT_ICONS = {
          1: '<path d="M12 3 1 8l11 5 9-4.1V15h2V8L12 3z"/><path d="M5 10.5V15c0 1.7 3.1 3 7 3s7-1.3 7-3v-4.5"/>',
          2: '<path d="M12 6c-2-1.6-4.5-2-8-2v14c3.5 0 6 .4 8 2 2-1.6 4.5-2 8-2V4c-3.5 0-6 .4-8 2z"/><line x1="12" y1="6" x2="12" y2="20"/>',
          3: '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12.5V17c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-4.5"/><line x1="22" y1="10" x2="22" y2="16"/>',
          4: '<path d="M9 2h6"/><path d="M10 2v6.2L4.5 18a2 2 0 0 0 1.7 3h11.6a2 2 0 0 0 1.7-3L14 8.2V2"/><line x1="7.5" y1="14" x2="16.5" y2="14"/>'
        };
        catGrid.innerHTML = categories
          .map((c) => {
            const count = books.filter((b) => b.categoryId === c.id).length;
            return `
            <a class="category-card" href="${PRODUCTS_URL}?category=${c.id}" data-reveal>
              <span class="icon">${icon2(CAT_ICONS[c.id] || CAT_ICONS[2])}</span>
              <span>
                <h3>${c.name}</h3>
                <span>${count} đầu sách</span>
              </span>
            </a>`;
          })
          .join("");
        initReveal(catGrid);
      }
    } catch (err) {
      console.error(err);
      if (grid) grid.innerHTML = `<p style="color:#d64545">Không thể tải dữ liệu sách. Vui lòng thử lại.</p>`;
    }
  }
  function icon2(pathData) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${pathData}</svg>`;
  }

  /* ---------------------------------------------------------
   * 11. TRANG SẢN PHẨM — lọc / tìm kiếm / sắp xếp / phân trang
   * ------------------------------------------------------- */
  async function initProductsPage() {
    const grid = $("#productsGrid");
    if (!grid) return;

    const tabsWrap = $("#categoryTabs");
    const sortSelect = $("#sortSelect");
    const searchInput = $("#productSearch");
    const resultsMeta = $("#resultsMeta");
    const pagination = $("#pagination");

    grid.innerHTML = Array.from({ length: 8 }).map(() => `
      <div class="skeleton-card">
        <div class="skeleton-thumb"></div>
        <div class="skeleton-line" style="width:80%"></div>
        <div class="skeleton-line" style="width:50%"></div>
      </div>`).join("");

    let categories = [], books = [];
    try {
      const data = await loadData();
      categories = data.categories;
      books = data.books;
    } catch (err) {
      grid.innerHTML = `<p style="color:#d64545">Không thể tải dữ liệu sách. Vui lòng thử lại sau.</p>`;
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const state = {
      category: params.get("category") || "all",
      search: params.get("search") || "",
      sort: "newest",
      page: 1
    };
    if (searchInput) searchInput.value = state.search;

    // ---- Tabs danh mục ----
    function renderTabs() {
      const all = [{ id: "all", name: "Tất cả" }, ...categories];
      tabsWrap.innerHTML = all
        .map((c) => {
          const count = c.id === "all" ? books.length : books.filter((b) => b.categoryId === c.id).length;
          const active = String(c.id) === String(state.category) ? "active" : "";
          return `<button class="${active}" data-cat="${c.id}">${c.name} <span style="opacity:.65">(${count})</span></button>`;
        })
        .join("");
      $$("button", tabsWrap).forEach((btn) => {
        btn.addEventListener("click", () => {
          state.category = btn.dataset.cat;
          state.page = 1;
          syncURL();
          renderTabs();
          renderGrid();
        });
      });
    }

    function syncURL() {
      const p = new URLSearchParams();
      if (state.category !== "all") p.set("category", state.category);
      if (state.search) p.set("search", state.search);
      const qs = p.toString();
      history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : ""));
    }

    function getFiltered() {
      let list = books.slice();
      if (state.category !== "all") list = list.filter((b) => b.categoryId === Number(state.category));
      if (state.search.trim()) {
        const q = state.search.trim().toLowerCase();
        list = list.filter((b) => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q));
      }
      switch (state.sort) {
        case "price-asc": list.sort((a, b) => a.price - b.price); break;
        case "price-desc": list.sort((a, b) => b.price - a.price); break;
        case "name-asc": list.sort((a, b) => a.title.localeCompare(b.title)); break;
        default: list.sort((a, b) => b.year - a.year || b.id - a.id);
      }
      return list;
    }

    function renderGrid() {
      const filtered = getFiltered();
      const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
      state.page = Math.min(state.page, totalPages);
      const start = (state.page - 1) * PAGE_SIZE;
      const pageItems = filtered.slice(start, start + PAGE_SIZE);

      resultsMeta.innerHTML = filtered.length
        ? `Tìm thấy <strong>${filtered.length}</strong> sản phẩm${state.search ? ` cho "<strong>${escapeHTML(state.search)}</strong>"` : ""}`
        : "";

      if (!pageItems.length) {
        grid.innerHTML = `
          <div class="empty-state" style="grid-column:1/-1">
            ${icon("inbox")}
            <h3>Không tìm thấy sản phẩm</h3>
            <p>Hãy thử từ khóa khác hoặc chọn danh mục khác nhé.</p>
          </div>`;
      } else {
        grid.innerHTML = pageItems.map(productCardHTML).join("");
        bindProductCardEvents(grid, books);
        initReveal(grid);
      }

      renderPagination(totalPages);
      grid.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function renderPagination(totalPages) {
      if (totalPages <= 1) {
        pagination.innerHTML = "";
        return;
      }
      let html = `<button data-p="${state.page - 1}" ${state.page === 1 ? "disabled" : ""} aria-label="Trang trước">${icon("chevronLeft")}</button>`;
      for (let i = 1; i <= totalPages; i++) {
        if (totalPages > 7 && Math.abs(i - state.page) > 2 && i !== 1 && i !== totalPages) {
          if (i === 2 || i === totalPages - 1) html += `<span style="padding:0 4px">…</span>`;
          continue;
        }
        html += `<button data-p="${i}" class="${i === state.page ? "active" : ""}">${i}</button>`;
      }
      html += `<button data-p="${state.page + 1}" ${state.page === totalPages ? "disabled" : ""} aria-label="Trang sau">${icon("chevronRight")}</button>`;
      pagination.innerHTML = html;
      $$("button[data-p]", pagination).forEach((btn) => {
        btn.addEventListener("click", () => {
          const p = Number(btn.dataset.p);
          if (p >= 1 && p <= totalPages) {
            state.page = p;
            renderGrid();
          }
        });
      });
    }

    if (sortSelect) {
      sortSelect.addEventListener("change", () => {
        state.sort = sortSelect.value;
        state.page = 1;
        renderGrid();
      });
    }
    if (searchInput) {
      searchInput.addEventListener(
        "input",
        debounce(() => {
          state.search = searchInput.value;
          state.page = 1;
          syncURL();
          renderGrid();
        }, 350)
      );
    }
    const searchForm = searchInput?.closest("form");
    if (searchForm) searchForm.addEventListener("submit", (e) => e.preventDefault());

    renderTabs();
    renderGrid();
  }

  /* ---------------------------------------------------------
   * 12. TRANG LIÊN HỆ — validate + giả lập gửi form
   * ------------------------------------------------------- */
  function initContactPage() {
    const form = $("#contactForm");
    if (!form) return;

    const fields = {
      name: { el: $("#cf-name"), validate: (v) => v.trim().length >= 2, msg: "Vui lòng nhập họ tên (tối thiểu 2 ký tự)." },
      email: { el: $("#cf-email"), validate: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()), msg: "Email không hợp lệ." },
      phone: { el: $("#cf-phone"), validate: (v) => v.trim() === "" || /^[0-9+\s]{9,12}$/.test(v.trim()), msg: "Số điện thoại không hợp lệ." },
      subject: { el: $("#cf-subject"), validate: (v) => v.trim() !== "", msg: "Vui lòng chọn chủ đề." },
      message: { el: $("#cf-message"), validate: (v) => v.trim().length >= 10, msg: "Nội dung cần tối thiểu 10 ký tự." }
    };

    function validateField(key) {
      const f = fields[key];
      if (!f.el) return true;
      const ok = f.validate(f.el.value);
      f.el.closest(".form-group").classList.toggle("has-error", !ok);
      return ok;
    }

    Object.keys(fields).forEach((key) => {
      const el = fields[key].el;
      if (!el) return;
      el.addEventListener("blur", () => validateField(key));
      el.addEventListener("input", () => {
        if (el.closest(".form-group").classList.contains("has-error")) validateField(key);
      });
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const results = Object.keys(fields).map(validateField);
      const allValid = results.every(Boolean);
      if (!allValid) {
        showToast("Vui lòng kiểm tra lại thông tin trong biểu mẫu.", "error");
        form.querySelector(".has-error input, .has-error select, .has-error textarea")?.focus();
        return;
      }

      const submitBtn = $("#cf-submit");
      submitBtn.disabled = true;
      const originalHTML = submitBtn.innerHTML;
      submitBtn.innerHTML = "Đang gửi…";

      const payload = Object.fromEntries(Object.keys(fields).map((k) => [k, fields[k].el?.value.trim() || ""]));

      // Gửi phản hồi lên server — lưu vào bảng feedback trong bookshop.db
      fetch(CONTACT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) {
            // Hiển thị lỗi validate phía server (nếu có) lên đúng field
            if (data.errors) {
              Object.keys(data.errors).forEach((key) => {
                const f = fields[key];
                if (f?.el) f.el.closest(".form-group").classList.add("has-error");
              });
            }
            throw new Error(data.message || "Gửi phản hồi thất bại. Vui lòng thử lại.");
          }
          $("#formSuccess").classList.add("show");
          showToast(data.message || "Gửi phản hồi thành công! Cảm ơn bạn đã liên hệ.");
          form.reset();
          Object.keys(fields).forEach((k) => fields[k].el?.closest(".form-group").classList.remove("has-error"));
          setTimeout(() => $("#formSuccess").classList.remove("show"), 6000);
        })
        .catch((err) => {
          showToast(err.message || "Không thể kết nối máy chủ. Vui lòng thử lại.", "error");
        })
        .finally(() => {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalHTML;
        });
    });
  }

  /* ---------------------------------------------------------
   * 12b. TRANG ĐĂNG KÝ — validate + gửi lên /api/register
   * ------------------------------------------------------- */
  function initRegisterPage() {
    const form = $("#registerForm");
    if (!form) return;

    const fields = {
      name: { el: $("#rg-name"), validate: (v) => v.trim().length >= 2, msg: "Vui lòng nhập họ tên (tối thiểu 2 ký tự)." },
      email: { el: $("#rg-email"), validate: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()), msg: "Email không hợp lệ." },
      phone: { el: $("#rg-phone"), validate: (v) => v.trim() === "" || /^[0-9+\s]{9,12}$/.test(v.trim()), msg: "Số điện thoại không hợp lệ." },
      password: { el: $("#rg-password"), validate: (v) => v.length >= 6, msg: "Mật khẩu cần tối thiểu 6 ký tự." },
      confirm_password: {
        el: $("#rg-confirm"),
        validate: (v) => v === (fields.password.el?.value || ""),
        msg: "Mật khẩu xác nhận không khớp."
      }
    };

    function validateField(key) {
      const f = fields[key];
      if (!f.el) return true;
      const ok = f.validate(f.el.value);
      f.el.closest(".form-group").classList.toggle("has-error", !ok);
      return ok;
    }

    Object.keys(fields).forEach((key) => {
      const el = fields[key].el;
      if (!el) return;
      el.addEventListener("blur", () => validateField(key));
      el.addEventListener("input", () => {
        if (el.closest(".form-group").classList.contains("has-error")) validateField(key);
      });
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const results = Object.keys(fields).map(validateField);
      if (!results.every(Boolean)) {
        showToast("Vui lòng kiểm tra lại thông tin trong biểu mẫu.", "error");
        form.querySelector(".has-error input")?.focus();
        return;
      }

      const submitBtn = $("#rg-submit");
      submitBtn.disabled = true;
      const originalHTML = submitBtn.innerHTML;
      submitBtn.innerHTML = "Đang đăng ký…";

      const payload = Object.fromEntries(Object.keys(fields).map((k) => [k, fields[k].el?.value.trim() || ""]));
      // Mật khẩu không trim (giữ nguyên ký tự người dùng nhập)
      payload.password = fields.password.el.value;
      payload.confirm_password = fields.confirm_password.el.value;

      fetch(REGISTER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) {
            if (data.errors) {
              Object.keys(data.errors).forEach((key) => {
                const f = fields[key];
                if (f?.el) f.el.closest(".form-group").classList.add("has-error");
              });
            }
            throw new Error(data.message || "Đăng ký thất bại. Vui lòng thử lại.");
          }
          $("#formSuccess").classList.add("show");
          showToast(data.message || "Đăng ký thành công!");
          form.reset();
          setTimeout(() => { window.location.href = data.redirect || HOME_URL; }, 900);
        })
        .catch((err) => {
          showToast(err.message || "Không thể kết nối máy chủ. Vui lòng thử lại.", "error");
        })
        .finally(() => {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalHTML;
        });
    });
  }

  /* ---------------------------------------------------------
   * 12c. TRANG ĐĂNG NHẬP — validate + gửi lên /api/login
   * ------------------------------------------------------- */
  function initLoginPage() {
    const form = $("#loginForm");
    if (!form) return;

    const fields = {
      email: { el: $("#lg-email"), validate: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()), msg: "Email không hợp lệ." },
      password: { el: $("#lg-password"), validate: (v) => v.length > 0, msg: "Vui lòng nhập mật khẩu." }
    };

    function validateField(key) {
      const f = fields[key];
      if (!f.el) return true;
      const ok = f.validate(f.el.value);
      f.el.closest(".form-group").classList.toggle("has-error", !ok);
      return ok;
    }

    Object.keys(fields).forEach((key) => {
      const el = fields[key].el;
      if (!el) return;
      el.addEventListener("blur", () => validateField(key));
      el.addEventListener("input", () => {
        if (el.closest(".form-group").classList.contains("has-error")) validateField(key);
      });
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const results = Object.keys(fields).map(validateField);
      if (!results.every(Boolean)) {
        showToast("Vui lòng nhập email và mật khẩu.", "error");
        form.querySelector(".has-error input")?.focus();
        return;
      }

      const submitBtn = $("#lg-submit");
      submitBtn.disabled = true;
      const originalHTML = submitBtn.innerHTML;
      submitBtn.innerHTML = "Đang đăng nhập…";

      const payload = {
        email: fields.email.el.value.trim(),
        password: fields.password.el.value
      };

      fetch(LOGIN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) {
            if (data.errors) {
              Object.keys(data.errors).forEach((key) => {
                const f = fields[key];
                if (f?.el) f.el.closest(".form-group").classList.add("has-error");
              });
            }
            throw new Error(data.message || "Đăng nhập thất bại. Vui lòng thử lại.");
          }
          $("#formSuccess").classList.add("show");
          showToast(data.message || "Đăng nhập thành công!");
          form.reset();
          setTimeout(() => { window.location.href = data.redirect || HOME_URL; }, 700);
        })
        .catch((err) => {
          showToast(err.message || "Không thể kết nối máy chủ. Vui lòng thử lại.", "error");
        })
        .finally(() => {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalHTML;
        });
    });
  }

  /* ---------------------------------------------------------
   * 13. NEWSLETTER (trang chủ)
   * ------------------------------------------------------- */
  function initNewsletter() {
    const form = $("#newsletterForm");
    if (!form) return;
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = $("input", form);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value.trim())) {
        showToast("Vui lòng nhập email hợp lệ.", "error");
        return;
      }
      showToast("Cảm ơn bạn đã đăng ký nhận bản tin!");
      form.reset();
    });
  }

  /* ---------------------------------------------------------
   * 14. PAGE LOADER
   * ------------------------------------------------------- */
  function hideLoader() {
    const loader = $(".page-loader");
    if (loader) setTimeout(() => loader.classList.add("hide"), 250);
  }

  /* ---------------------------------------------------------
   * INIT
   * ------------------------------------------------------- */
  document.addEventListener("DOMContentLoaded", () => {
    initHeader();
    initBackToTop();
    initCarousel();
    initNewsletter();
    initContactPage();
    initRegisterPage();
    initLoginPage();
    initReveal(document);
    Promise.all([initHomePage(), initProductsPage()]).finally(hideLoader);
    if (!$("#newestGrid") && !$("#productsGrid")) hideLoader();
  });
})();
