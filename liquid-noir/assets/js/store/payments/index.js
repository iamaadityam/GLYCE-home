// One entry point for every way to pay. The checkout UI only calls pay(); which provider runs is set in config.js.
//
// pay({ items, customer, method }) resolves to one of:
//   { status: 'paid',      orderId, paymentId }   online payment captured and verified by the server
//   { status: 'placed',    orderId }              cash on delivery order recorded
//   { status: 'cancelled' }                       the shopper closed the payment window
// and throws an Error with a message fit to show the shopper if anything fails.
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

export const isPreview = () => STORE.payments.provider === 'preview';

export function pay(order) {
  if (!METHODS[order.method]) throw new Error('Choose a payment method.');
  if (isPreview()) return preview.pay(order);
  if (!METHODS[order.method].online) return cod.pay(order);
  const provider = online[STORE.payments.provider];
  if (!provider) throw new Error('Unknown payment provider "' + STORE.payments.provider + '" in config.js.');
  return provider.pay(order);
}
