// Preview mode: no server, no money. Behaves like a successful payment so the checkout can be tried end to end.
import { product } from '../catalog.js';
import { expectedFor } from '../delivery.js';

export async function pay({ items, method }) {
  await new Promise(r => setTimeout(r, 600));
  const orderId = 'PREVIEW-' + Date.now().toString(36).toUpperCase(), expected = expectedFor(product(items[0].id));
  return method === 'cod' ? { status: 'placed', orderId, expected } : { status: 'paid', orderId, paymentId: null, expected };
}
