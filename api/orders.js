// GET   /api/orders           -> admin only: all orders, newest first
// PATCH /api/orders {id,status} -> admin only: change the status.
//   Cancelling an order puts its items back in stock.
import { send, allow, isSameOriginJson, clientIp, readBody } from './_lib/http.js';
import { requireAdmin } from './_lib/auth.js';
import { limited } from './_lib/limit.js';
import { STATUSES } from './_lib/orders.js';
import { readOrders, updateOrders, updateStore, audit, hasDataKey, HttpError } from './_lib/storage.js';

export default async function handler(req, res) {
  if (!allow(req, res, ['GET', 'PATCH'])) return;
  if (!requireAdmin(req, res)) return;
  if (!hasDataKey()) return send(res, 503, { error: 'DATA_KEY is not set in Vercel yet' });
  try {
    if (req.method === 'GET') {
      const doc = await readOrders();
      return send(res, 200, { orders: [...doc.orders].reverse() });
    }

    if (!isSameOriginJson(req)) return send(res, 403, { error: 'Forbidden' });
    const wait = limited('orders:' + clientIp(req), 60, 60000);
    if (wait) return send(res, 429, { error: 'Too many requests' });
    const body = readBody(req) || {};
    const id = String(body.id || '');
    const status = String(body.status || '');
    if (!STATUSES.includes(status) || !/^TN-\d{1,9}$/.test(id)) return send(res, 400, { error: 'Invalid request' });

    let giveBack = null;
    const doc = await updateOrders(cur => {
      giveBack = null;
      const o = cur.orders.find(x => x.id === id);
      if (!o) throw new HttpError(404, 'Order not found');
      if (o.status === status) return undefined;
      if (o.status === 'cancelled') throw new HttpError(409, 'A cancelled order cannot be reopened. Ask the customer to order again.');
      if (status === 'cancelled') giveBack = o.lines;
      o.status = status;
      return cur;
    });
    if (giveBack) {                                         // cancelled: restock
      await updateStore(current => {
        if (!current) return undefined;
        for (const l of giveBack) {
          const p = current.products.find(x => x.id === l.id);
          if (p) p.stock += l.qty;
        }
        return current;
      });
    }
    await audit('order ' + status, id);
    return send(res, 200, { orders: [...doc.orders].reverse() });
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: e.message });
    console.error('orders route failed:', e && e.name);
    return send(res, 500, { error: 'Server error' });
  }
}
