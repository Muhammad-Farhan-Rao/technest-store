// api/_lib/limit.js - simple in-memory rate limiter.
// Serverless instances do not share memory, so this is a first line of defence
// only. The Vercel Firewall rule on /api/login is the real, global limit.
const buckets = new Map();

// Returns 0 when allowed, or the number of seconds to wait when blocked.
export function limited(key, max, windowMs) {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
  }
  let b = buckets.get(key);
  if (!b || b.reset <= now) { b = { count: 0, reset: now + windowMs }; buckets.set(key, b); }
  b.count += 1;
  return b.count > max ? Math.ceil((b.reset - now) / 1000) : 0;
}

export function forgive(key) { buckets.delete(key); }
