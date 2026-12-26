/* Shop Page Controller */
(async function () {
  const params = new URLSearchParams(window.location.search);
  const pathMatch = window.location.pathname.match(/^\/category\/([^/]+)/);
  const state = {
    category: pathMatch ? decodeURIComponent(pathMatch[1]) : (params.get('category') || 'all'),
    search: params.get('search') || '',
    brand: params.get('brand') || '',
    sort: params.get('sort') || 'featured',
    minPrice: params.get('minPrice') || '',
    maxPrice: params.get('maxPrice') || '',
    inStock: params.get('inStock') === '1',
    page: Math.max(1, Number(params.get('page') || 1))
  };

  await RBZ.mountLayout(state.category !== 'all' ? state.category : 'shop');

  const catWrap = document.getElementById('rbz-filter-categories');
  const brandSelect = document.getElementById('rbz-filter-brand');
  const sortSelect = document.getElementById('rbz-shop-sort');
  const searchInput = document.getElementById('rbz-shop-search');
  const minInput = document.getElementById('rbz-min-price');
  const maxInput = document.getElementById('rbz-max-price');
  const inStockCheck = document.getElementById('rbz-filter-instock');
  const grid = document.getElementById('rbz-shop-grid');
  const countEl = document.getElementById('rbz-result-count');
  const pagEl = document.getElementById('rbz-shop-pagination');
  const headingEl = document.getElementById('rbz-shop-heading');
  const crumbEl = document.getElementById('rbz-shop-crumb');

  sortSelect.value = state.sort;
  searchInput.value = state.search;
  minInput.value = state.minPrice;
  maxInput.value = state.maxPrice;
  inStockCheck.checked = state.inStock;

  // Populate brands
  RBZ.brands.forEach((b) => {
    const opt = document.createElement('option');
    opt.value = b;
    opt.textContent = b;
    if (b.toLowerCase() === state.brand.toLowerCase()) opt.selected = true;
    brandSelect.appendChild(opt);
  });

  function renderCategorySidebar() {
    const totalActive = RBZ.categories.reduce((s, c) => s + Number(c.productCount || 0), 0);
    catWrap.innerHTML = `
      <button type="button" class="rbz-filter-cat-btn ${state.category === 'all' ? 'active' : ''}" data-cat="all">
        <span>All Accessories</span><span>${totalActive}</span>
      </button>
      ${RBZ.categories.map((c) => `
        <button type="button" class="rbz-filter-cat-btn ${state.category === c.slug ? 'active' : ''}" data-cat="${RBZ.escapeHtml(c.slug)}">
          <span>${RBZ.escapeHtml(c.name)}</span><span>${Number(c.productCount || 0)}</span>
        </button>
      `).join('')}
    `;
  }

  let currentProducts = [];
  async function loadProducts() {
    const q = new URLSearchParams();
    if (state.category && state.category !== 'all') q.set('category', state.category);
    if (state.search) q.set('search', state.search);
    if (state.brand) q.set('brand', state.brand);
    if (state.minPrice) q.set('minPrice', state.minPrice);
    if (state.maxPrice) q.set('maxPrice', state.maxPrice);
    if (state.inStock) q.set('inStock', '1');
    q.set('sort', state.sort);
    q.set('page', state.page);
    q.set('limit', 12);

    const activeCatObj = RBZ.categories.find((c) => c.slug === state.category);
    headingEl.textContent = activeCatObj ? activeCatObj.name : (state.search ? `Search: "${state.search}"` : 'All Mobile Accessories');
    crumbEl.textContent = activeCatObj ? activeCatObj.name : 'Shop';
    renderCategorySidebar();

    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:40px;color:#6E6E73;"><i class="fas fa-spinner fa-spin"></i> Loading accessories...</div>`;
    const res = await RBZ.api(`/api/products?${q.toString()}`);
    currentProducts = res.products || [];
    const { total, page, totalPages } = res.pagination;
    countEl.textContent = `Showing ${currentProducts.length} of ${total} accessories`;

    if (!currentProducts.length) {
      grid.innerHTML = `
        <div class="rbz-empty" style="grid-column:1/-1;">
          <i class="fas fa-box-open"></i>
          <p><strong>No products match your filters</strong></p>
          <button type="button" class="rbz-btn rbz-btn-primary rbz-btn-sm" onclick="document.getElementById('rbz-reset-filters').click()">Clear Filters</button>
        </div>
      `;
    } else {
      grid.innerHTML = currentProducts.map((p) => RBZ.productCardHTML(p)).join('');
      const clone = grid.cloneNode(true);
      grid.parentNode.replaceChild(clone, grid);
      // Wait: re-bind cleanly via direct reference below instead of cloning
      window.location;
    }

    pagEl.innerHTML = '';
    if (totalPages > 1) {
      for (let i = 1; i <= totalPages; i++) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `rbz-btn rbz-btn-sm ${i === page ? 'rbz-btn-primary' : 'rbz-btn-outline'}`;
        b.textContent = i;
        b.onclick = () => { state.page = i; loadProducts(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
        pagEl.appendChild(b);
      }
    }
  }

  // Better single delegated listener on grid (never clone!)
  async function fetchAndRender() {
    const q = new URLSearchParams();
    if (state.category && state.category !== 'all') q.set('category', state.category);
    if (state.search) q.set('search', state.search);
    if (state.brand) q.set('brand', state.brand);
    if (state.minPrice) q.set('minPrice', state.minPrice);
    if (state.maxPrice) q.set('maxPrice', state.maxPrice);
    if (state.inStock) q.set('inStock', '1');
    q.set('sort', state.sort);
    q.set('page', state.page);
    q.set('limit', 12);

    const activeCatObj = RBZ.categories.find((c) => c.slug === state.category);
    headingEl.textContent = activeCatObj ? activeCatObj.name : (state.search ? `Search: "${state.search}"` : 'All Mobile Accessories');
    crumbEl.textContent = activeCatObj ? activeCatObj.name : 'Shop';
    renderCategorySidebar();

    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:40px;color:#6E6E73;"><i class="fas fa-spinner fa-spin"></i> Loading accessories...</div>`;
    const res = await RBZ.api(`/api/products?${q.toString()}`);
    currentProducts = res.products || [];
    const { total, page, totalPages } = res.pagination;
    countEl.textContent = `Showing ${currentProducts.length} of ${total} accessories`;

    if (!currentProducts.length) {
      grid.innerHTML = `
        <div class="rbz-empty" style="grid-column:1/-1;">
          <i class="fas fa-box-open"></i>
          <p><strong>No products match your filters</strong></p>
          <button type="button" class="rbz-btn rbz-btn-primary rbz-btn-sm" id="rbz-empty-reset">Clear Filters</button>
        </div>
      `;
      document.getElementById('rbz-empty-reset')?.addEventListener('click', resetAll);
    } else {
      grid.innerHTML = currentProducts.map((p) => RBZ.productCardHTML(p)).join('');
    }

    pagEl.innerHTML = '';
    if (totalPages > 1) {
      for (let i = 1; i <= totalPages; i++) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `rbz-btn rbz-btn-sm ${i === page ? 'rbz-btn-primary' : 'rbz-btn-outline'}`;
        b.textContent = i;
        b.onclick = () => { state.page = i; fetchAndRender(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
        pagEl.appendChild(b);
      }
    }
  }

  grid.addEventListener('click', (e) => {
    const addBtn = e.target.closest('[data-add-cart]');
    if (addBtn) {
      const p = currentProducts.find((item) => item.id === addBtn.getAttribute('data-add-cart'));
      if (p) RBZ.addToCart(p, 1);
      return;
    }
    const wishBtn = e.target.closest('[data-wish]');
    if (wishBtn) {
      const p = currentProducts.find((item) => item.id === wishBtn.getAttribute('data-wish'));
      if (!p) return;
      const active = RBZ.toggleWishlist(p);
      wishBtn.classList.toggle('active', active);
      const icon = wishBtn.querySelector('i');
      if (icon) icon.className = `${active ? 'fas' : 'far'} fa-heart`;
    }
  });

  function resetAll() {
    state.category = 'all';
    state.search = '';
    state.brand = '';
    state.sort = 'featured';
    state.minPrice = '';
    state.maxPrice = '';
    state.inStock = false;
    state.page = 1;
    brandSelect.value = '';
    sortSelect.value = 'featured';
    searchInput.value = '';
    minInput.value = '';
    maxInput.value = '';
    inStockCheck.checked = false;
    fetchAndRender();
  }

  catWrap.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    state.category = btn.getAttribute('data-cat');
    state.page = 1;
    fetchAndRender();
  });
  brandSelect.addEventListener('change', () => { state.brand = brandSelect.value; state.page = 1; fetchAndRender(); });
  sortSelect.addEventListener('change', () => { state.sort = sortSelect.value; state.page = 1; fetchAndRender(); });
  inStockCheck.addEventListener('change', () => { state.inStock = inStockCheck.checked; state.page = 1; fetchAndRender(); });
  document.getElementById('rbz-apply-price').addEventListener('click', () => {
    state.minPrice = minInput.value.trim();
    state.maxPrice = maxInput.value.trim();
    state.page = 1;
    fetchAndRender();
  });
  document.getElementById('rbz-reset-filters').addEventListener('click', resetAll);

  let sTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(sTimer);
    sTimer = setTimeout(() => {
      state.search = searchInput.value.trim();
      state.page = 1;
      fetchAndRender();
    }, 260);
  });

  fetchAndRender();
})();
