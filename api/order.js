// POST /api/order  { name, phone, address, city?, note?, items:[{id,qty}], website }
// Public. Prices come from the server. Stock is reserved first, then the order
// is saved (encrypted). If saving the order fails, the stock is given back.
import { send, allow, isSameOriginJson, clientIp, readBody } from './_lib/http.js';
import { limited } from './_lib/limit.js';
import { ValidationError } from './_lib/validate.js';
import { cleanOrderInput, priceOrder, whatsappText } from './_lib/orders.js';
import { updateStore, updateOrders, hasDataKey, HttpError } from './_lib/storage.js';

export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  if (!isSameOriginJson(req)) return send(res, 403, { error: 'Forbidden' });
  if (!hasDataKey()) return send(res, 503, { error: 'Ordering is not available yet. Please try again later.' });

  const wait = limited('order:' + clientIp(req), 10, 10 * 60 * 1000);
  if (wait) {
    res.setHeader('Retry-After', String(wait));
    return send(res, 429, { error: 'Too many orders from this connection. Please try again later.' });
  }

  try {
    const body = readBody(req);
    if (body && body.website) return send(res, 200, { ok: true, orderId: 'TN-0000' });   // hidden field: a bot filled it
    const input = cleanOrderInput(body);

    // 1) take the stock (retries safely if another order happens at the same time)
    let priced = null;
    const store = await updateStore(current => {
      if (!current) throw new HttpError(503, 'The shop is not ready for orders yet.');
      priced = priceOrder(current, input.items);
      for (const l of priced.lines) current.products.find(p => p.id === l.id).stock -= l.qty;
      return current;
    });

    // 2) save the order
    let order = null;
    try {
      await updateOrders(doc => {
        const id = 'TN-' + (doc.seq + 1);
        order = { id, createdAt: new Date().toISOString(), status: 'new', customer: input.customer, ...priced };
        const orders = [...doc.orders, order];
        // keep the file small: drop the oldest finished orders after 3000
        const keep = orders.length > 3000
          ? orders.filter((o, i) => i >= orders.length - 3000 || !['delivered', 'cancelled'].includes(o.status))
          : orders;
        return { seq: doc.seq + 1, orders: keep };
      });
    } catch (e) {
      await updateStore(current => {                    // give the stock back
        if (!current) return undefined;
        for (const l of priced.lines) {
          const p = current.products.find(x => x.id === l.id);
          if (p) p.stock += l.qty;
        }
        return current;
      }).catch(() => {});
      throw e;
    }

    return send(res, 200, {
      ok: true,
      orderId: order.id,
      subtotal: order.subtotal, delivery: order.delivery, total: order.total,
      whatsapp: store.settings.whatsapp,
      message: whatsappText(store, order)
    });
  } catch (e) {
    if (e instanceof ValidationError) return send(res, 400, { error: e.message });
    if (e instanceof HttpError) return send(res, e.status, { error: e.message });
    console.error('order failed:', e && e.name);
    return send(res, 500, { error: 'Could not place the order. Please try again.' });
  }
}
