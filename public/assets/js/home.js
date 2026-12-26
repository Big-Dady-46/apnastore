/* Home Page Controller */
(async function () {
  await RBZ.mountLayout('home');

  // Hero slider auto-rotate
  const slides = Array.from(document.querySelectorAll('.rbz-hero-slide'));
  const dots = Array.from(document.querySelectorAll('.rbz-hero-dot'));
  let activeSlide = 0;
  function showSlide(i) {
    activeSlide = (i + slides.length) % slides.length;
    slides.forEach((s, idx) => s.classList.toggle('active', idx === activeSlide));
    dots.forEach((d, idx) => d.classList.toggle('active', idx === activeSlide));
  }
  dots.forEach((dot, idx) => dot.addEventListener('click', () => showSlide(idx)));
  setInterval(() => showSlide(activeSlide + 1), 5500);

  // Render categories
  const catGrid = document.getElementById('rbz-home-categories');
  if (catGrid) {
    catGrid.innerHTML = RBZ.categories
      .map((c) => `
        <a href="/shop?category=${encodeURIComponent(c.slug)}" class="rbz-cat-card">
          <div class="rbz-cat-img">
            <img src="${RBZ.escapeHtml(c.image)}" alt="${RBZ.escapeHtml(c.name)}" loading="lazy" />
          </div>
          <strong>${RBZ.escapeHtml(c.name)}</strong>
          <span>${Number(c.productCount || 0)} items</span>
        </a>
      `)
      .join('');
  }

  // Load products
  const featuredGrid = document.getElementById('rbz-featured-grid');
  const trendingGrid = document.getElementById('rbz-trending-grid');

  const allRes = await RBZ.api('/api/products?limit=40&sort=featured');
  const allProducts = allRes.products || [];

  function renderFeaturedTab(tab) {
    let list = [...allProducts];
    if (tab === 'featured') list = list.filter((p) => p.featured);
    else if (tab === 'trending') list = list.filter((p) => p.trending);
    else if (tab === 'discount') list = list.filter((p) => p.discountPercent > 0).sort((a, b) => b.discountPercent - a.discountPercent);
    list = list.slice(0, 8);
    if (!list.length) {
      featuredGrid.innerHTML = `<div class="rbz-empty" style="grid-column:1/-1;"><p>No accessories found in this filter.</p></div>`;
      return;
    }
    featuredGrid.innerHTML = list.map((p) => RBZ.productCardHTML(p)).join('');
  }

  renderFeaturedTab('all');
  RBZ.bindProductGridEvents(featuredGrid, allProducts);

  const tabsWrap = document.getElementById('rbz-home-tabs');
  if (tabsWrap) {
    tabsWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('.rbz-tab-btn');
      if (!btn) return;
      tabsWrap.querySelectorAll('.rbz-tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderFeaturedTab(btn.getAttribute('data-tab'));
    });
  }

  // Trending grid
  if (trendingGrid) {
    const trending = allProducts.filter((p) => p.trending).slice(0, 4);
    const list = trending.length ? trending : allProducts.slice(0, 4);
    trendingGrid.innerHTML = list.map((p) => RBZ.productCardHTML(p)).join('');
    RBZ.bindProductGridEvents(trendingGrid, allProducts);
  }
})();
