// POST /api/login  { password, code? }  -> sets the session cookie
// If ADMIN_TOTP_SECRET is set, the 6-digit authenticator code is required too.
import { send, allow, isSameOriginJson, clientIp, readBody } from './_lib/http.js';
import { isConfigured, verifyPassword, makeSession, sessionCookie } from './_lib/auth.js';
import { totpEnabled, verifyTotp } from './_lib/totp.js';
import { limited, forgive } from './_lib/limit.js';
import { audit } from './_lib/storage.js';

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
    // Always check both parts so the answer does not reveal which one was wrong.
    const passwordOk = Boolean(body) && await verifyPassword(body.password, process.env.ADMIN_PASSWORD_HASH);
    const codeOk = !totpEnabled() || (Boolean(body) && verifyTotp(body.code));
    if (!passwordOk || !codeOk) {
      await sleep(400);                                   // slows guessing
      return send(res, 401, { error: totpEnabled() ? 'Wrong password or code' : 'Wrong password' });
    }
    forgive(key);
    res.setHeader('Set-Cookie', sessionCookie(makeSession(), req));
    await audit('admin signed in', '');
    return send(res, 200, { ok: true });
  } catch (e) {
    console.error('login failed:', e && e.name);
    return send(res, 500, { error: 'Server error' });
  }
}
