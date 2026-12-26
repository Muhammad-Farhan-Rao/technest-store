// api/_lib/totp.js - 6-digit authenticator-app codes (RFC 6238), no libraries.
// Turned on by setting ADMIN_TOTP_SECRET (a base32 secret) in Vercel.
import { createHmac, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export const totpEnabled = () => /^[A-Z2-7]{16,}$/.test(String(process.env.ADMIN_TOTP_SECRET || ''));

export function base32Decode(s) {
  let bits = '';
  for (const c of String(s).toUpperCase().replace(/=+$/, '')) {
    const i = ALPHABET.indexOf(c);
    if (i < 0) throw new Error('bad base32');
    bits += i.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export function codeAt(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const o = h[h.length - 1] & 0x0f;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1000000).padStart(6, '0');
}

// Accepts the current code and the one before/after it (clock drift).
export function verifyTotp(code, secret = process.env.ADMIN_TOTP_SECRET, now = Date.now()) {
  const given = Buffer.from(String(code || '').replace(/\s/g, ''));
  if (given.length !== 6) return false;
  const step = Math.floor(now / 30000);
  let ok = false;
  for (const d of [-1, 0, 1]) {
    const want = Buffer.from(codeAt(secret, step + d));
    if (timingSafeEqual(given, want)) ok = true;           // no early exit
  }
  return ok;
}
