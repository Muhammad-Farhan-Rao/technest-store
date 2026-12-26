# Security notes

## How the shop is protected
| Area | What is done |
|---|---|
| Admin login | Password stored only as a scrypt hash (128 MB memory cost, random salt). Optional authenticator-app code. Login is limited to 5 tries per 10 minutes per visitor in code, plus a Vercel Firewall rule. |
| Sessions | Signed cookie, HttpOnly, Secure, SameSite=Strict, 8 hours. Changing the password signs everyone out. |
| Admin routes | Every write route checks the login again on the server. The admin page itself is public HTML with no data in it. |
| Cross-site attacks | Changes are accepted only from our own pages (Origin check, JSON only, SameSite cookie). No CORS headers are sent, so other sites cannot read the API. |
| Orders | Prices, stock and totals are worked out on the server. Stock is reserved with a conditional save, so two orders cannot take the same item. Order requests are limited to 10 per 10 minutes per visitor and have a hidden spam-bot trap. |
| Customer data | Orders (name, phone, address) and the activity log are stored **encrypted** (AES-256-GCM, key = `DATA_KEY`). |
| Input | Everything the admin or a customer sends is checked on the server: types, sizes, allowed characters; unknown fields are dropped. Photos must be https links or real JPEG/PNG/WebP files (checked by file content). |
| XSS | Text is escaped whenever it is shown. Content-Security-Policy allows scripts only from this site. |
| Headers | CSP, HSTS, no framing, no MIME sniffing, strict referrer policy, restricted browser features. |
| Files | Only `public/` is served. Source code, README, config and scripts are not downloadable. |
| Secrets | Only in Vercel environment variables (type Secret). `.gitignore` blocks `.env` files. The browser never sees a storage key. |
| Dependencies | One: `@vercel/blob` (pinned). Run `npm audit` before each release. |

## Known limits (be aware)
- One shared admin account. Use a long unique password and turn on 2-step login.
- Rate limiting inside the code is per server instance. The Firewall rule is the strong, global limit.
- Product data is public by design. Your WhatsApp number is public.
- Storage is JSON files, not a database. It is fine for a small shop (hundreds of products, a few thousand orders). Move to a real database when you grow.
- The page policy still allows inline styles (`style-src 'unsafe-inline'`) because tiles use inline colours.
- Anyone who steals **both** the Blob store access **and** `DATA_KEY` could read orders. Keep `DATA_KEY` secret and never reuse it.

## If something leaks
1. **Password or session secret:** run `npm run hash-password`, replace `ADMIN_PASSWORD_HASH` and `SESSION_SECRET` in Vercel, redeploy. All sessions end.
2. **`DATA_KEY`:** changing it makes old orders unreadable. Download your orders first (Admin -> Orders), then set a new key.
3. **Secret committed to git:** treat it as public. Rotate it, then remove it from history (`git filter-repo`) or delete and recreate the repository.

## Before each release
`npm audit`, search the code for secrets (`git grep -nIiE "secret|password|token|api[_-]?key"`), test sign-in, an order and an admin save on a preview deployment.
