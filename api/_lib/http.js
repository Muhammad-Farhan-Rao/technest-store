// api/_lib/http.js - small helpers shared by every API route.
// Files that start with "_" are not exposed as routes by Vercel.

export function send(res, status, body, cache = 'no-store') {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(body));
}

// Only the listed methods are allowed. No CORS headers are ever sent, so
// browsers block other websites from reading our API responses.
export function allow(req, res, methods) {
  if (methods.includes(req.method)) return true;
  res.setHeader('Allow', methods.join(', '));
  send(res, 405, { error: 'Method not allowed' });
  return false;
}

// CSRF defence for routes that change data: the request must come from
// our own pages (Origin = our host) and must be JSON (which cross-site
// forms cannot send).
export function isSameOriginJson(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  let host;
  try { host = new URL(origin).host; } catch (e) { return false; }
  const type = String(req.headers['content-type'] || '');
  return host === req.headers.host && type.startsWith('application/json');
}

// Vercel sets these headers itself, so a visitor cannot fake them.
export function clientIp(req) {
  const raw = req.headers['x-real-ip'] || req.headers['x-forwarded-for'] ||
    (req.socket && req.socket.remoteAddress) || 'unknown';
  return String(raw).split(',')[0].trim();
}

export function readBody(req) {
  try { return req.body && typeof req.body === 'object' ? req.body : null; }
  catch (e) { return null; }                     // invalid JSON
}
