// js/common.js - helpers shared by the shop (index.html) and the admin page.
// Data model: { settings, categories[], products[] } (see data/store.js).
// Admin edits are saved in this browser (localStorage). To publish them for
// everyone, download store.js from the admin page and replace data/store.js.
(function () {
  const DATA_KEY = 'technest-data-v1';
  const CART_KEY = 'technest-cart-v1';
  const TN = (window.TN = {});

  // Escape text before putting it into HTML (stops broken markup / injection).
  TN.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  TN.published = () => JSON.parse(JSON.stringify(window.TN_DEFAULT));
  TN.hasLocalChanges = () => localStorage.getItem(DATA_KEY) !== null;

  TN.load = () => {
    try {
      const raw = localStorage.getItem(DATA_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && d.settings && Array.isArray(d.categories) && Array.isArray(d.products)) return d;
      }
    } catch (e) { /* fall back to the published data */ }
    return TN.published();
  };
  TN.save = d => {
    try { localStorage.setItem(DATA_KEY, JSON.stringify(d)); return true; }
    catch (e) { return false; }                       // storage full
  };
  TN.resetLocal = () => localStorage.removeItem(DATA_KEY);

  TN.id = prefix => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  TN.slug = s => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  TN.money = (n, d) => d.settings.currency + ' ' + Number(n || 0).toLocaleString('en-US');
  TN.cat = (d, id) => d.categories.find(c => c.id === id);

  // Same category always gets the same colour for the product tile.
  TN.hue = str => {
    let h = 0;
    for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return h;
  };
  // Product picture: uploaded/linked image if there is one, else the emoji.
  TN.picture = (p, d) => {
    const c = TN.cat(d, p.category);
    const inner = p.image
      ? `<img src="${TN.esc(p.image)}" alt="${TN.esc(p.name)}" loading="lazy">`
      : `<span class="emoji">${TN.esc(p.emoji || (c && c.emoji) || '📦')}</span>`;
    return `<div class="pic" style="--h:${TN.hue(p.category)}">${inner}</div>`;
  };

  TN.cart = {
    get() { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch (e) { return []; } },
    set(items) { localStorage.setItem(CART_KEY, JSON.stringify(items)); }
  };

  TN.toast = msg => {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(TN._t);
    TN._t = setTimeout(() => t.classList.remove('show'), 2200);
  };
})();
