// Preview mode: no server, no money. Behaves like a successful payment so the checkout can be tried end to end.
export async function pay({ method }) {
  await new Promise(r => setTimeout(r, 600));
  const orderId = 'PREVIEW-' + Date.now().toString(36).toUpperCase();
  return method === 'cod' ? { status: 'placed', orderId } : { status: 'paid', orderId, paymentId: null };
}
