// Cash on delivery: nothing to charge now, the server just records the order.
import { api } from '../api.js';

export async function pay({ items, customer, total }) {
  const res = await api.placeCodOrder({ items, customer, total });
  return { status: 'placed', orderId: res.orderId, test: res.test };
}
