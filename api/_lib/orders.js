// api/_lib/orders.js - order checking and pricing. Pure functions, no I/O.
// The customer's browser only says WHAT it wants (product ids and amounts).
// Prices, stock and totals are always worked out here from the saved store.
import { ValidationError, text } from './validate.js';
import { HttpError } from './storage.js';

export const STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'];

export function cleanOrderInput(body) {
  if (!body || typeof body !== 'object') throw new ValidationError('Invalid order');
  const name = text(body.name, 60);
  const phone = String(body.phone || '').replace(/[^\d+]/g, '').slice(0, 16);
  const address = text(body.address, 200);
  const city = text(body.city, 40);
  const note = text(body.note, 200);
  if (name.length < 2) throw new ValidationError('Please enter your name');
  if (phone.replace(/\D/g, '').length < 7) throw new ValidationError('Please enter a valid phone number');
  if (address.length < 5) throw new ValidationError('Please enter your delivery address');

  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 20)
    throw new ValidationError('Your cart is empty');
  const seen = new Set();
  const items = body.items.map(i => {
    const id = String(i && i.id || '');
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id) || seen.has(id)) throw new ValidationError('Invalid cart');
    seen.add(id);
    const qty = Number(i.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 10) throw new ValidationError('Quantity must be between 1 and 10');
    return { id, qty };
  });
  return { customer: { name, phone, address, city, note }, items };
}

// Price the cart from the saved store and check stock.
// Throws HttpError(409) with a friendly message when something is unavailable.
export function priceOrder(store, items) {
  const lines = items.map(i => {
    const p = store.products.find(x => x.id === i.id);
    if (!p) throw new HttpError(409, 'One of the items is no longer sold. Please refresh the page.');
    if (p.stock < i.qty)
      throw new HttpError(409, p.stock > 0 ? `Only ${p.stock} of "${p.name}" left.` : `"${p.name}" is sold out.`);
    return { id: p.id, name: p.name, price: p.price, qty: i.qty };
  });
  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const { deliveryFee = 0, freeDeliveryOver = 0 } = store.settings;
  const delivery = freeDeliveryOver > 0 && subtotal >= freeDeliveryOver ? 0 : deliveryFee;
  return { lines, subtotal, delivery, total: subtotal + delivery };
}

export function whatsappText(store, order) {
  const cur = store.settings.currency;
  const money = n => `${cur} ${Number(n).toLocaleString('en-US')}`;
  const c = order.customer;
  return [
    `New order ${order.id} - ${store.settings.storeName}`,
    '',
    `Name: ${c.name}`,
    `Phone: ${c.phone}`,
    `Address: ${c.address}${c.city ? ', ' + c.city : ''}`,
    ...(c.note ? [`Note: ${c.note}`] : []),
    '',
    ...order.lines.map(l => `${l.qty} x ${l.name} = ${money(l.price * l.qty)}`),
    '',
    `Subtotal: ${money(order.subtotal)}`,
    `Delivery: ${order.delivery ? money(order.delivery) : 'Free'}`,
    `Total: ${money(order.total)}`,
    'Payment: cash on delivery'
  ].join('\n');
}
