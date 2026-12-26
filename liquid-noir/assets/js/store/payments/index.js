// One entry point for every way to pay. The checkout UI only calls pay(); which provider runs is set in config.js.
//
// pay({ items, customer, method, total, code }) resolves to one of (code: the shopper's coupon, if they have one):
//   { status: 'paid', orderId, paymentId, paidBy }  paid online, and checked by the server. With unconfirmed: true, paid,
//                                                   but the server couldn't be reached to check it
//   { status: 'placed', orderId }                   cash on delivery order recorded
//   { status: 'cancelled' }                         the shopper closed the payment window
// (test: true is added while the server has Razorpay's test keys, so nobody takes a test for a real order; expected is when it should
// arrive, { from, to }; off is what the server took off for the coupon, in paise)
// and throws an Error with a message fit to show the shopper if anything fails. With coupon: true, it is the coupon that is no good any more.
import { STORE } from '../config.js';
import * as preview from './preview.js';
import * as razorpay from './razorpay.js';
import * as cod from './cod.js';

const online = { preview, razorpay };

export const METHODS = {
  upi: { label: 'UPI', note: 'GPay, PhonePe, Paytm', paidBy: 'UPI', online: true },
  card: { label: 'Debit or credit card', note: 'Visa, Mastercard, RuPay', paidBy: 'card', online: true },
  cod: { label: 'Cash on delivery', note: 'Pay at your door', online: false },
};

// How a payment was made, as Razorpay names it: in its window the shopper can switch to another way than they first chose
export const PAID_BY = { upi: 'UPI', card: 'card', netbanking: 'net banking', wallet: 'wallet', emi: 'EMI', paylater: 'pay later' };

export const isPreview = () => STORE.payments.provider === 'preview';

export function pay(order) {
  if (!METHODS[order.method]) throw new Error('Choose a payment method.');
  if (isPreview()) return preview.pay(order);
  if (!METHODS[order.method].online) return cod.pay(order);
  const provider = online[STORE.payments.provider];
  if (!provider) throw new Error('Unknown payment provider "' + STORE.payments.provider + '" in config.js.');
  return provider.pay(order);
}
