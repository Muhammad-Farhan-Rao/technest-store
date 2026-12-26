// GET /api/activity -> admin only: the last admin actions (store saved, photos, order changes, sign-ins)
import { send, allow } from './_lib/http.js';
import { requireAdmin } from './_lib/auth.js';
import { readAudit, hasDataKey } from './_lib/storage.js';

export default async function handler(req, res) {
  if (!allow(req, res, ['GET'])) return;
  if (!requireAdmin(req, res)) return;
  if (!hasDataKey()) return send(res, 503, { error: 'DATA_KEY is not set in Vercel yet' });
  try {
    return send(res, 200, { entries: [...await readAudit()].reverse() });
  } catch (e) {
    console.error('activity failed:', e && e.name);
    return send(res, 500, { error: 'Server error' });
  }
}
