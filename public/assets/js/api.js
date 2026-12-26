/* =====================================================================
   Algofort Mobile Accessories — Shared Frontend Core
===================================================================== */
(function () {
  const CART_KEY = 'af_cart_v1';
  const WISH_KEY = 'af_wishlist_v1';

  const RBZ = {
    settings: {
      storeName: 'Algofort',
      tagline: 'Premium Mobile Accessories',
      announcementText: 'Free Nationwide Delivery on orders above Rs. 5,000 • Use code MOBILE10 for 10% OFF!',
      currency: 'Rs.',
      phone: '+92 300 1234567',
      email: 'support@algofort.store',
      address: 'Hall Road Tech Plaza, Lahore, Pakistan',
      freeShippingThreshold: 5000,
      flatShippingFee: 250
    },
    categories: [],
    brands: [],
    bootPromise: null,

    async api(url, options = {}) {
      const headers = { ...(options.headers || {}) };
      if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
        headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(options.body);
      }
      const res = await fetch(url, { ...options, headers, credentials: 'same-origin' });
      const data = await res.json().catch(() => ({ ok: false, error: 'Unexpected server response' }));
      if (!res.ok || data.ok === false) {
        const err = new Error(data.error || `Request failed (${res.status})`);
        err.status = res.status;
        throw err;
      }
      return data;
    },

    async bootstrap() {
      if (this.bootPromise) return this.bootPromise;
      this.bootPromise = this.api('/api/bootstrap')
        .then((data) => {
          this.settings = { ...this.settings, ...(data.settings || {}) };
          this.categories = data.categories || [];
          this.brands = data.brands || [];
          return data;
        })
        .catch(() => ({ settings: this.settings, categories: [], brands: [] }));
      return this.bootPromise;
    },

    formatPrice(amount) {
      const n = Math.round(Number(amount || 0));
      return `${this.settings.currency || 'Rs.'} ${n.toLocaleString('en-US')}`;
    },

    escapeHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    // ---------- Cart ----------
    getCart() {
      try {
        const raw = localStorage.getItem(CART_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    },

    saveCart(items) {
      localStorage.setItem(CART_KEY, JSON.stringify(items));
      this.updateHeaderCounts();
      this.renderCartDrawer();
      window.dispatchEvent(new CustomEvent('rbz:cart-updated', { detail: items }));
    },

    addToCart(product, qty = 1, variant = '') {
      const cart = this.getCart();
      const chosenVariant = variant || (product.variants && product.variants[0]) || 'Standard';
      const price = Number(product.effectivePrice || (product.salePrice > 0 && product.salePrice < product.price ? product.salePrice : product.price));
      const idx = cart.findIndex((i) => i.productId === product.id && i.variant === chosenVariant);
      if (idx > -1) {
        cart[idx].qty = Math.min(Number(product.stock || 99), cart[idx].qty + Number(qty || 1));
      } else {
        cart.push({
          productId: product.id,
          slug: product.slug,
          name: product.name,
          image: product.image,
          variant: chosenVariant,
          price,
          maxStock: Number(product.stock || 99),
          qty: Math.min(Number(product.stock || 99), Math.max(1, Number(qty || 1)))
        });
      }
      this.saveCart(cart);
      this.toast(`Added "${product.name}" to cart`, 'success');
    },

    updateCartQty(productId, variant, qty) {
      const cart = this.getCart();
      const idx = cart.findIndex((i) => i.productId === productId && i.variant === variant);
      if (idx === -1) return;
      const next = Math.max(0, Math.floor(Number(qty || 0)));
      if (next <= 0) cart.splice(idx, 1);
      else cart[idx].qty = Math.min(cart[idx].maxStock || 99, next);
      this.saveCart(cart);
    },

    removeFromCart(productId, variant) {
      const cart = this.getCart().filter((i) => !(i.productId === productId && i.variant === variant));
      this.saveCart(cart);
    },

    clearCart() { this.saveCart([]); },

    cartTotals() {
      const cart = this.getCart();
      const count = cart.reduce((s, i) => s + Number(i.qty || 0), 0);
      const subtotal = cart.reduce((s, i) => s + Number(i.price || 0) * Number(i.qty || 0), 0);
      const threshold = Number(this.settings.freeShippingThreshold ?? 5000);
      const flat = Number(this.settings.flatShippingFee ?? 250);
      const shipping = subtotal === 0 ? 0 : (subtotal >= threshold ? 0 : flat);
      return { count, subtotal, shipping, total: subtotal + shipping };
    },

    // ---------- Wishlist ----------
    getWishlist() {
      try {
        const raw = localStorage.getItem(WISH_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    },

    isWishlisted(productId) {
      return this.getWishlist().some((w) => w.id === productId);
    },

    toggleWishlist(product) {
      let list = this.getWishlist();
      const exists = list.some((w) => w.id === product.id);
      if (exists) {
        list = list.filter((w) => w.id !== product.id);
        this.toast('Removed from wishlist', 'info');
      } else {
        list.unshift({
          id: product.id,
          slug: product.slug,
          name: product.name,
          image: product.image,
          price: product.effectivePrice || product.salePrice || product.price,
          categoryName: product.categoryName || ''
        });
        this.toast('Saved to wishlist', 'success');
      }
      localStorage.setItem(WISH_KEY, JSON.stringify(list));
      this.updateHeaderCounts();
      return !exists;
    },

    // Modern Duotone Iconsax / Phosphor-style SVG icons
    icon(name, cls = '') {
      const paths = {
        search: '<circle class="duotone" cx="11" cy="11" r="7"/><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
        heart: '<path class="duotone" d="M19.5 12.6 12 20l-7.5-7.4A5 5 0 0 1 12 6.2a5 5 0 0 1 7.5 6.4Z"/><path d="M19.5 12.6 12 20l-7.5-7.4A5 5 0 0 1 12 6.2a5 5 0 0 1 7.5 6.4Z"/>',
        bag: '<path class="duotone" d="M6 8h12l1.2 12H4.8L6 8Z"/><path d="M6 8h12l1.2 12H4.8L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
        sliders: '<circle class="duotone" cx="7" cy="9" r="2.2"/><circle class="duotone" cx="17" cy="15" r="2.2"/><path d="M4 9h1M9.2 9H20M4 15h10.8M19.2 15H20"/><circle cx="7" cy="9" r="2.2"/><circle cx="17" cy="15" r="2.2"/>',
        package: '<path class="duotone" d="M12 2.8 20 7.2v9.6L12 21.2 4 16.8V7.2l8-4.4Z"/><path d="M12 2.8 20 7.2v9.6L12 21.2 4 16.8V7.2l8-4.4Z"/><path d="m4 7.2 8 4.6 8-4.6M12 11.8v9.4"/>',
        shield: '<path class="duotone" d="M12 2.8 19.5 6v6c0 4.6-3.2 7.8-7.5 9.2C7.7 19.8 4.5 16.6 4.5 12V6L12 2.8Z"/><path d="M12 2.8 19.5 6v6c0 4.6-3.2 7.8-7.5 9.2C7.7 19.8 4.5 16.6 4.5 12V6L12 2.8Z"/><path d="m9 12.2 2 2 4-4.2"/>',
        phone: '<path class="duotone" d="M6.8 3.5h3l1.4 4.2-2 1.6a13 13 0 0 0 5.5 5.5l1.6-2 4.2 1.4v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.8 5.7a2 2 0 0 1 2-2.2Z"/><path d="M6.8 3.5h3l1.4 4.2-2 1.6a13 13 0 0 0 5.5 5.5l1.6-2 4.2 1.4v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.8 5.7a2 2 0 0 1 2-2.2Z"/>',
        zap: '<path class="duotone" d="M13 2.5 4.2 13.2h6.6l-.8 8.3 9.8-10.7h-6.6l-.2-8.3Z"/><path d="M13 2.5 4.2 13.2h6.6l-.8 8.3 9.8-10.7h-6.6l-.2-8.3Z"/>',
        truck: '<path class="duotone" d="M2.5 6.5h11.5v10H2.5v-10ZM14 9.5h4.2l2.8 3v4H14v-7Z"/><path d="M2.5 6.5h11.5v10H2.5v-10ZM14 9.5h4.2l2.8 3v4H14v-7Z"/><circle cx="7" cy="17.2" r="2.2" fill="#fff"/><circle cx="17.5" cy="17.2" r="2.2" fill="#fff"/>',
        map: '<path class="duotone" d="M12 21s7-5.9 7-11a7 7 0 1 0-14 0c0 5.1 7 11 7 11Z"/><path d="M12 21s7-5.9 7-11a7 7 0 1 0-14 0c0 5.1 7 11 7 11Z"/><circle cx="12" cy="10" r="2.6"/>',
        mail: '<rect class="duotone" x="3" y="5" width="18" height="14" rx="3"/><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 5.8L20 7"/>',
        clock: '<circle class="duotone" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>',
        x: '<path d="M18 6 6 18M6 6l12 12"/>',
        trash: '<path class="duotone" d="M6 7h12l-1 13H7L6 7Z"/><path d="M4 7h16M9 7V4.5h6V7M6 7l1 13h10l1-13"/>',
        check: '<circle class="duotone" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="m8.8 12.2 2.2 2.2 4.4-4.6"/>',
        alert: '<circle class="duotone" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>'
      };
      return `<svg class="rbz-ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.zap}</svg>`;
    },

    // ---------- Toast ----------
    toast(message, type = 'success') {
      let wrap = document.querySelector('.rbz-toast-wrap');
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.className = 'rbz-toast-wrap';
        document.body.appendChild(wrap);
      }
      const el = document.createElement('div');
      el.className = `rbz-toast ${type}`;
      const icon = type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle';
      el.innerHTML = `<i class="fas ${icon}"></i><span>${this.escapeHtml(message)}</span>`;
      wrap.appendChild(el);
      setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(10px)';
        setTimeout(() => el.remove(), 220);
      }, 2800);
    },

    // ---------- Product Card HTML ----------
    productCardHTML(p) {
      const hasSale = p.salePrice > 0 && p.salePrice < p.price;
      const eff = hasSale ? p.salePrice : p.price;
      const pct = hasSale ? Math.round(((p.price - p.salePrice) / p.price) * 100) : 0;
      const out = Number(p.stock) <= 0;
      const low = !out && Number(p.stock) <= 8;
      const wished = this.isWishlisted(p.id);
      const badgeClass = (p.badge || '').toLowerCase().includes('new')
        ? 'new'
        : (p.badge || '').toLowerCase().includes('best')
          ? 'best'
          : 'hot';
      const starsCount = Math.round(Number(p.rating || 4.8));
      const stars = '★'.repeat(starsCount) + '☆'.repeat(Math.max(0, 5 - starsCount));

      return `
        <article class="rbz-product-card" data-product-id="${this.escapeHtml(p.id)}">
          <div class="rbz-product-thumb">
            <div class="rbz-badges">
              ${p.badge ? `<span class="rbz-badge ${badgeClass}">${this.escapeHtml(p.badge)}</span>` : ''}
              ${pct > 0 ? `<span class="rbz-badge sale">-${pct}%</span>` : ''}
            </div>
            <button type="button" class="rbz-wish-btn ${wished ? 'active' : ''}" data-wish="${this.escapeHtml(p.id)}" title="Wishlist">
              ${this.icon('heart')}
            </button>
            <a href="/product/${encodeURIComponent(p.slug)}" style="width:100%;height:100%;display:block;">
              <img src="${this.escapeHtml(p.image)}" alt="${this.escapeHtml(p.name)}" loading="lazy" />
            </a>
          </div>
          <div class="rbz-product-body">
            <div class="rbz-product-cat">${this.escapeHtml(p.categoryName || p.brand || 'Accessory')}</div>
            <h3 class="rbz-product-title">
              <a href="/product/${encodeURIComponent(p.slug)}">${this.escapeHtml(p.name)}</a>
            </h3>
            <div class="rbz-rating-row">
              <span class="rbz-stars">${stars}</span>
              <span>(${Number(p.reviewsCount || 0)})</span>
              <span class="rbz-stock-pill ${out ? 'out' : low ? 'low' : ''}">
                ${out ? 'Sold Out' : low ? `Only ${p.stock} left` : 'In Stock'}
              </span>
            </div>
            <div class="rbz-price-row">
              <span class="rbz-price-now">${this.formatPrice(eff)}</span>
              ${hasSale ? `<span class="rbz-price-old">${this.formatPrice(p.price)}</span>` : ''}
            </div>
            <div class="rbz-card-actions">
              <button type="button" class="rbz-add-cart-btn" data-add-cart="${this.escapeHtml(p.id)}" ${out ? 'disabled' : ''}>
                ${this.icon('bag')} ${out ? 'Out of Stock' : 'Add to Cart'}
              </button>
            </div>
          </div>
        </article>
      `;
    },

    bindProductGridEvents(container, productList) {
      if (!container) return;
      const map = new Map(productList.map((p) => [p.id, p]));
      container.addEventListener('click', (e) => {
        const addBtn = e.target.closest('[data-add-cart]');
        if (addBtn) {
          const p = map.get(addBtn.getAttribute('data-add-cart'));
          if (p) this.addToCart(p, 1);
          return;
        }
        const wishBtn = e.target.closest('[data-wish]');
        if (wishBtn) {
          const p = map.get(wishBtn.getAttribute('data-wish'));
          if (!p) return;
          const active = this.toggleWishlist(p);
          wishBtn.classList.toggle('active', active);
          const icon = wishBtn.querySelector('i');
          if (icon) icon.className = `${active ? 'fas' : 'far'} fa-heart`;
        }
      });
    },

    // ---------- Shared Header & Footer ----------
    async mountLayout(activeNav = 'home') {
      await this.bootstrap();
      const s = this.settings;
      const headerHost = document.getElementById('rbz-header-root');
      if (headerHost) {
        const catOptions = this.categories
          .map((c) => `<option value="${this.escapeHtml(c.slug)}">${this.escapeHtml(c.name)}</option>`)
          .join('');
        const shortNavNames = {
          'earbuds-audio': 'Earbuds',
          'headphones': 'Headphones',
          'smart-watches': 'Watches',
          'chargers-cables': 'Chargers',
          'cases-protection': 'Cases',
          'mobile-gaming': 'Gaming',
          'power-banks': 'Power Banks'
        };
        const navCats = this.categories
          .map((c) => `<a href="/shop?category=${encodeURIComponent(c.slug)}" class="${activeNav === c.slug ? 'active' : ''}">${this.escapeHtml(shortNavNames[c.slug] || c.name)}</a>`)
          .join('');

        headerHost.innerHTML = `
          <div class="rbz-topbar">
            <div class="rbz-container rbz-topbar-inner">
              <div class="rbz-topbar-msg">
                <span class="rbz-topbar-badge">${this.icon('truck')} Free Delivery</span>
                <span class="rbz-topbar-text">${this.escapeHtml(s.announcementText)}</span>
              </div>
              <div class="rbz-topbar-links">
                <a href="/track-order">${this.icon('package')} Track Order</a>
                <a href="/admin">${this.icon('shield')} Admin Panel</a>
              </div>
            </div>
          </div>
          <header class="rbz-header">
            <div class="rbz-container">
              <div class="rbz-header-main">
                <a href="/" class="rbz-logo" aria-label="Algofort Home">
                  <img src="/assets/images/algofort-logo.png?v=4" alt="ALGOFORT" style="height:28px;width:auto;" />
                </a>
                <div class="rbz-search-wrap">
                  <form class="rbz-search-form" id="rbz-global-search-form">
                    <input type="text" id="rbz-global-search-input" placeholder="Search earbuds, chargers, MagSafe cases, power banks..." autocomplete="off" />
                    <select id="rbz-global-search-cat" aria-label="Category">
                      <option value="all">All</option>
                      ${catOptions}
                    </select>
                    <button type="submit" aria-label="Search">${this.icon('search')}</button>
                  </form>
                  <div class="rbz-search-results" id="rbz-live-search-results"></div>
                </div>
                <div class="rbz-header-actions">
                  <a href="/track-order?tab=wishlist" class="rbz-action-btn" title="Wishlist">
                    <span class="rbz-action-icon">
                      ${this.icon('heart')}
                      <span class="rbz-badge-count" id="rbz-wish-count">0</span>
                    </span>
                    <span class="rbz-action-label">Wishlist</span>
                  </a>
                  <button type="button" class="rbz-action-btn" id="rbz-open-cart-drawer" title="Cart">
                    <span class="rbz-action-icon">
                      ${this.icon('bag')}
                      <span class="rbz-badge-count" id="rbz-cart-count">0</span>
                    </span>
                    <span class="rbz-action-label">Cart</span>
                  </button>
                  <a href="/admin" class="rbz-action-btn rbz-admin-pill">
                    ${this.icon('sliders')}
                    <span class="rbz-action-label">Admin</span>
                  </a>
                </div>
              </div>
            </div>
            <nav class="rbz-navbar">
              <div class="rbz-container rbz-navbar-inner">
                <div class="rbz-nav-links">
                  <a href="/" class="${activeNav === 'home' ? 'active' : ''}">Home</a>
                  <a href="/shop" class="${activeNav === 'shop' ? 'active' : ''}">Shop</a>
                  ${navCats}
                  <a href="/shop?sort=discount" class="rbz-nav-hot">${this.icon('zap')} Deals</a>
                  <a href="/track-order" class="${activeNav === 'track' ? 'active' : ''}">Track</a>
                </div>
                <div class="rbz-nav-support">
                  ${this.icon('phone')}
                  <span>${this.escapeHtml(s.phone)}</span>
                </div>
              </div>
            </nav>
          </header>
        `;
        this.bindLiveSearch();
      }

      const footerHost = document.getElementById('rbz-footer-root');
      if (footerHost) {
        const footerCats = this.categories.slice(0, 6)
          .map((c) => `<li><a href="/shop?category=${encodeURIComponent(c.slug)}">${this.escapeHtml(c.name)}</a></li>`)
          .join('');
        footerHost.innerHTML = `
          <div class="rbz-footer-shell">
            <div class="rbz-container">
              <div class="rbz-footer-cta-bar">
                <div>
                  <div class="rbz-footer-cta-kicker">${this.icon('zap')} Algofort Exclusive</div>
                  <h3>Get 10% off your first accessory order</h3>
                  <p>Join our VIP list &amp; use promo code <strong style="color:#A7F3D0;">MOBILE10</strong> at checkout.</p>
                </div>
                <form class="rbz-footer-sub-form" onsubmit="event.preventDefault(); RBZ.toast('Subscribed to Algofort deals!', 'success'); this.reset();">
                  <input type="email" required placeholder="Enter your email address..." />
                  <button type="submit" class="rbz-btn rbz-btn-light rbz-btn-sm">Subscribe</button>
                </form>
              </div>
            </div>
            <footer class="rbz-footer">
              <div class="rbz-container">
                <div class="rbz-footer-grid">
                  <div>
                    <img src="/assets/images/algofort-logo-white.png?v=4" alt="ALGOFORT" class="rbz-footer-logo" />
                    <p style="font-size:13.5px;color:rgba(255,255,255,0.74);max-width:320px;margin:0;line-height:1.7;">
                      Precision-crafted mobile accessories — fast GaN charging, magnetic power banks, ANC audio &amp; drop-tested protection delivered across Pakistan.
                    </p>
                    <div class="rbz-footer-socials">
                      <a href="#" class="rbz-social-pill" aria-label="Instagram" onclick="event.preventDefault();"><svg class="rbz-ic" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg></a>
                      <a href="#" class="rbz-social-pill" aria-label="Facebook" onclick="event.preventDefault();"><svg class="rbz-ic" viewBox="0 0 24 24"><path d="M15 3h-3a4 4 0 0 0-4 4v3H5v4h3v7h4v-7h3l1-4h-4V7a1 1 0 0 1 1-1h2V3Z"/></svg></a>
                      <a href="#" class="rbz-social-pill" aria-label="WhatsApp" onclick="event.preventDefault();">${this.icon('phone')}</a>
                      <a href="#" class="rbz-social-pill" aria-label="Email" onclick="event.preventDefault();">${this.icon('mail')}</a>
                    </div>
                  </div>
                  <div>
                    <h4>Accessories</h4>
                    <ul class="rbz-footer-links">${footerCats}</ul>
                  </div>
                  <div>
                    <h4>Quick Links</h4>
                    <ul class="rbz-footer-links">
                      <li><a href="/shop">Shop All Products</a></li>
                      <li><a href="/shop?sort=discount">Flash Deals</a></li>
                      <li><a href="/cart">Shopping Cart</a></li>
                      <li><a href="/checkout">Checkout</a></li>
                      <li><a href="/track-order">Track Order</a></li>
                      <li><a href="/admin">Admin Dashboard</a></li>
                    </ul>
                  </div>
                  <div>
                    <h4>Contact &amp; Support</h4>
                    <div class="rbz-footer-contact-row">${this.icon('map')}<span>${this.escapeHtml(s.address)}</span></div>
                    <div class="rbz-footer-contact-row">${this.icon('phone')}<span>${this.escapeHtml(s.phone)}</span></div>
                    <div class="rbz-footer-contact-row">${this.icon('mail')}<span>${this.escapeHtml(s.email)}</span></div>
                    <div class="rbz-footer-contact-row">${this.icon('clock')}<span>Mon – Sat: 10:00 AM – 9:00 PM</span></div>
                  </div>
                </div>
                <div class="rbz-footer-bottom">
                  <div>© ${new Date().getFullYear()} <strong style="color:#fff;">Algofort</strong>. All rights reserved. Built exclusively for Mobile Accessories.</div>
                  <div class="rbz-footer-pay-pill">
                    <img src="/assets/images/footer-payment-img.png" alt="Payment Methods" onerror="this.parentElement.style.display='none'" />
                  </div>
                </div>
              </div>
            </footer>
          </div>
        `;
      }

      this.ensureCartDrawer();
      this.updateHeaderCounts();
    },

    bindLiveSearch() {
      const form = document.getElementById('rbz-global-search-form');
      const input = document.getElementById('rbz-global-search-input');
      const cat = document.getElementById('rbz-global-search-cat');
      const results = document.getElementById('rbz-live-search-results');
      if (!form || !input || !results) return;

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const q = input.value.trim();
        const c = cat.value;
        const params = new URLSearchParams();
        if (q) params.set('search', q);
        if (c && c !== 'all') params.set('category', c);
        window.location.href = `/shop${params.toString() ? `?${params}` : ''}`;
      });

      let timer = null;
      input.addEventListener('input', () => {
        clearTimeout(timer);
        const q = input.value.trim();
        if (q.length < 2) { results.classList.remove('open'); return; }
        timer = setTimeout(async () => {
          try {
            const c = cat.value !== 'all' ? `&category=${encodeURIComponent(cat.value)}` : '';
            const data = await this.api(`/api/products?search=${encodeURIComponent(q)}&limit=6${c}`);
            if (!data.products.length) {
              results.innerHTML = `<div style="padding:14px;font-size:13px;color:#6B7F76;text-align:center;">No accessories found for "${this.escapeHtml(q)}"</div>`;
            } else {
              results.innerHTML = data.products
                .map((p) => `
                  <a href="/product/${encodeURIComponent(p.slug)}" class="rbz-search-item">
                    <img src="${this.escapeHtml(p.image)}" alt="${this.escapeHtml(p.name)}" />
                    <div class="rbz-search-item-info">
                      <strong>${this.escapeHtml(p.name)}</strong>
                      <span>${this.escapeHtml(p.categoryName)} • ${this.escapeHtml(p.brand)}</span>
                    </div>
                    <div class="rbz-search-item-price">${this.formatPrice(p.effectivePrice)}</div>
                  </a>
                `)
                .join('');
            }
            results.classList.add('open');
          } catch {}
        }, 200);
      });

      document.addEventListener('click', (e) => {
        if (!e.target.closest('.rbz-search-wrap')) results.classList.remove('open');
      });
    },

    ensureCartDrawer() {
      if (!document.getElementById('rbz-cart-drawer')) {
        const div = document.createElement('div');
        div.innerHTML = `
          <div class="rbz-drawer-backdrop" id="rbz-drawer-backdrop"></div>
          <aside class="rbz-drawer" id="rbz-cart-drawer" aria-label="Shopping Cart">
            <div class="rbz-drawer-head">
              <h3>Your Cart (<span id="rbz-drawer-count">0</span>)</h3>
              <button type="button" id="rbz-close-cart-drawer" style="border:1px solid #E1EAE5;background:#fff;width:34px;height:34px;border-radius:9px;cursor:pointer;color:#0F1F18;">
                <i class="fas fa-times"></i>
              </button>
            </div>
            <div class="rbz-drawer-body" id="rbz-drawer-items"></div>
            <div class="rbz-drawer-foot" id="rbz-drawer-foot"></div>
          </aside>
        `;
        document.body.appendChild(div);
        document.getElementById('rbz-close-cart-drawer').onclick = () => this.closeCartDrawer();
        document.getElementById('rbz-drawer-backdrop').onclick = () => this.closeCartDrawer();
      }
      const openBtn = document.getElementById('rbz-open-cart-drawer');
      if (openBtn) openBtn.onclick = () => this.openCartDrawer();
      this.renderCartDrawer();
    },

    openCartDrawer() {
      this.renderCartDrawer();
      document.getElementById('rbz-cart-drawer')?.classList.add('open');
      document.getElementById('rbz-drawer-backdrop')?.classList.add('open');
    },

    closeCartDrawer() {
      document.getElementById('rbz-cart-drawer')?.classList.remove('open');
      document.getElementById('rbz-drawer-backdrop')?.classList.remove('open');
    },

    renderCartDrawer() {
      const body = document.getElementById('rbz-drawer-items');
      const foot = document.getElementById('rbz-drawer-foot');
      const countEl = document.getElementById('rbz-drawer-count');
      if (!body || !foot) return;
      const cart = this.getCart();
      const totals = this.cartTotals();
      if (countEl) countEl.textContent = totals.count;

      if (!cart.length) {
        body.innerHTML = `
          <div class="rbz-empty">
            <i class="fas fa-shopping-bag"></i>
            <p><strong>Your cart is empty</strong></p>
            <p style="font-size:13px;">Browse Algofort mobile accessories to get started.</p>
            <a href="/shop" class="rbz-btn rbz-btn-primary rbz-btn-sm">Browse Store</a>
          </div>
        `;
        foot.innerHTML = '';
        return;
      }

      const threshold = Number(this.settings.freeShippingThreshold ?? 5000);
      const remaining = Math.max(0, threshold - totals.subtotal);
      const pct = Math.min(100, Math.round((totals.subtotal / Math.max(1, threshold)) * 100));
      const shipBarHTML = `
        <div class="rbz-ship-bar ${remaining === 0 ? 'unlocked' : ''}">
          <div class="rbz-ship-bar-text">
            ${this.icon(remaining === 0 ? 'check' : 'truck')}
            <span>${remaining === 0 ? 'You unlocked <strong>FREE Delivery!</strong>' : `Add <strong>${this.formatPrice(remaining)}</strong> more for <strong>FREE Delivery</strong>`}</span>
          </div>
          <div class="rbz-ship-track"><div class="rbz-ship-fill" style="width:${pct}%"></div></div>
        </div>
      `;

      body.innerHTML = shipBarHTML + cart
        .map((item) => `
          <div class="rbz-mini-item">
            <img src="${this.escapeHtml(item.image)}" alt="${this.escapeHtml(item.name)}" />
            <div class="rbz-mini-info">
              <div class="rbz-mini-top">
                <a href="/product/${encodeURIComponent(item.slug || item.productId)}" class="rbz-mini-title">${this.escapeHtml(item.name)}</a>
                <button type="button" class="rbz-mini-del" onclick="RBZ.removeFromCart('${this.escapeHtml(item.productId)}','${this.escapeHtml(item.variant)}')" title="Remove item" aria-label="Remove item">
                  ${this.icon('trash')}
                </button>
              </div>
              <span class="rbz-mini-variant">${this.escapeHtml(item.variant)}</span>
              <div class="rbz-mini-bottom">
                <span class="rbz-mini-price">${this.formatPrice(item.price * item.qty)}</span>
                <div class="rbz-mini-qty">
                  <button type="button" onclick="RBZ.updateCartQty('${this.escapeHtml(item.productId)}','${this.escapeHtml(item.variant)}',${item.qty - 1})" aria-label="Decrease">−</button>
                  <span>${item.qty}</span>
                  <button type="button" onclick="RBZ.updateCartQty('${this.escapeHtml(item.productId)}','${this.escapeHtml(item.variant)}',${item.qty + 1})" aria-label="Increase">+</button>
                </div>
              </div>
            </div>
          </div>
        `)
        .join('');

      foot.innerHTML = `
        <div class="rbz-summary-row"><span>Subtotal</span><strong>${this.formatPrice(totals.subtotal)}</strong></div>
        <div class="rbz-summary-row"><span>Shipping</span><strong>${totals.shipping === 0 ? '<span style="color:#0B6E4F;">FREE</span>' : this.formatPrice(totals.shipping)}</strong></div>
        <div class="rbz-summary-row total"><span>Total</span><span>${this.formatPrice(totals.total)}</span></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px;">
          <a href="/cart" class="rbz-btn rbz-btn-outline rbz-btn-block">View Cart</a>
          <a href="/checkout" class="rbz-btn rbz-btn-primary rbz-btn-block">Checkout</a>
        </div>
      `;
    },

    updateHeaderCounts() {
      const totals = this.cartTotals();
      const cartEl = document.getElementById('rbz-cart-count');
      const wishEl = document.getElementById('rbz-wish-count');
      if (cartEl) cartEl.textContent = totals.count;
      if (wishEl) wishEl.textContent = this.getWishlist().length;
    }
  };

  window.RBZ = RBZ;

  // Auto-load smooth entrance & hover motion engine on every page
  if (!document.querySelector('script[src="/assets/js/motion.js"]')) {
    const ms = document.createElement('script');
    ms.src = '/assets/js/motion.js';
    ms.defer = true;
    document.head.appendChild(ms);
  }
  // Auto-load custom emerald dropdown menus replacing native OS <select>
  if (!document.querySelector('script[src="/assets/js/select.js"]')) {
    const ss = document.createElement('script');
    ss.src = '/assets/js/select.js';
    ss.defer = true;
    document.head.appendChild(ss);
  }
})();
