// POST /api/login  { password }  -> sets the session cookie
import { send, allow, isSameOriginJson, clientIp, readBody } from './_lib/http.js';
import { isConfigured, verifyPassword, makeSession, sessionCookie } from './_lib/auth.js';
import { limited, forgive } from './_lib/limit.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));

export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  if (!isSameOriginJson(req)) return send(res, 403, { error: 'Forbidden' });
  if (!isConfigured()) return send(res, 503, { error: 'Admin login is not set up yet' });

  const key = 'login:' + clientIp(req);
  const wait = limited(key, 5, 10 * 60 * 1000);          // 5 tries per 10 minutes
  if (wait) {
    res.setHeader('Retry-After', String(wait));
    return send(res, 429, { error: 'Too many attempts. Try again in ' + Math.ceil(wait / 60) + ' minute(s).' });
  }

  try {
    const body = readBody(req);
    const ok = body && await verifyPassword(body.password, process.env.ADMIN_PASSWORD_HASH);
    if (!ok) {
      await sleep(400);                                   // slows guessing
      return send(res, 401, { error: 'Wrong password' });
    }
    forgive(key);
    res.setHeader('Set-Cookie', sessionCookie(makeSession(), req));
    return send(res, 200, { ok: true });
  } catch (e) {
    console.error('login failed:', e && e.name);
    return send(res, 500, { error: 'Server error' });
  }
}
