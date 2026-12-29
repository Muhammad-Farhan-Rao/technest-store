// GET /p/<id>-<name>  (rewritten to /api/product?slug=...)
// A complete HTML page for one product, built on the server so search engines
// and link previews (WhatsApp, Facebook) can read the name, price and photo.
import { allow } from './_lib/http.js';
import { readStore } from './_lib/storage.js';
import { esc, productPath, findBySlug, baseUrl, money, httpsImage, picture } from './_lib/site.js';

function page(res, status, html, cache) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  res.end(html);
}

const head = (title, extra = '', theme = 'aurora') => `<!DOCTYPE html>
<html lang="en" data-theme="${esc(theme)}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/css/style.css"><link rel="stylesheet" href="/css/extra.css"><link rel="stylesheet" href="/css/themes.css"><link rel="stylesheet" href="/css/fx.css">${extra}</head>`;

export default async function handler(req, res) {
  if (!allow(req, res, ['GET'])) return;
  try {
    const store = await readStore();
    const p = store && findBySlug(store, req.query && req.query.slug);
    if (!p) {
      return page(res, 404, head('Product not found') + `<body><main class="wrap" style="padding:80px 0;text-align:center">
        <h1>Product not found</h1><p class="muted">It may have been removed.</p><a class="btn" href="/" style="text-decoration:none">Back to the shop</a></main></body></html>`,
        'public, s-maxage=30');
    }

    const s = store.settings;
    const url = baseUrl(req) + productPath(p);
    const cat = store.categories.find(c => c.id === p.category);
    const img = httpsImage(p);
    const desc = p.desc || `${p.name} at ${s.storeName}`;
    const inStock = p.stock > 0;
    const off = p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;

    const ld = {
      '@context': 'https://schema.org', '@type': 'Product',
      name: p.name, description: desc, sku: p.id, category: cat ? cat.name : undefined,
      image: img ? [img] : undefined,
      offers: {
        '@type': 'Offer', url, priceCurrency: s.currencyCode || 'PKR', price: p.price,
        availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'
      }
    };
    const meta = `
<meta name="description" content="${esc(desc.slice(0, 160))}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="product"><meta property="og:site_name" content="${esc(s.storeName)}">
<meta property="og:title" content="${esc(p.name)}"><meta property="og:description" content="${esc(desc.slice(0, 200))}">
<meta property="og:url" content="${esc(url)}">${img ? `<meta property="og:image" content="${esc(img)}">` : ''}
<meta name="twitter:card" content="${img ? 'summary_large_image' : 'summary'}">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;

    const related = store.products.filter(x => x.category === p.category && x.id !== p.id).slice(0, 4);
    const html = head(`${p.name} - ${s.storeName}`, meta, s.theme) + `<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap">
  <a class="logo" href="/"><span>${esc(s.storeName)}</span></a>
  <a class="btn ghost cart-btn" href="/?cart=1">🛒 Cart</a>
</div></header>
<main id="main" class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Shop</a> / ${cat ? `<a href="/?cat=${esc(cat.id)}">${esc(cat.name)}</a> / ` : ''}${esc(p.name)}</nav>
  <article class="detail" style="padding:20px 0">
    ${picture(p, store)}
    <div>
      <h1 style="margin:4px 0">${esc(p.name)}</h1>
      <div class="price" style="font-size:28px;margin:8px 0">${money(p.price, store)}${off ? `<s>${money(p.oldPrice, store)}</s> <span class="off" style="position:static">-${off}%</span>` : ''}</div>
      <p>${esc(p.desc)}</p>
      <p class="stock ${inStock ? (p.stock <= 10 ? 'low' : 'in') : 'low'}">${inStock ? (p.stock <= 10 ? `Only ${p.stock} left` : 'In stock') : 'Out of stock'}</p>
      <p class="muted">Delivery: ${s.deliveryFee ? money(s.deliveryFee, store) : 'free'}${s.freeDeliveryOver ? `, free over ${money(s.freeDeliveryOver, store)}` : ''}. Cash on delivery.</p>
      <button class="btn" data-add="${esc(p.id)}" data-stock="${p.stock}" ${inStock ? '' : 'disabled'}>${inStock ? 'Add to cart' : 'Sold out'}</button>
      <a class="btn ghost" href="/?cart=1" style="text-decoration:none;margin-left:8px">View cart</a>
    </div>
  </article>
  ${related.length ? `<h2>More in ${esc(cat ? cat.name : 'this category')}</h2><div class="grid">${related.map(r => `
    <article class="card"><div class="pic-wrap">${picture(r, store)}</div>
      <div class="body"><h3><a class="plink" href="${esc(productPath(r))}">${esc(r.name)}</a></h3>
      <div class="price">${money(r.price, store)}</div></div></article>`).join('')}</div>` : ''}
</main>
<footer><div class="wrap"><b>${esc(s.storeName)}</b> - ${esc(s.tagline)}<br>
  <a href="/info#delivery">Delivery</a> · <a href="/info#returns">Returns</a> · <a href="/info#privacy">Privacy</a> · <a href="/info#contact">Contact</a></div></footer>
<script src="/js/common.js"></script><script src="/js/fx.js"></script><script src="/js/product.js"></script>
<script defer src="/_vercel/insights/script.js"></script>
</body></html>`;
    return page(res, 200, html, 'public, s-maxage=60, stale-while-revalidate=300');
  } catch (e) {
    console.error('product page failed:', e && e.name);
    return page(res, 500, head('Error') + '<body><main class="wrap" style="padding:80px 0"><h1>Something went wrong</h1><a href="/">Back to the shop</a></main></body></html>', 'no-store');
  }
}
