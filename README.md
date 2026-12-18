# TechNest - small electronics store

A fast online store for earbuds, handsfree, mice, chargers, power banks, speakers,
smart watches and accessories. Plain HTML, CSS and JavaScript. No build step, no
framework, no database.

- **Shop:** `index.html` - search, categories, sorting, product details, cart.
  Customers send their order to your **WhatsApp** (cash on delivery).
- **Admin:** `admin.html` (on Vercel: `/admin`) - add, edit and delete products and
  categories, change store name, tagline and WhatsApp number.

## Run it on your laptop
Double-click `index.html`, or run a small server from this folder:

    python -m http.server 8000

then open http://localhost:8000

## Set your WhatsApp number
Open `admin.html` -> **Settings** -> enter the number with country code and no `+`
(example: `923001234567`) -> Save.

## How the admin works (important)
There is no server or database, so the admin page saves your changes **in your own
browser**. Customers do not see them until you publish:

1. Open `admin.html`, make your changes.
2. Go to **Publish & Backup** -> **Download store.js**.
3. Replace `data/store.js` in this project with the downloaded file.
4. Commit and push to GitHub. Vercel redeploys within a minute.

Anyone can open `/admin`, but what they change affects only their own browser.
That is safe, and it also means the admin has no password. If you later want
live editing from any device and real login, add a backend (Vercel + a database
such as Supabase).

## Photos
In the product form you can paste an image link or upload a photo (it is shrunk and
stored inside `store.js`). For many products it is better to put photos in an
`images/` folder and use links like `images/earbuds.jpg`.

## Deploy to Vercel
1. Push this folder to GitHub.
2. On vercel.com choose **Add New -> Project**, pick the repository.
3. Framework preset: **Other**. Leave build command and output directory empty. Deploy.

## Project structure
    index.html        shop page
    admin.html        admin page
    css/style.css     styles (light and dark mode)
    js/common.js      shared helpers (data, cart, escaping)
    js/shop.js        shop logic
    js/admin.js       admin logic
    data/store.js     products, categories, settings
    vercel.json       clean URLs (/admin)

The sample products and prices are placeholders. Replace them with your real stock.
