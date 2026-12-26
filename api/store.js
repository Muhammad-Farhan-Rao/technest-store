// GET  /api/store  -> public: products, categories, settings (and `rev`)
// PUT  /api/store  -> admin only: { rev, data }. Checks the login, the data,
//                     and that nobody else saved in the meantime (rev).
import { send, allow, isSameOriginJson, clientIp, readBody } from './_lib/http.js';
import { requireAdmin } from './_lib/auth.js';
import { limited } from './_lib/limit.js';
import { sanitizeStore, ValidationError } from './_lib/validate.js';
import { readStore, updateStore, audit, HttpError } from './_lib/storage.js';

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
    if (!body || typeof body.data !== 'object') return send(res, 400, { error: 'Invalid JSON' });
    const sentRev = Number(body.rev) || 0;

    const saved = await updateStore(current => {
      if ((current ? current.rev || 0 : 0) !== sentRev)
        throw new HttpError(409, 'Someone saved changes since you opened this page. Reload and try again.');
      const next = sanitizeStore(body.data, current);
      next.rev = sentRev + 1;
      return next;
    });
    await audit('store saved', `${saved.products.length} products, ${saved.categories.length} categories`);
    return send(res, 200, saved);
  } catch (e) {
    if (e instanceof ValidationError) return send(res, 400, { error: e.message });
    if (e instanceof HttpError) return send(res, e.status, { error: e.message });
    console.error('store route failed:', e && e.name);
    return send(res, 500, { error: 'Server error' });
  }
}
