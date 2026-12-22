// POST /api/logout -> clears the session cookie
import { send, allow, isSameOriginJson } from './_lib/http.js';
import { clearCookie } from './_lib/auth.js';

export default function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  if (!isSameOriginJson(req)) return send(res, 403, { error: 'Forbidden' });
  res.setHeader('Set-Cookie', clearCookie());
  return send(res, 200, { ok: true });
}
