// Cash on delivery: nothing to charge now, the server just records the order.
import { api } from '../api.js';

export async function pay({ items, customer, method, total, code }) {
  const { orderId, test, expected, off } = await api.createOrder({ items, customer, method, total, code });
  return { status: 'placed', orderId, test, expected, off };
}
