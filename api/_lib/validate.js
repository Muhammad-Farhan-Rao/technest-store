// api/_lib/validate.js - check and clean everything the admin sends.
// Never trust the browser: unknown fields are dropped, types and sizes are
// forced, and text has control characters and < > removed. (The pages also
// escape text when showing it, so XSS is blocked twice.)

export class ValidationError extends Error {}
const bad = message => { throw new ValidationError(message); };

export const THEMES = ['aurora', 'midnight', 'sunrise', 'mint'];
export const HERO_STYLES = ['split', 'center'];

export const text = (v, max) =>
  String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export function whole(v, min, max, label) {
  const n = Number(v);
  if (!Number.isFinite(n)) bad(label + ' must be a number');
  return Math.min(max, Math.max(min, Math.round(n)));
}

// Allowed photo sources: https link, a file in images/, or an uploaded photo.
export function safeImage(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return '';
  if (/^https:\/\/[^\s"'<>\\]{1,1990}$/i.test(s)) return s;
  if (/^images\/[\w./-]{1,200}$/.test(s) && !s.includes('..')) return s;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]{1,400000}$/.test(s)) return s;
  return bad('Photo must be an https link, an images/ file or an uploaded photo');
}

// `current` is the data already saved on the server. Stock is changed by
// customer orders, so when the admin page does not send a stock number we
// keep the server's number instead of an old one from the browser.
export function sanitizeStore(input, current) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) bad('Invalid data');
  const s = input.settings || {};
  const settings = {
    storeName: text(s.storeName, 40) || 'My Store',
    tagline: text(s.tagline, 80),
    whatsapp: String(s.whatsapp || '').replace(/\D/g, '').slice(0, 15),
    currency: text(s.currency, 6) || 'Rs',
    currencyCode: /^[A-Z]{3}$/.test(String(s.currencyCode || '')) ? s.currencyCode : 'PKR',
    deliveryFee: whole(s.deliveryFee || 0, 0, 100000, 'Delivery fee'),
    freeDeliveryOver: whole(s.freeDeliveryOver || 0, 0, 10000000, 'Free delivery amount'),
    theme: THEMES.includes(s.theme) ? s.theme : 'aurora',
    heroStyle: HERO_STYLES.includes(s.heroStyle) ? s.heroStyle : 'split',
    promo: s.promo === undefined ? 'Order on WhatsApp - cash on delivery' : text(s.promo, 80)
  };

  if (!Array.isArray(input.categories) || input.categories.length > 40) bad('Too many categories');
  const ids = new Set();
  const categories = input.categories.map(c => {
    const id = String((c && c.id) || '');
    if (!/^[a-z0-9-]{1,40}$/.test(id)) bad('Invalid category id');
    if (ids.has(id)) bad('Duplicate category id');
    ids.add(id);
    const name = text(c.name, 40);
    if (!name) bad('Category name is required');
    return { id, name, emoji: text(c.emoji, 8) };
  });

  if (!Array.isArray(input.products) || input.products.length > 500) bad('Too many products');
  const oldStock = new Map(((current && current.products) || []).map(p => [p.id, p.stock]));
  const used = new Set();
  const products = input.products.map(p => {
    if (!p || typeof p !== 'object') bad('Invalid product');
    const id = String(p.id || '');
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) bad('Invalid product id');
    if (used.has(id)) bad('Duplicate product id');
    used.add(id);
    if (!ids.has(p.category)) bad('Product has an unknown category');
    const name = text(p.name, 90);
    if (!name) bad('Product name is required');
    const stock = p.stock === undefined || p.stock === null
      ? (oldStock.has(id) ? oldStock.get(id) : 0)
      : whole(p.stock, 0, 100000, 'Stock');
    return {
      id, name, category: p.category,
      price: whole(p.price, 0, 10000000, 'Price'),
      oldPrice: whole(p.oldPrice || 0, 0, 10000000, 'Old price'),
      stock,
      emoji: text(p.emoji, 8),
      image: safeImage(p.image),
      rating: Math.round(Math.min(5, Math.max(0, Number(p.rating) || 0)) * 10) / 10,
      badge: text(p.badge, 14),
      featured: p.featured === true,
      desc: text(p.desc, 300)
    };
  });

  const clean = { settings, categories, products };
  if (JSON.stringify(clean).length > 1500000) bad('Data is too large. Use uploaded photos or image links.');
  return clean;
}
