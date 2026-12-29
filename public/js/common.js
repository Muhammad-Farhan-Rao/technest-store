// js/common.js - helpers shared by the shop (index.html) and the admin page.
// Data model: { settings, categories[], products[] }.
// Products come from /api/store. If that is not available (for example when
// you open index.html straight from the disk) the sample data in
// data/store.js is shown instead.
(function () {
  const CART_KEY = 'technest-cart-v1';
  const TN = (window.TN = {});

  // Escape text before putting it into HTML (stops XSS).
  TN.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Only these image sources are ever used (same rule as the server).
  TN.safeUrl = u => {
    const s = String(u || '');
    return /^(https:\/\/[^\s"'<>\\]+|images\/[\w./-]+|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/i.test(s) &&
      !s.includes('..') ? s : '';
  };

  TN.published = () => JSON.parse(JSON.stringify(window.TN_DEFAULT));
  TN.isValid = d => !!(d && d.settings && Array.isArray(d.categories) && Array.isArray(d.products));

  TN.load = async () => {
    try {
      const r = await fetch('/api/store');
      if (r.ok) {
        const d = await r.json();
        if (TN.isValid(d)) return d;
      }
    } catch (e) { /* use the sample data below */ }
    return TN.published();
  };

  TN.id = prefix => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  TN.slug = s => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  TN.money = (n, d) => d.settings.currency + ' ' + Number(n || 0).toLocaleString('en-US');
  TN.cat = (d, id) => d.categories.find(c => c.id === id);
  // Store look (theme). Only known names are accepted.
  TN.applyTheme = s => {
    const t = s && ['aurora', 'midnight', 'sunrise', 'mint'].includes(s.theme) ? s.theme : 'aurora';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('technest-theme', t); } catch (e) { /* private mode */ }
  };
  // Link to a product's own page (the name part is only for people and search engines).
  TN.productUrl = p => ('/p/' + p.id + '-' + TN.slug(p.name).slice(0, 60)).replace(/-$/, '');

  // Same category always gets the same colour for the product tile.
  TN.hue = str => {
    let h = 0;
    for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return h;
  };
  // Product picture: image if there is a safe one, else the emoji.
  TN.picture = (p, d) => {
    const c = TN.cat(d, p.category);
    const img = TN.safeUrl(p.image);
    const inner = img
      ? `<img src="${TN.esc(img)}" alt="${TN.esc(p.name)}" loading="lazy">`
      : `<span class="emoji">${TN.esc(p.emoji || (c && c.emoji) || '📦')}</span>`;
    return `<div class="pic" style="--h:${TN.hue(p.category)}">${inner}</div>`;
  };

  // The cart lives only in the visitor's own browser.
  let memoryCart = [];
  TN.cart = {
    get() { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch (e) { return memoryCart; } },
    set(items) { memoryCart = items; try { localStorage.setItem(CART_KEY, JSON.stringify(items)); } catch (e) { /* private mode */ } }
  };

  TN.toast = msg => {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(TN._t);
    TN._t = setTimeout(() => t.classList.remove('show'), 2600);
  };
})();
