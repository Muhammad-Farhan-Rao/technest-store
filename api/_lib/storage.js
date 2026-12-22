// api/_lib/storage.js - the product database: one JSON file in Vercel Blob.
// The access token (BLOB_READ_WRITE_TOKEN) exists only on the server. The
// browser can never write to the store; it must go through /api/store.
import { put, head, BlobNotFoundError } from '@vercel/blob';

const PATH = 'store/store.json';

export async function readStore() {
  try {
    const meta = await head(PATH);
    const r = await fetch(meta.url + '?t=' + Date.now());   // skip CDN cache
    if (!r.ok) throw new Error('Store read failed');
    return await r.json();
  } catch (e) {
    if (e instanceof BlobNotFoundError) return null;         // nothing saved yet
    throw e;
  }
}

export async function writeStore(data) {
  await put(PATH, JSON.stringify(data), {
    access: 'public',                 // product data is public anyway
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 60
  });
}
