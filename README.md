# TechNest - small electronics store

An online store for earbuds, handsfree, mice, chargers, power banks, speakers, smart watches and accessories.
Plain HTML, CSS and JavaScript pages plus a small Vercel server (the `api/` folder). Products and orders are kept in Vercel Blob.

## What it does
**Shop (customers)**
- Search, categories, sorting, a page for every product (good for Google and WhatsApp link previews), sitemap.
- Cart and checkout. The **server** prices the order and takes the stock, so prices cannot be changed in the browser and the last item cannot be sold twice.
- After ordering, the customer sends the order text to your WhatsApp. Payment is cash on delivery.
- Delivery fee and "free delivery over" amount, help pages (delivery, returns, privacy, contact), keyboard-friendly cart, 404 page.

**Admin (`/admin`, you only)**
- Sign in with a password (and an optional authenticator code).
- Products, categories, photo upload, CSV import, settings, orders (with status and cancel/restock), activity log, backup.

## Folder map
    public/          the website (only this folder is served)
      index.html, admin.html, info.html, 404.html
      css/  js/  data/store.js (sample data and fallback)  favicon.svg  robots.txt
    api/             the server
      store.js order.js orders.js upload.js activity.js   data routes
      login.js logout.js session.js                      admin sign-in
      product.js sitemap.js                              pages for search engines
      _lib/          shared code (auth, validation, storage, rate limit)
    scripts/hash-password.mjs   makes the password hash and secrets
    vercel.json      security headers and routes
    SECURITY.md      how it is protected, and what to do if something leaks

## Secrets (Vercel -> Project -> Settings -> Environment Variables, type **Secret**)
| Name | What it is | Required |
|---|---|---|
| `ADMIN_PASSWORD_HASH` | Your password, hashed. Made by `npm run hash-password`. | yes |
| `SESSION_SECRET` | Random text that signs login cookies. | yes |
| `DATA_KEY` | Random text that encrypts orders and the activity log. | yes, for orders |
| `ADMIN_TOTP_SECRET` | Turns on 2-step login (authenticator app). | optional |
| `SITE_URL` | Your final address, e.g. `https://www.yourshop.com`. | optional (custom domain) |
| `BLOB_STORE_ID` | Added automatically when you connect the Blob store. | automatic |

Make a random value (for `DATA_KEY`):

    node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"

Make a 2-step secret (for `ADMIN_TOTP_SECRET`), then in your authenticator app choose "Enter a setup key", type "time based":

    node -e "const A='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';console.log(Array.from(require('crypto').randomBytes(20),b=>A[b%32]).join(''))"

Add one with `vercel env add NAME production`, then **redeploy** (push to GitHub, or `vercel --prod`).
**Never put these values in a file or in git.**

## First-time setup
1. `npm install`
2. Add the secrets above. Create a **Public** Blob store in Vercel (Storage tab) and connect it to the project.
3. Push to GitHub. Vercel deploys.
4. Open `/admin`, sign in. The first sign-in saves the sample products to the store.
5. In Settings add your **WhatsApp number**, delivery fee and currency. Replace the sample products and prices.
6. Edit `public/info.html` so the delivery, returns and privacy text is true for your shop.
7. Vercel dashboard -> Firewall: add a rate-limit rule for path `/api/login` (5 per minute per IP).
8. Vercel dashboard -> Analytics: click Enable (visit counts without cookies).

## Everyday use
- **Orders:** Admin -> Orders. Open an order, change its status. Cancelling returns the items to stock.
- **Change the admin password:** run `npm run hash-password`, replace `ADMIN_PASSWORD_HASH` (and `SESSION_SECRET`) in Vercel, redeploy. Everyone is signed out.
- **Custom domain:** add it in Vercel, set `SITE_URL`, and change the `Sitemap:` line in `public/robots.txt`.

## Run on your laptop
Static pages: `python -m http.server 8000 --directory public`. The login, orders and saving need the server, so use `vercel dev` after `vercel link` and `vercel env pull`.

## Not included yet
Online card payments (needs a merchant account), real customer reviews, customer accounts, a social-share image. Ratings are hidden until real reviews exist.

The sample products and prices are placeholders. Replace them with your real stock.
