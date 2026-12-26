// api/_lib/site.js - helpers for pages the server builds (product pages, sitemap).
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const slugify = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

// /p/<id>-<name>  (the name part is only for people and search engines)
export const productPath = p => `/p/${p.id}-${slugify(p.name)}`.replace(/-$/, '');

// Find a product from the last part of the URL. The longest matching id wins.
export function findBySlug(store, slug) {
  const s = String(slug || '');
  let best = null;
  for (const p of store.products) {
    if ((s === p.id || s.startsWith(p.id + '-')) && (!best || p.id.length > best.id.length)) best = p;
  }
  return best;
}

export const baseUrl = req => process.env.SITE_URL || 'https://' + req.headers.host;
export const money = (n, store) => `${store.settings.currency} ${Number(n || 0).toLocaleString('en-US')}`;
export const httpsImage = p => (/^https:\/\/[^\s"'<>\\]+$/i.test(p.image || '') ? p.image : '');

export function hue(str) {
  let h = 0;
  for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export function picture(p, store) {
  const cat = store.categories.find(c => c.id === p.category);
  const img = httpsImage(p);
  const inner = img
    ? `<img src="${esc(img)}" alt="${esc(p.name)}" loading="lazy">`
    : `<span class="emoji">${esc(p.emoji || (cat && cat.emoji) || '📦')}</span>`;
  return `<div class="pic" style="--h:${hue(p.category)}">${inner}</div>`;
}
