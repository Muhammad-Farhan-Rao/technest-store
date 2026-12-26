// POST /api/upload  { image: "data:image/jpeg;base64,..." }  -> { url }
// Admin only. Saves a product photo as a real file instead of text inside the
// product data (which made every page load heavier).
import { put } from '@vercel/blob';
import { randomBytes } from 'node:crypto';
import { send, allow, isSameOriginJson, clientIp, readBody } from './_lib/http.js';
import { requireAdmin } from './_lib/auth.js';
import { limited } from './_lib/limit.js';
import { audit } from './_lib/storage.js';

const MAX_BYTES = 450 * 1024;

// Decide the real file type from its first bytes (never from the name).
function sniff(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ['jpg', 'image/jpeg'];
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ['png', 'image/png'];
  if (buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return ['webp', 'image/webp'];
  return null;
}

export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  if (!isSameOriginJson(req)) return send(res, 403, { error: 'Forbidden' });
  if (!requireAdmin(req, res)) return;
  const wait = limited('upload:' + clientIp(req), 40, 10 * 60 * 1000);
  if (wait) return send(res, 429, { error: 'Too many uploads. Try again in a few minutes.' });

  try {
    const body = readBody(req);
    const m = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body && body.image || ''));
    if (!m) return send(res, 400, { error: 'Send a JPEG, PNG or WebP image' });
    const buf = Buffer.from(m[1], 'base64');
    if (buf.length > MAX_BYTES) return send(res, 413, { error: 'Image is too large (max 450 KB)' });
    const kind = sniff(buf);
    if (!kind) return send(res, 400, { error: 'That file is not a real image' });

    const file = await put(`images/${randomBytes(8).toString('hex')}.${kind[0]}`, buf, {
      access: 'public',
      contentType: kind[1],
      addRandomSuffix: false,
      cacheControlMaxAge: 31536000
    });
    await audit('photo uploaded', file.pathname);
    return send(res, 200, { url: file.url });
  } catch (e) {
    console.error('upload failed:', e && e.name);
    return send(res, 500, { error: 'Upload failed' });
  }
}
