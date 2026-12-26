// Razorpay Standard Checkout: UPI and cards.
//
// 1. The server prices the order and saves it in Razorpay (it sets the amount, not the browser).
// 2. Razorpay's window opens and the shopper pays.
// 3. The server checks Razorpay's signature before the shopper is told the order is paid.
import { STORE } from '../config.js';
import { api, Unreachable } from '../api.js';

let loading = null;
function loadCheckout(src) {
  if (window.Razorpay) return Promise.resolve();
  if (!loading) loading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { loading = null; s.remove(); reject(new Error('Could not load the payment window. Check your connection and try again.')); };
    document.head.append(s);
  });
  return loading;
}

// Resolves with Razorpay's receipt for the payment, or null if the shopper closed the window without trying to pay
const openWindow = (order, customer, method) => new Promise((resolve, reject) => {
  // After a failed attempt the window stays open for another go, so a failure only counts once the window is closed
  let failed = null;
  const cfg = STORE.payments.razorpay, rzp = new window.Razorpay({
    key: order.keyId,
    order_id: order.razorpayOrderId,
    amount: order.amount,
    currency: order.currency,
    name: STORE.name,
    description: 'Order ' + order.orderId,
    prefill: { name: customer.name, contact: '+91' + customer.phone, email: customer.email || undefined, method },
    notes: { order: order.orderId },
    theme: { color: cfg.themeColor },
    handler: resolve,
    modal: { ondismiss: () => (failed ? reject(new Error(failed)) : resolve(null)) },
  });
  rzp.on('payment.failed', r => { failed = ((r && r.error && r.error.description) || 'The payment failed.').replace(/\s*\.?\s*$/, '. ') + 'Your order has not been placed.'; });
  rzp.open();
  // Razorpay keeps one window in the page and reuses it. If it was there when the checkout opened, the checkout made it
  // inert along with everything else behind it, and nothing in it could be pressed.
  document.querySelectorAll('.razorpay-container').forEach(el => { el.inert = false; });
});

export async function pay({ items, customer, method, total, code }) {
  const [order] = await Promise.all([api.createOrder({ items, customer, method, total, code }), loadCheckout(STORE.payments.razorpay.checkoutScript)]);
  const receipt = await openWindow(order, customer, method);
  if (!receipt) return { status: 'cancelled' };

  const paid = { status: 'paid', orderId: order.orderId, paymentId: receipt.razorpay_payment_id, test: order.test, expected: order.expected, off: order.off };
  for (let i = 0; ; i++) {
    try {
      const ok = await api.verifyPayment({
        orderId: order.orderId,
        razorpay_order_id: order.razorpayOrderId,
        razorpay_payment_id: receipt.razorpay_payment_id,
        razorpay_signature: receipt.razorpay_signature,
      });
      return { ...paid, paidBy: ok.paidBy };
    } catch (e) {
      if (!(e instanceof Unreachable)) throw e;
      // The money has gone and the order is safe in Razorpay, but the answer isn't getting through. Asking them to pay again
      // would be the worst thing to do.
      if (i === 2) return { ...paid, unconfirmed: true };
      await new Promise(r => setTimeout(r, 1500 * (i + 1)));
    }
  }
}
