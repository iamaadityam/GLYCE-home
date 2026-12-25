// The shop's server side: prices an order, creates it in Razorpay and checks payments. The functions in api/ call it.
//
// Razorpay is also where orders are kept. Everything needed to send one out (what was bought, name, phone, address) is
// saved in the notes of its Razorpay order before the shopper pays, so a paid order is complete there even if they close
// the page the moment they have paid. Cash on delivery orders are saved the same way, and are never charged.
// A pre-order is an order for the deposit. Its notes say how much is still to be paid.
//
// Two environment variables, set in the host's settings and never in a file that is committed:
//   RAZORPAY_KEY_ID       rzp_test_... or rzp_live_... (public: the browser gets it too)
//   RAZORPAY_KEY_SECRET   secret
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { dueNow, PRODUCTS } from '../../liquid-noir/assets/js/store/catalog.js';
import { STORE } from '../../liquid-noir/assets/js/store/config.js';
import { cleanCustomer, problemWith } from '../../liquid-noir/assets/js/store/customer.js';
import { formatMoney } from '../../liquid-noir/assets/js/store/money.js';

// An error whose message may be shown to the shopper
export class ShopError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const reply = (status, data) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

// Turns a function from request body to reply body into a POST handler
export const endpoint = work => async request => {
  try {
    // Only this site's own pages may place orders
    const origin = request.headers.get('origin'), host = request.headers.get('x-forwarded-host') || request.headers.get('host');
    if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) throw new ShopError(403, 'Please order from the GLYCE website.');
    const text = await request.text();
    let body = null;
    try { if (text.length < 1e4) body = JSON.parse(text); } catch { /* not JSON */ }
    if (!body || typeof body !== 'object') throw new ShopError(400, 'The order could not be read. Please reload the page and try again.');
    return reply(200, await work(body));
  } catch (e) {
    if (e instanceof ShopError) return reply(e.status, { error: e.message });
    console.error(e);
    return reply(500, { error: 'Something went wrong on our side. Please try again.' });
  }
};

// ---------- Razorpay's API ----------
const keys = () => {
  const id = (process.env.RAZORPAY_KEY_ID || '').trim(), secret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!id || !secret) throw new ShopError(503, 'Ordering is not open yet. Please try again later.');
  return { id, secret, test: id.startsWith('rzp_test_') };
};

async function razorpay(path, body) {
  const { id, secret } = keys();
  let res;
  try {
    res = await fetch('https://api.razorpay.com/v1' + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Basic ' + Buffer.from(id + ':' + secret).toString('base64'), 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(9000),
    });
  } catch (e) {
    console.error('Razorpay did not answer', path, e.message);
    throw new ShopError(502, 'The payment service is not answering. You have not been charged; please try again.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    // Seen in the host's logs. 401 means the key id and secret don't match.
    console.error('Razorpay refused', path, res.status, data && data.error && data.error.description);
    throw new ShopError(502, 'The payment service could not take this order. You have not been charged; please try again.');
  }
  return data;
}

// ---------- Orders ----------
// Prices come from the catalog in this deployment, never from the browser
function priceItems(items) {
  if (!Array.isArray(items) || !items.length || items.length > 10) throw new ShopError(400, 'Your order is empty.');
  const seen = new Set();
  const lines = items.map(item => {
    const { id, qty } = item || {}, p = Object.hasOwn(PRODUCTS, id) ? PRODUCTS[id] : null;
    if (!p || seen.has(id)) throw new ShopError(400, 'That product is not available. Please reload the page and try again.');
    if (!Number.isInteger(qty) || qty < 1 || qty > STORE.maxQty) throw new ShopError(400, `You can order 1 to ${STORE.maxQty} at a time.`);
    seen.add(id);
    return { p, qty, text: `${qty} × ${p.name}, ${p.variant}`, now: dueNow(p) * qty, later: (p.price - dueNow(p)) * qty };
  });
  // A delivery charge goes with the last payment: on a pre-order, that is the balance
  const sum = key => lines.reduce((n, l) => n + l[key], 0), now = sum('now'), later = sum('later'), fee = STORE.deliveryFee || 0;
  return { lines, text: lines.map(l => l.text).join('; '), amount: later ? now : now + fee, later: later && later + fee };
}

// ---------- Pre-orders ----------
// Razorpay's list of payments says how many pads have been pre-booked. No other amount
// charged here is a multiple of the deposit, and the server sets every amount, so the amount gives the number of pads. What has been
// refunded no longer counts, which frees its place, also when it was one pad of several.
async function countBooked({ deposit, opens }) {
  const seen = new Set(); let pads = 0;
  for (let skip = 0; skip < 3000; skip += 100) {
    const { items } = await razorpay(`/payments?from=${Date.parse(opens) / 1000}&count=100&skip=${skip}`);
    for (const x of items) {
      if (seen.has(x.id)) continue;            // a new payment while this is reading moves the rest down the list
      seen.add(x.id);
      if (x.order_id && (x.status === 'captured' || x.status === 'authorized') && x.amount % deposit === 0) pads += Math.ceil((x.amount - (x.amount_refunded || 0)) / deposit);
    }
    if (items.length < 100) break;
  }
  return pads;
}
const isClosed = pre => Date.now() >= Date.parse(pre.closes);
const countLeft = async pre => (isClosed(pre) ? 0 : Math.max(0, pre.limit - await countBooked(pre)));

async function checkRoom(lines) {
  for (const { p: { prebook: pre }, qty } of lines) {
    if (!pre) continue;
    if (isClosed(pre)) throw new ShopError(409, 'Pre-booking has closed. You have not been charged.');
    const left = await countLeft(pre);
    if (!left) throw new ShopError(409, `All ${pre.limit} pre-orders have been taken. You have not been charged.`);
    if (left < qty) throw new ShopError(409, `Only ${left} pre-order${left > 1 ? 's are' : ' is'} left. Please go back and choose fewer.`);
  }
}

// For the page, so it can say when there are none left. The answer is kept for 20 seconds, or 5 if Razorpay gave none, and
// shared by everyone who asks meanwhile: an order is checked again when it is made.
let known = { until: 0 };
export async function prebookLeft() {
  const pre = Object.values(PRODUCTS).map(p => p.prebook).find(Boolean);
  if (!pre) return Response.json({ left: null });
  try {
    if (Date.now() > known.until) {
      const asked = known = { until: Date.now() + 2e4, left: countLeft(pre) };
      asked.left.catch(() => { asked.until = Date.now() + 5e3; });
    }
    return Response.json({ left: await known.left }, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=20' } });
  } catch (e) {
    return reply(e instanceof ShopError ? e.status : 500, { error: 'Not known just now.' });
  }
}

// GLY-261225-K7QF: the date in India, then four letters and digits that can't be mistaken for one another
function newOrderId(kind) {
  const day = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(2, 10).replace(/-/g, ''), set = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
  return 'GLY-' + kind + day + '-' + Array.from({ length: 4 }, () => set[randomInt(set.length)]).join('');
}

// Saves an order in Razorpay. total is what the shopper was shown: if the price has changed since, they must see the new one first.
export async function createOrder({ items, customer, total }, { cod = false } = {}) {
  const { id: keyId, test } = keys(), { lines, text, amount, later } = priceItems(items), c = cleanCustomer(customer), problem = problemWith(c);
  if (cod && !STORE.payments.methods.includes('cod')) throw new ShopError(409, 'Cash on delivery is not available. Please reload the page and pay online.');
  if (problem) throw new ShopError(400, problem);
  if (total !== amount) throw new ShopError(409, 'The price has changed. Please reload the page and try again.');
  await checkRoom(lines);
  const orderId = newOrderId(cod ? 'COD-' : later ? 'PRE-' : '');
  const saved = await razorpay('/orders', {
    amount, currency: STORE.currency, receipt: orderId,
    // Razorpay allows 15 notes of up to 256 characters
    notes: { order: orderId, payment: cod ? 'CASH ON DELIVERY' : later ? 'Pre-order: ' + formatMoney(amount) + ' deposit' : 'Online', ...(later ? { balance: formatMoney(later) + ' to collect before dispatch' } : {}), items: text, name: c.name, phone: '+91' + c.phone, email: c.email || '-', address: c.address, city: c.city, state: c.state, pin: c.pin },
    // Take the money as soon as the bank approves it. An approval that comes more than half an hour late is sent back.
    ...(cod ? {} : { payment: { capture: 'automatic', capture_options: { automatic_expiry_period: 30, manual_expiry_period: 60, refund_speed: 'normal' } } }),
  });
  return { orderId, razorpayOrderId: saved.id, amount, currency: STORE.currency, keyId, test };
}

// Checks that a payment the browser reports is real. Only Razorpay and this server know the secret the signature is made with.
export async function verifyPayment({ razorpay_order_id: order, razorpay_payment_id: payment, razorpay_signature: signature }) {
  const { secret, test } = keys(), wrong = () => new ShopError(400, 'This payment could not be confirmed. If money has left your account, please contact us before paying again.');
  if (!/^order_\w{1,40}$/.test(order) || !/^pay_\w{1,40}$/.test(payment) || !/^[0-9a-f]{64}$/.test(signature)) throw wrong();
  if (!timingSafeEqual(createHmac('sha256', secret).update(order + '|' + payment).digest(), Buffer.from(signature, 'hex'))) throw wrong();
  // The payment is genuine. The rest is detail, so if Razorpay is slow to give it, the shopper still hears that they have paid.
  const [o, p] = await Promise.all(['/orders/' + order, '/payments/' + payment].map(path => razorpay(path).catch(() => null)));
  if (p && p.status === 'authorized') await razorpay(`/payments/${payment}/capture`, { amount: p.amount, currency: p.currency }).catch(() => { /* taken already, or Razorpay will do it */ });
  return { orderId: o && o.receipt, status: 'paid', paidBy: p && p.method, test };
}
