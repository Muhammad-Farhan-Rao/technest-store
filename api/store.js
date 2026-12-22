// GET  /api/store  -> public: the products, categories and settings
// PUT  /api/store  -> admin only: validate, then save
import { send, allow, isSameOriginJson, clientIp, readBody } from './_lib/http.js';
import { requireAdmin } from './_lib/auth.js';
import { limited } from './_lib/limit.js';
import { sanitizeStore, ValidationError } from './_lib/validate.js';
import { readStore, writeStore } from './_lib/storage.js';

export default async function handler(req, res) {
  if (!allow(req, res, ['GET', 'PUT'])) return;
  try {
    if (req.method === 'GET') {
      const data = await readStore();
      if (!data) return send(res, 404, { error: 'No saved store yet' });
      return send(res, 200, data, 'public, s-maxage=15, stale-while-revalidate=30');
    }

    if (!isSameOriginJson(req)) return send(res, 403, { error: 'Forbidden' });
    if (!requireAdmin(req, res)) return;
    const wait = limited('write:' + clientIp(req), 30, 60000);
    if (wait) {
      res.setHeader('Retry-After', String(wait));
      return send(res, 429, { error: 'Too many requests. Try again in ' + wait + ' seconds.' });
    }
    const body = readBody(req);
    if (!body) return send(res, 400, { error: 'Invalid JSON' });
    const clean = sanitizeStore(body);
    await writeStore(clean);
    return send(res, 200, clean);
  } catch (e) {
    if (e instanceof ValidationError) return send(res, 400, { error: e.message });
    console.error('store route failed:', e && e.name);      // never log secrets
    return send(res, 500, { error: 'Server error' });
  }
}
