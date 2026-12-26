/* =====================================================================
   Algofort Custom Dropdown — Replaces ugly native OS <select> menus
   Preserves original <select> value & fires standard 'change' events
===================================================================== */
(function () {
  let openDrop = null;

  function closeAll() {
    if (openDrop) {
      openDrop.classList.remove('open');
      openDrop = null;
    }
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.af-select')) closeAll();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAll();
  });

  function renderOptions(sel, triggerText, menu) {
    const opts = Array.from(sel.options);
    const active = opts.find((o) => o.value === sel.value) || opts[0];
    triggerText.textContent = active ? active.textContent : '';
    menu.innerHTML = '';
    opts.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'af-select-option' + (opt.value === sel.value ? ' selected' : '');
      btn.setAttribute('data-value', opt.value);
      btn.innerHTML = `<span>${opt.textContent}</span>${opt.value === sel.value ? '<svg class="af-sel-check" viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg>' : ''}`;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (sel.value !== opt.value) {
          sel.value = opt.value;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        }
        renderOptions(sel, triggerText, menu);
        closeAll();
      });
      menu.appendChild(btn);
    });
  }

  function enhanceSelect(sel) {
    if (sel.dataset.afEnhanced) return;
    sel.dataset.afEnhanced = '1';

    const inSearch = Boolean(sel.closest('.rbz-search-form'));
    const wrap = document.createElement('div');
    wrap.className = 'af-select' + (inSearch ? ' af-select-search' : '');

    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    sel.classList.add('af-native-hidden');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'af-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');

    const triggerText = document.createElement('span');
    triggerText.className = 'af-select-label';
    const chev = document.createElement('span');
    chev.className = 'af-select-chev';
    chev.innerHTML = '<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>';
    trigger.appendChild(triggerText);
    trigger.appendChild(chev);

    const menu = document.createElement('div');
    menu.className = 'af-select-menu';
    menu.setAttribute('role', 'listbox');

    wrap.appendChild(trigger);
    wrap.appendChild(menu);

    renderOptions(sel, triggerText, menu);

    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const willOpen = !wrap.classList.contains('open');
      closeAll();
      if (willOpen) {
        renderOptions(sel, triggerText, menu);
        wrap.classList.add('open');
        openDrop = wrap;
      }
    });

    // Keep synced when JS updates sel.value or options dynamically
    sel.addEventListener('change', () => renderOptions(sel, triggerText, menu));
    const optObserver = new MutationObserver(() => renderOptions(sel, triggerText, menu));
    optObserver.observe(sel, { childList: true, subtree: true, attributes: true });
  }

  function scan() {
    document.querySelectorAll('select').forEach(enhanceSelect);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scan);
  } else {
    scan();
  }

  let raf = null;
  const pageMo = new MutationObserver(() => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = null;
      scan();
    });
  });
  pageMo.observe(document.documentElement, { childList: true, subtree: true });
})();
