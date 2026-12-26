/* Algofort Admin Dashboard Controller */
(function () {
  const loginView = document.getElementById('adm-login-view');
  const appView = document.getElementById('adm-app-view');
  const pageTitle = document.getElementById('adm-page-title');

  let currency = 'Rs.';
  let categories = [];
  let products = [];
  let orders = [];
  let orderStatusFilter = 'All';
  let activeOrderId = null;

  function fmt(n) {
    return `${currency} ${Math.round(Number(n || 0)).toLocaleString('en-US')}`;
  }

  function openModal(id) {
    document.getElementById(id)?.classList.add('open');
  }
  function closeModal(id) {
    document.getElementById(id)?.classList.remove('open');
  }
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close-modal')));
  });

  // Switch Sections
  const titles = {
    dashboard: 'Dashboard Overview',
    products: 'Products Management',
    categories: 'Categories Management',
    orders: 'Orders Management',
    settings: 'Store Settings'
  };

  function switchSection(sec) {
    document.querySelectorAll('.adm-nav-btn[data-section]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-section') === sec);
    });
    Object.keys(titles).forEach((k) => {
      const el = document.getElementById(`sec-${k}`);
      if (el) el.hidden = k !== sec;
    });
    pageTitle.textContent = titles[sec] || 'Dashboard';
    if (sec === 'dashboard') loadDashboard();
    else if (sec === 'products') loadProducts();
    else if (sec === 'categories') loadCategories();
    else if (sec === 'orders') loadOrders();
    else if (sec === 'settings') loadSettings();
  }

  document.querySelectorAll('.adm-nav-btn[data-section]').forEach((btn) => {
    btn.addEventListener('click', () => switchSection(btn.getAttribute('data-section')));
  });

  // Auth Check
  async function checkAuth() {
    try {
      const res = await RBZ.api('/api/admin/me');
      if (res.authenticated) {
        loginView.hidden = true;
        loginView.style.display = 'none';
        appView.hidden = false;
        await loadCategories();
        switchSection('dashboard');
      } else {
        loginView.hidden = false;
        loginView.style.display = 'flex';
        appView.hidden = true;
      }
    } catch {
      loginView.hidden = false;
      appView.hidden = true;
    }
  }

  document.getElementById('adm-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('adm-login-btn');
    btn.disabled = true;
    try {
      await RBZ.api('/api/admin/login', {
        method: 'POST',
        body: {
          username: document.getElementById('adm-user').value.trim(),
          password: document.getElementById('adm-pass').value
        }
      });
      RBZ.toast('Welcome back, Admin!', 'success');
      checkAuth();
    } catch (err) {
      RBZ.toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('adm-logout-btn').addEventListener('click', async () => {
    await RBZ.api('/api/admin/logout', { method: 'POST' });
    checkAuth();
  });

  // ---------- DASHBOARD ----------
  async function loadDashboard() {
    const res = await RBZ.api('/api/admin/dashboard');
    currency = res.currency || 'Rs.';
    const m = res.metrics;
    const pill = document.getElementById('adm-pending-pill');
    if (pill) {
      pill.hidden = m.pendingOrders <= 0;
      pill.textContent = m.pendingOrders;
    }

    const totalOrd = Math.max(1, m.totalOrders);
    const statuses = ['Pending', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled'];
    const barColors = {
      Pending: '#D97706',
      Confirmed: '#10B981',
      Packed: '#0284C7',
      Shipped: '#0D9488',
      Delivered: '#0B6E4F',
      Cancelled: '#E11D48'
    };

    function initials(name) {
      return String(name || 'U').trim().split(/\s+/).slice(0, 2).map((s) => s[0]).join('').toUpperCase();
    }

    const stackSegs = statuses.map((st) => {
      const cnt = res.statusCounts[st] || 0;
      const pct = (cnt / totalOrd) * 100;
      return cnt > 0 ? `<div class="adm-stack-seg" style="width:${pct}%;background:${barColors[st]};" title="${st}: ${cnt}"></div>` : '';
    }).join('');

    const catBreakdown = (res.categoryBreakdown || []).slice(0, 6);
    const maxCatCount = Math.max(1, ...catBreakdown.map((c) => Number(c.activeCount || 0)));

    document.getElementById('sec-dashboard').innerHTML = `
      <div class="adm-kpi-grid">
        <div class="adm-kpi tone-emerald">
          <div class="adm-kpi-top">
            <span class="adm-kpi-label">Total Sales Revenue</span>
            <div class="adm-kpi-icon">
              <svg class="rbz-ic" viewBox="0 0 24 24"><rect class="duotone" x="3" y="5" width="18" height="14" rx="3"/><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18"/><circle cx="16.5" cy="14.5" r="1.2" fill="currentColor" stroke="none"/></svg>
            </div>
          </div>
          <div class="adm-kpi-val">${fmt(m.totalRevenue)}</div>
          <span class="adm-kpi-meta emerald">Delivered: ${fmt(m.deliveredRevenue)}</span>
        </div>

        <div class="adm-kpi tone-teal">
          <div class="adm-kpi-top">
            <span class="adm-kpi-label">Total Orders</span>
            <div class="adm-kpi-icon teal">
              <svg class="rbz-ic" viewBox="0 0 24 24"><path class="duotone" d="M6 8h12l1.2 12H4.8L6 8Z"/><path d="M6 8h12l1.2 12H4.8L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>
            </div>
          </div>
          <div class="adm-kpi-val">${m.totalOrders}</div>
          <span class="adm-kpi-meta amber">${m.pendingOrders} pending</span>
        </div>

        <div class="adm-kpi tone-amber">
          <div class="adm-kpi-top">
            <span class="adm-kpi-label">Active Products</span>
            <div class="adm-kpi-icon amber">
              <svg class="rbz-ic" viewBox="0 0 24 24"><path class="duotone" d="M12 2.8 20 7.2v9.6L12 21.2 4 16.8V7.2l8-4.4Z"/><path d="M12 2.8 20 7.2v9.6L12 21.2 4 16.8V7.2l8-4.4Z"/><path d="m4 7.2 8 4.6 8-4.6M12 11.8v9.4"/></svg>
            </div>
          </div>
          <div class="adm-kpi-val">${m.activeProducts}<span class="denom">/ ${m.totalProducts}</span></div>
          <span class="adm-kpi-meta emerald">${m.hiddenProducts} hidden</span>
        </div>

        <div class="adm-kpi tone-rose">
          <div class="adm-kpi-top">
            <span class="adm-kpi-label">Low Stock Alerts</span>
            <div class="adm-kpi-icon rose">
              <svg class="rbz-ic" viewBox="0 0 24 24"><path class="duotone" d="M12 3.5 21 19.5H3L12 3.5Z"/><path d="M12 3.5 21 19.5H3L12 3.5Z"/><path d="M12 10v4.2M12 16.8h.01"/></svg>
            </div>
          </div>
          <div class="adm-kpi-val">${m.lowStockCount}</div>
          <span class="adm-kpi-meta rose">≤ 10 units left</span>
        </div>
      </div>

      <div class="adm-dash-grid">
        <div style="display:flex;flex-direction:column;gap:20px;">
          <div class="adm-panel" style="margin-bottom:0;">
            <div class="adm-panel-head">
              <h3>Recent Orders</h3>
              <button type="button" class="rbz-btn rbz-btn-outline rbz-btn-sm" id="dash-view-orders">View All</button>
            </div>
            <div class="adm-table-wrap">
              <table class="adm-table">
                <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  ${res.recentOrders.map((o) => `
                    <tr>
                      <td><strong style="color:#0B6E4F;font-weight:600;">${RBZ.escapeHtml(o.orderNumber)}</strong></td>
                      <td>
                        <div class="adm-cust-cell">
                          <div class="adm-avatar">${initials(o.customerName)}</div>
                          <div>
                            <div style="font-weight:600;color:#111815;">${RBZ.escapeHtml(o.customerName)}</div>
                            <div style="font-size:11.5px;color:#708078;">${RBZ.escapeHtml(o.city)}</div>
                          </div>
                        </div>
                      </td>
                      <td style="color:#708078;">${(o.items || []).reduce((s, i) => s + Number(i.qty || 1), 0)}</td>
                      <td><strong style="font-weight:600;">${fmt(o.total)}</strong></td>
                      <td><span class="status-pill status-${RBZ.escapeHtml(o.status)}">${RBZ.escapeHtml(o.status)}</span></td>
                      <td style="text-align:right;"><button type="button" class="adm-icon-btn" data-open-order="${RBZ.escapeHtml(o.id)}" title="Open Order"><i class="fas fa-eye"></i></button></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="adm-panel" style="margin-bottom:0;">
            <div class="adm-panel-head">
              <h3>Inventory by Category</h3>
              <button type="button" class="rbz-btn rbz-btn-outline rbz-btn-sm" id="dash-manage-cats">Categories</button>
            </div>
            <div style="padding:18px 22px;">
              ${catBreakdown.map((c) => {
                const pct = Math.round(((c.activeCount || 0) / maxCatCount) * 100);
                return `
                  <div class="adm-bar-row" style="grid-template-columns: 145px 1fr 38px;">
                    <span style="font-weight:500;color:#111815;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${RBZ.escapeHtml(c.name)}</span>
                    <div class="adm-bar-track"><div class="adm-bar-fill" style="width:${pct}%;background:linear-gradient(90deg,#0B6E4F,#10B981);"></div></div>
                    <span style="text-align:right;font-weight:600;color:#0B6E4F;">${c.activeCount}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:20px;">
          <div class="adm-panel" style="margin-bottom:0;">
            <div class="adm-panel-head">
              <h3>Orders by Status</h3>
              <span style="font-size:12px;color:#708078;">${m.totalOrders} total</span>
            </div>
            <div style="padding:20px;">
              <div class="adm-stack-bar">${stackSegs}</div>
              <div class="adm-legend-grid">
                ${statuses.map((st) => `
                  <div class="adm-legend-item">
                    <span><span class="adm-legend-dot" style="background:${barColors[st]};"></span>${st}</span>
                    <strong style="color:#111815;">${res.statusCounts[st] || 0}</strong>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>

          <div class="adm-panel" style="margin-bottom:0;">
            <div class="adm-panel-head">
              <h3>Low Stock Watchlist</h3>
              <button type="button" class="rbz-btn rbz-btn-outline rbz-btn-sm" id="dash-manage-prods">Manage</button>
            </div>
            <div style="padding:10px 20px 16px;">
              ${res.lowStockProducts.length ? res.lowStockProducts.map((p) => `
                <div style="display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #F1F4F2;">
                  <img src="${RBZ.escapeHtml(p.image)}" style="width:42px;height:42px;object-fit:contain;background:#F5F7F6;border-radius:10px;padding:4px;border:1px solid #E5EAE7;" />
                  <div style="flex:1;min-width:0;">
                    <div style="font-size:13px;font-weight:600;color:#111815;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${RBZ.escapeHtml(p.name)}</div>
                    <span style="font-size:11.5px;color:#DC2626;font-weight:600;">${p.stock} left in stock</span>
                  </div>
                  <button type="button" class="rbz-btn rbz-btn-outline rbz-btn-sm" data-quick-edit="${RBZ.escapeHtml(p.id)}" style="padding:5px 11px;font-size:11.5px;">Restock</button>
                </div>
              `).join('') : `<p style="font-size:13px;color:#0B6E4F;margin:10px 0;">All products are well-stocked!</p>`}
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('dash-manage-cats')?.addEventListener('click', () => switchSection('categories'));

    document.getElementById('dash-view-orders')?.addEventListener('click', () => switchSection('orders'));
    document.getElementById('dash-manage-prods')?.addEventListener('click', () => switchSection('products'));
    document.querySelectorAll('[data-open-order]').forEach((btn) => {
      btn.onclick = () => openOrderModal(btn.getAttribute('data-open-order'));
    });
    document.querySelectorAll('[data-quick-edit]').forEach((btn) => {
      btn.onclick = async () => {
        if (!products.length) await loadProducts();
        const found = products.find((x) => x.id === btn.getAttribute('data-quick-edit'));
        if (found) openProductModal(found);
      };
    });
  }

  // ---------- PRODUCTS ----------
  async function loadProducts() {
    const search = document.getElementById('prod-search').value.trim();
    const cat = document.getElementById('prod-cat-filter').value;
    const status = document.getElementById('prod-status-filter').value;
    const q = new URLSearchParams();
    if (search) q.set('search', search);
    if (cat && cat !== 'all') q.set('category', cat);
    if (status && status !== 'all') q.set('status', status);

    const res = await RBZ.api(`/api/admin/products?${q.toString()}`);
    products = res.products || [];
    const tbody = document.getElementById('prod-table-body');
    if (!products.length) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:32px;color:#6E6E73;">No products found.</td></tr>`;
      return;
    }

    tbody.innerHTML = products.map((p) => `
      <tr>
        <td>
          <div class="adm-prod-cell">
            <img src="${RBZ.escapeHtml(p.image)}" alt="${RBZ.escapeHtml(p.name)}" />
            <div>
              <strong style="color:#1D1D1F;">${RBZ.escapeHtml(p.name)}</strong>
              <div style="font-size:11.5px;color:#6E6E73;">SKU: ${RBZ.escapeHtml(p.sku)} • ${RBZ.escapeHtml(p.brand)}</div>
            </div>
          </div>
        </td>
        <td>${RBZ.escapeHtml(p.categoryName)}</td>
        <td>
          <strong style="color:#0B6E4F;">${fmt(p.effectivePrice)}</strong>
          ${p.salePrice > 0 && p.salePrice < p.price ? `<div style="font-size:11.5px;color:#6E6E73;text-decoration:line-through;">${fmt(p.price)}</div>` : ''}
        </td>
        <td>
          <span style="font-weight:700;color:${p.stock <= 0 ? '#FF311C' : p.stock <= 10 ? '#b45309' : '#0E9F6E'};">${p.stock}</span>
        </td>
        <td>
          <label class="adm-switch" title="Show/Hide on storefront">
            <input type="checkbox" data-toggle="active" data-id="${RBZ.escapeHtml(p.id)}" ${p.active ? 'checked' : ''} />
            <span class="adm-slider"></span>
          </label>
        </td>
        <td>
          <label class="adm-switch" title="Featured">
            <input type="checkbox" data-toggle="featured" data-id="${RBZ.escapeHtml(p.id)}" ${p.featured ? 'checked' : ''} />
            <span class="adm-slider"></span>
          </label>
        </td>
        <td style="text-align:right;white-space:nowrap;">
          <button type="button" class="adm-icon-btn" data-edit-prod="${RBZ.escapeHtml(p.id)}" title="Edit"><i class="fas fa-edit"></i></button>
          <button type="button" class="adm-icon-btn danger" data-del-prod="${RBZ.escapeHtml(p.id)}" title="Delete"><i class="fas fa-trash"></i></button>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('[data-toggle]').forEach((chk) => {
      chk.onchange = async () => {
        const id = chk.getAttribute('data-id');
        const field = chk.getAttribute('data-toggle');
        try {
          await RBZ.api(`/api/admin/products/${encodeURIComponent(id)}/toggle`, {
            method: 'PATCH',
            body: { field, value: chk.checked }
          });
          RBZ.toast(`Updated product ${field === 'active' ? (chk.checked ? 'visible' : 'hidden') : field}`, 'success');
        } catch (err) {
          chk.checked = !chk.checked;
          RBZ.toast(err.message, 'error');
        }
      };
    });

    tbody.querySelectorAll('[data-edit-prod]').forEach((btn) => {
      btn.onclick = () => {
        const p = products.find((x) => x.id === btn.getAttribute('data-edit-prod'));
        if (p) openProductModal(p);
      };
    });

    tbody.querySelectorAll('[data-del-prod]').forEach((btn) => {
      btn.onclick = async () => {
        const p = products.find((x) => x.id === btn.getAttribute('data-del-prod'));
        if (!p || !confirm(`Delete "${p.name}" permanently?`)) return;
        try {
          await RBZ.api(`/api/admin/products/${encodeURIComponent(p.id)}`, { method: 'DELETE' });
          RBZ.toast('Product deleted', 'success');
          loadProducts();
        } catch (err) {
          RBZ.toast(err.message, 'error');
        }
      };
    });
  }

  function populateCategoryDropdowns() {
    const filterSel = document.getElementById('prod-cat-filter');
    const prevFilter = filterSel.value || 'all';
    filterSel.innerHTML = `<option value="all">All Categories</option>` +
      categories.map((c) => `<option value="${RBZ.escapeHtml(c.slug)}">${RBZ.escapeHtml(c.name)}</option>`).join('');
    filterSel.value = prevFilter;

    const formSel = document.getElementById('pf-category');
    formSel.innerHTML = categories.map((c) => `<option value="${RBZ.escapeHtml(c.slug)}">${RBZ.escapeHtml(c.name)}</option>`).join('');
  }

  function openProductModal(p = null) {
    populateCategoryDropdowns();
    document.getElementById('modal-product-title').textContent = p ? 'Edit Product' : 'Add New Product';
    document.getElementById('pf-id').value = p ? p.id : '';
    document.getElementById('pf-name').value = p ? p.name : '';
    document.getElementById('pf-sku').value = p ? p.sku : '';
    document.getElementById('pf-category').value = p ? p.categorySlug : (categories[0]?.slug || '');
    document.getElementById('pf-brand').value = p ? p.brand : '';
    document.getElementById('pf-badge').value = p ? (p.badge || '') : 'New';
    document.getElementById('pf-price').value = p ? p.price : '';
    document.getElementById('pf-salePrice').value = p ? (p.salePrice || 0) : 0;
    document.getElementById('pf-stock').value = p ? p.stock : 15;
    document.getElementById('pf-variants').value = p ? (p.variants || []).join(', ') : 'Black, White';
    const img = p ? p.image : '/assets/images/deep-white-headset.webp';
    document.getElementById('pf-image').value = img;
    document.getElementById('pf-img-preview').src = img;
    document.getElementById('pf-img-file').value = '';
    document.getElementById('pf-description').value = p ? (p.description || '') : '';
    document.getElementById('pf-active').checked = p ? Boolean(p.active) : true;
    document.getElementById('pf-featured').checked = p ? Boolean(p.featured) : false;
    document.getElementById('pf-trending').checked = p ? Boolean(p.trending) : false;
    openModal('modal-product');
  }

  document.getElementById('btn-new-product').onclick = () => openProductModal(null);
  document.getElementById('adm-quick-add-product').onclick = () => openProductModal(null);

  document.getElementById('pf-image').addEventListener('input', (e) => {
    if (e.target.value.trim()) document.getElementById('pf-img-preview').src = e.target.value.trim();
  });

  // Upload image directly from computer
  document.getElementById('pf-img-file').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        RBZ.toast('Uploading image...', 'info');
        const res = await RBZ.api('/api/admin/upload', {
          method: 'POST',
          body: { dataUrl: reader.result, filename: file.name }
        });
        document.getElementById('pf-image').value = res.url;
        document.getElementById('pf-img-preview').src = res.url;
        RBZ.toast('Image uploaded successfully!', 'success');
      } catch (err) {
        RBZ.toast(err.message, 'error');
      }
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('product-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('pf-id').value;
    const payload = {
      name: document.getElementById('pf-name').value.trim(),
      sku: document.getElementById('pf-sku').value.trim(),
      categorySlug: document.getElementById('pf-category').value,
      brand: document.getElementById('pf-brand').value.trim(),
      badge: document.getElementById('pf-badge').value,
      price: Number(document.getElementById('pf-price').value),
      salePrice: Number(document.getElementById('pf-salePrice').value || 0),
      stock: Number(document.getElementById('pf-stock').value || 0),
      variants: document.getElementById('pf-variants').value,
      image: document.getElementById('pf-image').value.trim(),
      description: document.getElementById('pf-description').value.trim(),
      active: document.getElementById('pf-active').checked,
      featured: document.getElementById('pf-featured').checked,
      trending: document.getElementById('pf-trending').checked
    };
    try {
      if (id) {
        await RBZ.api(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'PUT', body: payload });
        RBZ.toast('Product updated!', 'success');
      } else {
        await RBZ.api('/api/admin/products', { method: 'POST', body: payload });
        RBZ.toast('New product added to store!', 'success');
      }
      closeModal('modal-product');
      loadProducts();
    } catch (err) {
      RBZ.toast(err.message, 'error');
    }
  });

  let pTimer = null;
  document.getElementById('prod-search').addEventListener('input', () => {
    clearTimeout(pTimer);
    pTimer = setTimeout(loadProducts, 220);
  });
  document.getElementById('prod-cat-filter').addEventListener('change', loadProducts);
  document.getElementById('prod-status-filter').addEventListener('change', loadProducts);

  // ---------- CATEGORIES ----------
  async function loadCategories() {
    const res = await RBZ.api('/api/admin/categories');
    categories = res.categories || [];
    populateCategoryDropdowns();
    const tbody = document.getElementById('cat-table-body');
    if (!tbody) return;
    tbody.innerHTML = categories.map((c) => `
      <tr>
        <td>
          <div class="adm-prod-cell">
            <img src="${RBZ.escapeHtml(c.image)}" alt="${RBZ.escapeHtml(c.name)}" />
            <div><strong>${RBZ.escapeHtml(c.name)}</strong><div style="font-size:11.5px;color:#6E6E73;">${RBZ.escapeHtml(c.description || '')}</div></div>
          </div>
        </td>
        <td><code>${RBZ.escapeHtml(c.slug)}</code></td>
        <td><strong>${c.productCount || 0}</strong></td>
        <td>${c.sortOrder || 1}</td>
        <td><span class="status-pill ${c.active ? 'status-Delivered' : 'status-Cancelled'}">${c.active ? 'Active' : 'Hidden'}</span></td>
        <td style="text-align:right;white-space:nowrap;">
          <button type="button" class="adm-icon-btn" data-edit-cat="${RBZ.escapeHtml(c.id)}"><i class="fas fa-edit"></i></button>
          <button type="button" class="adm-icon-btn danger" data-del-cat="${RBZ.escapeHtml(c.id)}"><i class="fas fa-trash"></i></button>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('[data-edit-cat]').forEach((btn) => {
      btn.onclick = () => {
        const c = categories.find((x) => x.id === btn.getAttribute('data-edit-cat'));
        if (c) openCategoryModal(c);
      };
    });
    tbody.querySelectorAll('[data-del-cat]').forEach((btn) => {
      btn.onclick = async () => {
        const c = categories.find((x) => x.id === btn.getAttribute('data-del-cat'));
        if (!c || !confirm(`Delete category "${c.name}"?`)) return;
        await RBZ.api(`/api/admin/categories/${encodeURIComponent(c.id)}`, { method: 'DELETE' });
        RBZ.toast('Category deleted', 'success');
        loadCategories();
      };
    });
  }

  function openCategoryModal(c = null) {
    document.getElementById('modal-category-title').textContent = c ? 'Edit Category' : 'Add Category';
    document.getElementById('cf-id').value = c ? c.id : '';
    document.getElementById('cf-name').value = c ? c.name : '';
    document.getElementById('cf-desc').value = c ? (c.description || '') : '';
    document.getElementById('cf-image').value = c ? (c.image || '') : '/assets/images/deep-white-headset.webp';
    document.getElementById('cf-order').value = c ? (c.sortOrder || 1) : categories.length + 1;
    document.getElementById('cf-active').checked = c ? Boolean(c.active) : true;
    openModal('modal-category');
  }
  document.getElementById('btn-new-category').onclick = () => openCategoryModal(null);

  document.getElementById('category-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('cf-id').value;
    const payload = {
      name: document.getElementById('cf-name').value.trim(),
      description: document.getElementById('cf-desc').value.trim(),
      image: document.getElementById('cf-image').value.trim(),
      sortOrder: Number(document.getElementById('cf-order').value || 1),
      active: document.getElementById('cf-active').checked
    };
    try {
      if (id) {
        await RBZ.api(`/api/admin/categories/${encodeURIComponent(id)}`, { method: 'PUT', body: payload });
        RBZ.toast('Category updated!', 'success');
      } else {
        await RBZ.api('/api/admin/categories', { method: 'POST', body: payload });
        RBZ.toast('Category added!', 'success');
      }
      closeModal('modal-category');
      loadCategories();
    } catch (err) {
      RBZ.toast(err.message, 'error');
    }
  });

  // ---------- ORDERS ----------
  async function loadOrders() {
    const search = document.getElementById('ord-search').value.trim();
    const q = new URLSearchParams();
    if (orderStatusFilter !== 'All') q.set('status', orderStatusFilter);
    if (search) q.set('search', search);
    const res = await RBZ.api(`/api/admin/orders?${q.toString()}`);
    orders = res.orders || [];
    const tbody = document.getElementById('ord-table-body');
    if (!orders.length) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:32px;color:#6E6E73;">No orders found for this filter.</td></tr>`;
      return;
    }
    tbody.innerHTML = orders.map((o) => `
      <tr>
        <td><strong style="color:#0B6E4F;">${RBZ.escapeHtml(o.orderNumber)}</strong></td>
        <td><strong>${RBZ.escapeHtml(o.customerName)}</strong><br><small style="color:#6E6E73;">${RBZ.escapeHtml(o.phone)}</small></td>
        <td>${RBZ.escapeHtml(o.city)}</td>
        <td>${o.items.reduce((s, i) => s + Number(i.qty || 1), 0)} item(s)</td>
        <td>${RBZ.escapeHtml(o.paymentMethod)}<br><small style="color:#6E6E73;">${RBZ.escapeHtml(o.paymentStatus)}</small></td>
        <td><strong>${fmt(o.total)}</strong></td>
        <td><span class="status-pill status-${RBZ.escapeHtml(o.status)}">${RBZ.escapeHtml(o.status)}</span></td>
        <td style="white-space:nowrap;font-size:12.5px;color:#6E6E73;">${new Date(o.createdAt).toLocaleDateString()}</td>
        <td style="text-align:right;white-space:nowrap;">
          <button type="button" class="adm-icon-btn" data-view-ord="${RBZ.escapeHtml(o.id)}" title="Manage Order"><i class="fas fa-eye"></i></button>
          <button type="button" class="adm-icon-btn danger" data-del-ord="${RBZ.escapeHtml(o.id)}" title="Delete Order"><i class="fas fa-trash"></i></button>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('[data-view-ord]').forEach((btn) => {
      btn.onclick = () => openOrderModal(btn.getAttribute('data-view-ord'));
    });
    tbody.querySelectorAll('[data-del-ord]').forEach((btn) => {
      btn.onclick = async () => {
        const o = orders.find((x) => x.id === btn.getAttribute('data-del-ord'));
        if (!o || !confirm(`Delete order ${o.orderNumber}?`)) return;
        await RBZ.api(`/api/admin/orders/${encodeURIComponent(o.id)}`, { method: 'DELETE' });
        RBZ.toast('Order deleted', 'success');
        loadOrders();
      };
    });
  }

  document.getElementById('ord-status-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.adm-status-tab');
    if (!btn) return;
    document.querySelectorAll('.adm-status-tab').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    orderStatusFilter = btn.getAttribute('data-status');
    loadOrders();
  });

  let oTimer = null;
  document.getElementById('ord-search').addEventListener('input', () => {
    clearTimeout(oTimer);
    oTimer = setTimeout(loadOrders, 220);
  });

  async function openOrderModal(orderId) {
    const res = await RBZ.api(`/api/admin/orders/${encodeURIComponent(orderId)}`);
    const o = res.order;
    activeOrderId = o.id;
    document.getElementById('modal-order-title').textContent = `Order ${o.orderNumber}`;
    document.getElementById('modal-order-body').innerHTML = `
      <div class="rbz-form-grid" style="margin-bottom:18px;background:#f8f9fc;padding:14px;border-radius:10px;border:1px solid #eef0f4;">
        <div><strong>Customer:</strong><br>${RBZ.escapeHtml(o.customerName)}<br>${RBZ.escapeHtml(o.phone)}${o.email ? `<br>${RBZ.escapeHtml(o.email)}` : ''}</div>
        <div><strong>Shipping Address:</strong><br>${RBZ.escapeHtml(o.address)}<br>${RBZ.escapeHtml(o.city)}</div>
        <div><strong>Payment:</strong> ${RBZ.escapeHtml(o.paymentMethod)} (${RBZ.escapeHtml(o.paymentStatus)})</div>
        <div><strong>Date:</strong> ${new Date(o.createdAt).toLocaleString()}</div>
        ${o.notes ? `<div style="grid-column:1/-1;"><strong>Customer Note:</strong> ${RBZ.escapeHtml(o.notes)}</div>` : ''}
      </div>

      <table class="adm-table" style="margin-bottom:18px;">
        <thead><tr><th>Item</th><th>Price</th><th>Qty</th><th style="text-align:right;">Subtotal</th></tr></thead>
        <tbody>
          ${o.items.map((it) => `
            <tr>
              <td>
                <div style="display:flex;align-items:center;gap:10px;">
                  <img src="${RBZ.escapeHtml(it.image)}" style="width:40px;height:40px;object-fit:contain;background:#f6f7fa;border-radius:6px;padding:2px;" />
                  <div><strong>${RBZ.escapeHtml(it.name)}</strong><div style="font-size:11.5px;color:#6E6E73;">${RBZ.escapeHtml(it.variant)}</div></div>
                </div>
              </td>
              <td>${fmt(it.price)}</td>
              <td>${it.qty}</td>
              <td style="text-align:right;"><strong>${fmt(it.price * it.qty)}</strong></td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      <div style="max-width:280px;margin-left:auto;margin-bottom:18px;">
        <div class="rbz-summary-row"><span>Subtotal</span><strong>${fmt(o.subtotal)}</strong></div>
        ${o.discount > 0 ? `<div class="rbz-summary-row" style="color:#0E9F6E;"><span>Discount (${RBZ.escapeHtml(o.couponCode)})</span><strong>-${fmt(o.discount)}</strong></div>` : ''}
        <div class="rbz-summary-row"><span>Shipping</span><strong>${o.shipping === 0 ? 'FREE' : fmt(o.shipping)}</strong></div>
        <div class="rbz-summary-row total"><span>Total</span><span>${fmt(o.total)}</span></div>
      </div>

      <div class="rbz-form-grid no-print" style="border-top:1px solid #eef0f4;padding-top:16px;">
        <div class="rbz-field">
          <label>Order Status</label>
          <select class="rbz-input" id="ord-edit-status">
            ${['Pending', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled'].map((s) => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div class="rbz-field">
          <label>Payment Status</label>
          <select class="rbz-input" id="ord-edit-payment">
            ${['Pending', 'Awaiting Verification', 'Paid', 'Refunded'].map((s) => `<option value="${s}" ${o.paymentStatus === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div class="rbz-field full">
          <label>Admin / Courier Tracking Note</label>
          <input class="rbz-input" id="ord-edit-note" value="${RBZ.escapeHtml(o.adminNote || '')}" placeholder="e.g. TCS Tracking #1234567" />
        </div>
      </div>
    `;
    openModal('modal-order');
  }

  document.getElementById('ord-save-btn').onclick = async () => {
    if (!activeOrderId) return;
    try {
      await RBZ.api(`/api/admin/orders/${encodeURIComponent(activeOrderId)}`, {
        method: 'PATCH',
        body: {
          status: document.getElementById('ord-edit-status').value,
          paymentStatus: document.getElementById('ord-edit-payment').value,
          adminNote: document.getElementById('ord-edit-note').value.trim()
        }
      });
      RBZ.toast('Order updated!', 'success');
      closeModal('modal-order');
      loadDashboard();
      if (!document.getElementById('sec-orders').hidden) loadOrders();
    } catch (err) {
      RBZ.toast(err.message, 'error');
    }
  };

  // ---------- SETTINGS ----------
  async function loadSettings() {
    const res = await RBZ.api('/api/admin/settings');
    const s = res.settings;
    currency = s.currency || 'Rs.';
    document.getElementById('set-storeName').value = s.storeName || '';
    document.getElementById('set-currency').value = s.currency || 'Rs.';
    document.getElementById('set-tagline').value = s.tagline || '';
    document.getElementById('set-announcement').value = s.announcementText || '';
    document.getElementById('set-phone').value = s.phone || '';
    document.getElementById('set-email').value = s.email || '';
    document.getElementById('set-address').value = s.address || '';
    document.getElementById('set-freeThreshold').value = s.freeShippingThreshold ?? 5000;
    document.getElementById('set-flatFee').value = s.flatShippingFee ?? 250;
  }

  document.getElementById('settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await RBZ.api('/api/admin/settings', {
        method: 'PUT',
        body: {
          storeName: document.getElementById('set-storeName').value.trim(),
          currency: document.getElementById('set-currency').value.trim(),
          tagline: document.getElementById('set-tagline').value.trim(),
          announcementText: document.getElementById('set-announcement').value.trim(),
          phone: document.getElementById('set-phone').value.trim(),
          email: document.getElementById('set-email').value.trim(),
          address: document.getElementById('set-address').value.trim(),
          freeShippingThreshold: Number(document.getElementById('set-freeThreshold').value || 0),
          flatShippingFee: Number(document.getElementById('set-flatFee').value || 0)
        }
      });
      currency = res.settings.currency || 'Rs.';
      RBZ.toast('Store settings saved!', 'success');
    } catch (err) {
      RBZ.toast(err.message, 'error');
    }
  });

  document.getElementById('password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await RBZ.api('/api/admin/password', {
        method: 'POST',
        body: {
          currentPassword: document.getElementById('pw-current').value,
          newPassword: document.getElementById('pw-new').value
        }
      });
      RBZ.toast('Admin password updated!', 'success');
      e.target.reset();
    } catch (err) {
      RBZ.toast(err.message, 'error');
    }
  });

  checkAuth();
})();
