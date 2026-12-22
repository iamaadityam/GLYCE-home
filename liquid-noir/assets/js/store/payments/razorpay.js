// Razorpay Standard Checkout. Ready to use once config.js has a key id and the backend in docs/PAYMENTS.md exists.
//
// 1. The server creates a Razorpay order for the cart (it sets the amount, not the browser).
// 2. Razorpay Checkout opens and the shopper pays by UPI or card.
// 3. The server verifies Razorpay's signature before the order counts as paid.
import { STORE } from '../config.js';
import { api } from '../api.js';

let loading = null;
function loadCheckout(src) {
  if (window.Razorpay) return Promise.resolve();
  if (!loading) loading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { loading = null; reject(new Error('Could not load the payment window. Check your connection and try again.')); };
    document.head.append(s);
  });
  return loading;
}

export async function pay({ items, customer, method }) {
  const cfg = STORE.payments.razorpay;
  if (!cfg.keyId) throw new Error('Online payments are not set up yet. Choose cash on delivery.');

  const [order] = await Promise.all([api.createOrder({ items, customer, method }), loadCheckout(cfg.checkoutScript)]);

  const result = await new Promise((resolve, reject) => {
    const rzp = new window.Razorpay({
      key: cfg.keyId,
      order_id: order.razorpayOrderId,
      amount: order.amount,
      currency: order.currency,
      name: STORE.name,
      description: 'Order ' + order.orderId,
      prefill: { name: customer.name, contact: '+91' + customer.phone, email: customer.email || undefined, method },
      notes: { order_id: order.orderId },
      theme: { color: cfg.themeColor },
      handler: resolve,
      modal: { ondismiss: () => resolve(null) },
    });
    rzp.on('payment.failed', r => reject(new Error((r && r.error && r.error.description) || 'The payment failed. You have not been charged.')));
    rzp.open();
  });

  if (!result) return { status: 'cancelled' };

  const verified = await api.verifyPayment({
    orderId: order.orderId,
    razorpay_order_id: result.razorpay_order_id,
    razorpay_payment_id: result.razorpay_payment_id,
    razorpay_signature: result.razorpay_signature,
  });
  return { status: 'paid', orderId: verified.orderId || order.orderId, paymentId: result.razorpay_payment_id };
}
