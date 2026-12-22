// api/_lib/auth.js - password hashing and login sessions (Node built-ins only).
//
// Passwords: scrypt with a random salt (OWASP-recommended settings). Only the
// hash is stored, in the ADMIN_PASSWORD_HASH environment variable.
// Sessions: a signed token in an HttpOnly cookie. Nothing is stored on the
// server. The signing key is derived from SESSION_SECRET and the password hash,
// so changing the password signs everyone out.
import { scrypt, timingSafeEqual, createHmac, randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { send } from './http.js';

const scryptAsync = promisify(scrypt);
const N = 2 ** 17, R = 8, P = 1, KEY_LEN = 64;     // ~128 MB, ~0.3 s per check
const COOKIE = 'tn_session';
const SESSION_SECONDS = 8 * 60 * 60;               // 8 hours
const MAX_PASSWORD = 200;                          // stops huge-input abuse

const memoryFor = (n, r) => 256 * n * r;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, KEY_LEN, { N, r: R, p: P, maxmem: memoryFor(N, R) });
  return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || password.length === 0 || password.length > MAX_PASSWORD) return false;
  const parts = String(stored || '').split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, salt, hash] = parts;
  const expected = Buffer.from(hash, 'base64');
  const key = await scryptAsync(password, Buffer.from(salt, 'base64'), expected.length,
    { N: Number(n), r: Number(r), p: Number(p), maxmem: memoryFor(Number(n), Number(r)) });
  return key.length === expected.length && timingSafeEqual(key, expected);   // constant time
}

export function isConfigured() {
  return Boolean(process.env.ADMIN_PASSWORD_HASH) && String(process.env.SESSION_SECRET || '').length >= 32;
}

const signingKey = () =>
  createHmac('sha256', process.env.SESSION_SECRET).update(process.env.ADMIN_PASSWORD_HASH).digest();
const sign = payload => createHmac('sha256', signingKey()).update(payload).digest('base64url');

export function makeSession() {
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS })).toString('base64url');
  return payload + '.' + sign(payload);
}

function readCookie(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}

export function isLoggedIn(req) {
  if (!isConfigured()) return false;
  const [payload, sig] = readCookie(req, COOKIE).split('.');
  if (!payload || !sig) return false;
  const a = Buffer.from(sig), b = Buffer.from(sign(payload));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try { return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > Date.now() / 1000; }
  catch (e) { return false; }
}

export function sessionCookie(token, req) {
  const local = /^localhost(:|$)/.test(String(req.headers.host || ''));
  return `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_SECONDS}${local ? '' : '; Secure'}`;
}
export const clearCookie = () => `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0; Secure`;

// Use at the top of any route that only the admin may call.
export function requireAdmin(req, res) {
  if (!isConfigured()) { send(res, 503, { error: 'Admin login is not set up yet' }); return false; }
  if (!isLoggedIn(req)) { send(res, 401, { error: 'Please sign in' }); return false; }
  return true;
}
