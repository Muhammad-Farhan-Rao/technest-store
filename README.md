# TechNest Store

A responsive electronics storefront built with HTML, CSS, and JavaScript, with a server-side admin API for managing the live catalog.

**Live demo:** [technest-store-phi.vercel.app](https://technest-store-phi.vercel.app)

## Store experience

- Browse product cards and product details.
- Search products, filter by category, and sort the catalog.
- Add available products to a cart.
- Send the order details through WhatsApp.
- Use the cart stored in the visitor's browser.

## Admin and data architecture

The current implementation is more than a static browser-only demo:

- The admin page supports product, category, and store-setting management.
- Admin sign-in is handled by `/api/login`; sessions use an HttpOnly cookie.
- Password verification uses Node.js crypto (scrypt), and requests to change the store are checked by the server.
- `/api/store` validates and sanitizes the submitted catalog before saving it.
- Live catalog data is stored in Vercel Blob through the server-side `@vercel/blob` package.
- The browser cart remains local to each visitor; the project does not provide a separate order-management database or payment gateway. Orders are sent to the configured WhatsApp number.

## Technology

- HTML5, CSS3, vanilla JavaScript
- Node.js serverless API routes (Vercel)
- Vercel Blob
- Vercel deployment

## Deployment configuration

The API requires these environment variables in the Vercel project:

| Variable | Purpose |
|---|---|
| `BLOB_READ_WRITE_TOKEN` | Server-side access to the Vercel Blob store |
| `ADMIN_PASSWORD_HASH` | Scrypt password hash used for admin login |
| `SESSION_SECRET` | Secret used to sign admin sessions (at least 32 characters) |

### Set up the admin credentials

Use Node.js 20 or newer.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Generate credentials locally:

   ```bash
   npm run hash-password
   ```

3. Follow the prompts to enter and confirm a password of at least 12 characters. The script prints `ADMIN_PASSWORD_HASH` and `SESSION_SECRET`.
4. Add those two values to the Vercel project's Environment Variables.
5. Create/link a Vercel Blob store and add its `BLOB_READ_WRITE_TOKEN` to the same project.
6. Redeploy after setting the environment variables.

**Security:** Do not commit passwords, generated hashes, session secrets, or Blob tokens. Keep them in the deployment environment. The password-generation command is designed to run locally.

## Local development

The project uses Vercel serverless functions, so opening `index.html` directly or serving the folder with Python's static server will not exercise the live admin API.

1. Install Node.js 20 or newer.
2. Install packages with `npm install`.
3. Link the project to Vercel and configure the required environment variables.
4. Run the Vercel development server:

   ```bash
   npx vercel dev
   ```

The shop interface can also be inspected as static files, but catalog persistence and admin actions require the API and Blob configuration.

## Project structure

```text
api/
  _lib/
    auth.js
    http.js
    limit.js
    storage.js
    validate.js
  login.js
  logout.js
  session.js
  store.js
public/
  index.html
  admin.html
  css/
  data/
  js/
scripts/
  hash-password.mjs
package.json
vercel.json
```

## Future improvements

- Add automated tests for admin authentication, store validation, and persistence.
- Add a documented backup/restore procedure for the live catalog.
- Add a dedicated order workflow only if order tracking is required beyond WhatsApp handoff.
- Add monitoring and deployment checks for the serverless API.

## Author

**Muhammad Farhan**
