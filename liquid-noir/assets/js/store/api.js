// Calls to your backend. The request and response shapes are described in docs/PAYMENTS.md.
import { STORE } from './config.js';

async function post(path, body) {
  const res = await fetch(STORE.api.base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty or non-JSON reply */ }
  if (!res.ok) throw new Error((data && data.error) || 'The server could not process the order. Please try again.');
  return data;
}

export const api = {
  // → { orderId, razorpayOrderId, amount, currency }
  createOrder: ({ items, customer, method }) => post(STORE.api.createOrder, { items, customer, method }),
  // → { orderId, status: 'paid' }
  verifyPayment: payload => post(STORE.api.verifyPayment, payload),
  // → { orderId, status: 'placed' }
  placeCodOrder: ({ items, customer }) => post(STORE.api.placeCodOrder, { items, customer }),
};
