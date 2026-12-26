// Calls to the shop's server (the api/ folder at the top of the repository). docs/PAYMENTS.md describes each one.
import { STORE } from './config.js';

// No answer, or not from the shop: the connection dropped, or the host is having trouble. The order may have gone through.
export class Unreachable extends Error {}

// Whether it is still pre-booking: { left }, how many pre-orders are left, or { left: null } once it is on normal sale. Null if the shop
// can't say just now. Answers are kept for 20 seconds on their way here; fresh asks past that.
async function sale(fresh) {
  try {
    const res = await fetch(STORE.api.base + STORE.api.prebook + (fresh ? '?at=' + Date.now() : '')), data = res.ok && await res.json();
    return data && (data.left === null || Number.isInteger(data.left)) ? { left: data.left } : null;
  } catch { return null; }
}

// Who is signed in: { login, user, details }, or null if the shop can't say just now. login is whether people sign in here at
// all, user their { name, email }, and details what they gave with their last order.
async function me() {
  try {
    const res = await fetch(STORE.api.base + STORE.api.me, { cache: 'no-store' }), data = res.ok && await res.json();
    return data && typeof data.login === 'boolean' ? { login: data.login, user: data.user || null, details: data.details || null } : null;
  } catch { return null; }
}

async function post(path, body) {
  let res, data = null;
  try {
    res = await fetch(STORE.api.base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    data = await res.json();
  } catch { /* offline, or an empty or non-JSON reply */ }
  if (res && res.ok && data) return data;
  // signIn: the shop only takes orders from people who have signed in, and nobody is (any more)
  if (data && data.signIn && res.status === 401) throw Object.assign(new Error(data.error), { signIn: true });
  // coupon: it is the coupon code that is no good. status: 409 when things have changed since the page was opened (the price, say).
  if (data && data.error && res.status < 500) throw Object.assign(new Error(data.error), { coupon: !!data.coupon, status: res.status });
  throw new Unreachable((data && data.error) || 'Could not reach the shop. Check your connection and try again.');
}

export const api = {
  // What a coupon code takes off these items: → { code, off }, the code as the shop writes it
  quote: ({ items, code }) => post(STORE.api.quote, { items, code }),
  // total is what the shopper was shown, in paise: the server turns the order down if that is no longer the price. code is their coupon.
  // → { orderId, razorpayOrderId, amount, currency, keyId, test, expected, off }
  createOrder: ({ items, customer, method, total, code }) => post(STORE.api.createOrder, { items, customer, method, total, code }),
  // → { orderId, status: 'paid', paidBy, test }
  verifyPayment: payload => post(STORE.api.verifyPayment, payload),
  // What the person signed in thought of ordering: stars 1 to 5, and a comment, which may be empty. Doing it again replaces the first.
  // → { rating: { stars, comment } }
  rate: ({ id, stars, comment }) => post(STORE.api.myOrders, { id, stars, comment }),
  signOut: () => post(STORE.api.signOut, {}),
  sale,
  me,
};
