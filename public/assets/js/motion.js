/* Algofort Motion Engine — Scroll Reveal & Staggered Card Entrance */
(function () {
  // Auto-inject animations.css once
  if (!document.querySelector('link[href="/assets/css/animations.css"]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/assets/css/animations.css';
    document.head.appendChild(link);
  }

  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced || !('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('af-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });

  const SELECTORS = [
    '.rbz-trust-item',
    '.rbz-section-head',
    '.rbz-cat-card',
    '.rbz-product-card',
    '.rbz-promo-banner',
    '.rbz-review-card',
    '.rbz-card',
    '.rbz-footer-cta-bar',
    '.rbz-footer-grid > div',
    '.rbz-sidebar'
  ].join(',');

  function tagElements(root = document) {
    const els = root.querySelectorAll(SELECTORS);
    els.forEach((el) => {
      if (el.dataset.afBound) return;
      el.dataset.afBound = '1';
      el.classList.add(el.matches('.rbz-product-card, .rbz-cat-card, .rbz-trust-item') ? 'af-reveal-scale' : 'af-reveal');

      // Stagger delay within sibling group
      const parent = el.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter((c) => c.matches('.rbz-product-card, .rbz-cat-card, .rbz-review-card, .rbz-promo-banner, .rbz-trust-item, .rbz-footer-grid > div'));
        const idx = siblings.indexOf(el);
        if (idx > -1) {
          el.style.transitionDelay = `${Math.min(idx * 75, 420)}ms`;
        }
      }
      observer.observe(el);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => tagElements());
  } else {
    tagElements();
  }

  // Re-tag dynamically rendered cards (tabs, shop filters, footer)
  let raf = null;
  const mo = new MutationObserver(() => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = null;
      tagElements();
    });
  });
  mo.observe(document.documentElement, { childList: true, subtree: true });
})();
