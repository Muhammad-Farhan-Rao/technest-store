// GET /sitemap.xml (rewritten to /api/sitemap) - lists the shop, help page and every product.
import { allow } from './_lib/http.js';
import { readStore } from './_lib/storage.js';
import { esc, productPath, baseUrl } from './_lib/site.js';

export default async function handler(req, res) {
  if (!allow(req, res, ['GET'])) return;
  try {
    const store = await readStore();
    const base = baseUrl(req);
    const urls = ['/', '/info', ...(store ? store.products.map(productPath) : [])];
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls.map(u => `  <url><loc>${esc(base + u)}</loc></url>`).join('\n') + '\n</urlset>\n';
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    res.end(xml);
  } catch (e) {
    console.error('sitemap failed:', e && e.name);
    res.statusCode = 500;
    res.end('Server error');
  }
}
