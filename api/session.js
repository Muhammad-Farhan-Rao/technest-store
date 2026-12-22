// GET /api/session -> is the admin login set up, and is this browser signed in?
import { send, allow } from './_lib/http.js';
import { isConfigured, isLoggedIn } from './_lib/auth.js';

export default function handler(req, res) {
  if (!allow(req, res, ['GET'])) return;
  return send(res, 200, { configured: isConfigured(), authenticated: isLoggedIn(req) });
}
