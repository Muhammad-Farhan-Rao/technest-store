// api/_lib/storage.js - the database: small JSON files in Vercel Blob.
//
//  store/store.json   products, categories, settings   (public, not secret)
//  store/orders.enc   customer orders                  (ENCRYPTED: has names/phones/addresses)
//  store/audit.enc    admin activity log               (ENCRYPTED)
//
// Every write is conditional (ifMatch = the version we read). If someone else
// changed the file in the meantime, the write is refused and we read again and
// retry. This stops two orders (or an order and an admin edit) from
// overwriting each other, so stock cannot be lost or sold twice.
import { put, head, BlobNotFoundError, BlobPreconditionFailedError } from '@vercel/blob';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export const STORE_PATH = 'store/store.json';
export const ORDERS_PATH = 'store/orders.enc';
export const AUDIT_PATH = 'store/audit.enc';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- encryption (AES-256-GCM, key from the DATA_KEY secret) ----------
export const hasDataKey = () => String(process.env.DATA_KEY || '').length >= 32;
const key = () => createHash('sha256').update('technest-data:' + process.env.DATA_KEY).digest();

function encrypt(text) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
function decrypt(b64) {
  const raw = Buffer.from(b64, 'base64');
  const d = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
}

// ---------- raw read / write ----------
async function readJson(path, encrypted) {
  try {
    const meta = await head(path);
    const r = await fetch(meta.url + '?t=' + Date.now());    // skip CDN cache
    if (!r.ok) throw new Error('Read failed');
    const text = await r.text();
    return { data: JSON.parse(encrypted ? decrypt(text) : text), etag: meta.etag };
  } catch (e) {
    if (e instanceof BlobNotFoundError) return null;           // not created yet
    throw e;
  }
}

async function writeJson(path, data, encrypted, etag) {
  const json = JSON.stringify(data);
  await put(path, encrypted ? encrypt(json) : json, {
    access: 'public',
    contentType: encrypted ? 'text/plain' : 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 60,
    ...(etag ? { ifMatch: etag } : {})
  });
}

// Read-change-write with retry. `change(current)` gets the current data (or
// null) and returns the new data, or undefined for "no change". It may throw
// (HttpError) to cancel. It can run more than once, so keep it free of side effects.
export async function updateJson(path, encrypted, change) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const cur = await readJson(path, encrypted);
    const next = await change(cur ? cur.data : null);
    if (next === undefined) return cur ? cur.data : null;
    try {
      await writeJson(path, next, encrypted, cur ? cur.etag : undefined);
      return next;
    } catch (e) {
      if (!(e instanceof BlobPreconditionFailedError)) throw e;
      await sleep(40 + Math.random() * 120);                   // someone else wrote first
    }
  }
  throw new HttpError(409, 'The store is busy. Please try again.');
}

// ---------- the three databases ----------
export const readStore = async () => (await readJson(STORE_PATH, false))?.data ?? null;
export const updateStore = change => updateJson(STORE_PATH, false, change);

export const readOrders = async () => (await readJson(ORDERS_PATH, true))?.data ?? { seq: 1000, orders: [] };
export const updateOrders = change => updateJson(ORDERS_PATH, true, cur => change(cur || { seq: 1000, orders: [] }));

export async function readAudit() {
  if (!hasDataKey()) return [];
  return (await readJson(AUDIT_PATH, true))?.data ?? [];
}
// Never lets a logging problem break the real action.
export async function audit(action, detail) {
  if (!hasDataKey()) return;
  try {
    await updateJson(AUDIT_PATH, true, cur =>
      [...(cur || []), { at: new Date().toISOString(), action, detail: String(detail || '').slice(0, 120) }].slice(-200));
  } catch (e) { console.error('audit failed:', e && e.name); }
}
