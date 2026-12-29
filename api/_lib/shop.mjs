// The shop's server side: prices an order, creates it in Razorpay and checks payments. The functions in api/ call it.
//
// Everything needed to send an order out (what was bought, name, phone, address) is saved in the notes of its Razorpay order
// before the shopper pays, so a paid order is complete there even if they close the page the moment they have paid. Cash on
// delivery orders are saved the same way, and are never charged. A pre-order is an order for the deposit. Its notes say how much
// is still to be paid.
//
// Each order is also stored in the database (db.mjs), where the owner looks after it and the customer can see it. If the
// database isn't set up, or is down, orders are taken without it: Razorpay has it all, and the sync below catches up.
//
// Two environment variables, set in the host's settings and never in a file that is committed (db.mjs and auth.mjs have their own):
//   RAZORPAY_KEY_ID       rzp_test_... or rzp_live_... (public: the browser gets it too)
//   RAZORPAY_KEY_SECRET   secret
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { dueNow, prebookOf, PRODUCTS } from '../../liquid-noir/assets/js/store/catalog.js';
import { STORE } from '../../liquid-noir/assets/js/store/config.js';
import { cleanCustomer, problemWith } from '../../liquid-noir/assets/js/store/customer.js';
import { expectedFor } from '../../liquid-noir/assets/js/store/delivery.js';
import { formatMoney } from '../../liquid-noir/assets/js/store/money.js';
import { loginOn, visitor } from './auth.mjs';
import { addMethod, addOrders, claimMail, claimOrders, databaseOn, findCoupon, findOrders, heldWith, keepPhone, lastDetails, linkPaid, linksOpen, madeToday, mailsDue, mailSent, markPaid, markRefunded, MAY_BE_REFUNDED, ordersOf, saveRating, stayAwake, toOrder } from './db.mjs';
import { confirmationMail, deliveredMail, mailOn, sendMail } from './mail.mjs';

// An error whose message may be shown to the shopper. more goes into the reply next to it.
export class ShopError extends Error {
  constructor(status, message, more) { super(message); this.status = status; this.more = more; }
}

const reply = (status, data) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

// Turns a function from request to reply body into a GET handler
export const answer = work => async request => {
  try {
    return reply(200, await work(request));
  } catch (e) {
    if (e instanceof ShopError) return reply(e.status, { error: e.message, ...e.more });
    console.error(e);
    return reply(500, { error: 'Something went wrong on our side. Please try again.' });
  }
};

// Only this site's own pages may place orders, or sign someone out
function checkOrigin(request) {
  const origin = request.headers.get('origin'), host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) throw new ShopError(403, 'Please order from the GLYCE website.');
}

// Turns a function from request body (and request) to reply body into a POST handler
export const endpoint = work => answer(async request => {
  checkOrigin(request);
  const text = await request.text();
  let body = null;
  try { if (text.length < 1e4) body = JSON.parse(text); } catch { /* not JSON */ }
  if (!body || typeof body !== 'object') throw new ShopError(400, 'The order could not be read. Please reload the page and try again.');
  return work(body, request);
});

// ---------- Razorpay's API ----------
const key = name => (process.env['RAZORPAY_KEY_' + name] || '').trim();
export const hasKeys = () => !!key('ID') && !!key('SECRET');
// Orders made with a test key are marked in the database, and each server only deals with its own kind
export const isTest = () => key('ID').startsWith('rzp_test_');
const keys = () => {
  const id = key('ID'), secret = key('SECRET');
  if (!hasKeys()) throw new ShopError(503, 'Ordering is not open yet. Please try again later.');
  return { id, secret, test: isTest() };
};

export async function razorpay(path, body) {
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
// Prices come from the catalog in this deployment, never from the browser. off is what a coupon takes off, in paise.
function priceItems(items, off = 0) {
  if (!Array.isArray(items) || !items.length || items.length > 10) throw new ShopError(400, 'Your order is empty.');
  const seen = new Set();
  const lines = items.map(item => {
    const { id, qty } = item || {}, p = typeof id === 'string' && Object.hasOwn(PRODUCTS, id) ? PRODUCTS[id] : null;
    if (!p || seen.has(id)) throw new ShopError(400, 'That product is not available. Please reload the page and try again.');
    if (!Number.isInteger(qty) || qty < 1 || qty > STORE.maxQty) throw new ShopError(400, `You can order 1 to ${STORE.maxQty} at a time.`);
    seen.add(id);
    return { p, qty, text: `${qty} × ${p.name}, ${p.variant}`, now: dueNow(p) * qty, later: (p.price - dueNow(p)) * qty };
  });
  // A delivery charge goes with the last payment, and a coupon comes off it: on a pre-order, that is the balance. At least ₹1 is left to
  // pay, as Razorpay takes no less.
  const sum = key => lines.reduce((n, l) => n + l[key], 0), now = sum('now'), later = sum('later'), last = (later || now) + (STORE.deliveryFee || 0), less = Math.min(off, last - 100);
  return { lines, text: lines.map(l => l.text).join('; '), amount: later ? now : last - less, later: later && last - less, off: less };
}

// ---------- Coupons ----------
// Codes live in the database, where the owner adds them and switches them off. This one works without it too, and while it is down.
const ALWAYS = { ADI200: 20000 };
async function couponOf(code) {
  const clean = String(code).replace(/\s+/g, '').toUpperCase(), no = (message, status = 400) => new ShopError(status, message, { coupon: true });
  if (!/^[A-Z0-9-]{2,20}$/.test(clean)) throw no('That code isn’t valid.');
  let c = null;
  try {
    if (databaseOn()) c = await findCoupon(clean, isTest());
    else if (Object.hasOwn(ALWAYS, clean)) c = { off: ALWAYS[clean], active: true, left: Infinity };
  } catch (e) {
    console.error('A coupon could not be looked up.', e.message);
    if (!Object.hasOwn(ALWAYS, clean)) throw no('We can’t check that code just now. Please try again in a moment.', 503);
    c = { off: ALWAYS[clean], active: true, left: Infinity };
  }
  if (!c || !c.active) throw no('That code isn’t valid.');
  if (c.endsAt && Date.now() >= c.endsAt) throw no('That code has ended.');
  if (c.left <= 0) throw no('That code has been used up.');
  return { code: clean, off: c.off, limited: c.left !== Infinity };
}
// What a code takes off this order, for the page to show
export async function quote({ items, code }) {
  priceItems(items);
  const c = await couponOf(code);
  return { code: c.code, off: priceItems(items, c.off).off };
}

// ---------- Pre-orders ----------
// Razorpay's list of payments says how many pads have been pre-booked. The server sets every amount, and a pre-order's is a multiple of the
// deposit, so the amount gives the number of pads. A balance could be one by chance, so what was paid by a payment link is left out: its
// description isn't the one that the checkout gives. What has been refunded no longer counts, which frees its place, also when it was one
// pad of several.
async function countBooked({ deposit, opens }) {
  const seen = new Set(), taken = []; let pads = 0;
  for (let skip = 0; skip < 3000; skip += 100) {
    const { items } = await razorpay(`/payments?from=${Date.parse(opens) / 1000}&count=100&skip=${skip}`);
    for (const x of items) {
      if (seen.has(x.id)) continue;            // a new payment while this is reading moves the rest down the list
      seen.add(x.id);
      if (x.order_id && (x.status === 'captured' || x.status === 'authorized') && x.amount % deposit === 0 && !(x.description && !x.description.startsWith('Order '))) pads += Math.ceil((x.amount - (x.amount_refunded || 0)) / deposit);
      if (x.order_id && x.status === 'captured') taken.push(x);
    }
    if (items.length < 100) break;
  }
  afterwards(notePaid(taken));
  return pads;
}
export const countLeft = async pre => Math.max(0, pre.limit - await countBooked(pre));

async function checkRoom(lines) {
  for (const { p, qty } of lines) {
    if (p.soldOut) throw new ShopError(409, 'It’s sold out just now. You have not been charged.');
    const pre = prebookOf(p);
    if (!pre) continue;
    const left = await countLeft(pre);
    if (!left) throw new ShopError(409, `All ${pre.limit} pre-orders have been taken. You have not been charged.`);
    if (left < qty) throw new ShopError(409, `Only ${left} pre-order${left > 1 ? 's are' : ' is'} left. Please go back and choose fewer.`);
  }
}

// For the page, so it can say when there are none left: { left }, or { left: null } once the pad is on normal sale. The answer is kept for 20 seconds, or 5 if Razorpay gave none, and
// shared by everyone who asks meanwhile: an order is checked again when it is made.
let known = { until: 0 };
export async function prebookLeft() {
  tidyUp();
  const pre = Object.values(PRODUCTS).map(prebookOf).find(Boolean);
  if (!pre) return Response.json({ left: null }, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=20' } });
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

// Who is ordering: once signing in is set up, nobody can order without
export function shopper(request) {
  const user = visitor(request);
  if (!user && loginOn()) throw new ShopError(401, 'Please sign in with Google first.', { signIn: true });
  return user;
}

const MOST = 30;       // orders that one customer can start in a day, paid or not
// Saves an order in Razorpay, then in the database. total is what the shopper was shown: if the price has changed since, they must
// see the new one first. The same goes for a coupon that is no good any more.
export async function createOrder({ items, customer, total, method, code }, user = null) {
  const { id: keyId, test } = keys(), cod = method === 'cod', c = cleanCustomer(customer), problem = problemWith(c);
  priceItems(items);
  const coupon = code ? await couponOf(code).catch(e => { if (e.status === 400) e.status = 409; throw e; }) : null, { lines, text, amount, later, off } = priceItems(items, coupon ? coupon.off : 0);
  if (cod && !STORE.payments.methods.includes('cod')) throw new ShopError(409, 'Cash on delivery is not available. Please reload the page and pay online.');
  if (problem) throw new ShopError(400, problem);
  if (total !== amount) throw new ShopError(409, 'The price has changed. Please reload the page and try again.');
  // Nobody needs more than MOST in a day, and each one costs the shop calls to Razorpay and a row
  const [made] = await Promise.all([user && databaseOn() ? madeToday(user.id, test, MOST).catch(() => 0) : 0, checkRoom(lines)]);
  if (made >= MOST) throw new ShopError(429, 'That’s a lot of orders for one day. Please try again tomorrow.');
  const orderId = newOrderId(cod ? 'COD-' : later ? 'PRE-' : '');
  const notes = { order: orderId, payment: cod ? 'CASH ON DELIVERY' : later ? 'Pre-order: ' + formatMoney(amount) + ' deposit' : 'Online', ...(later ? { balance: formatMoney(later) + ' to collect before dispatch' } : {}), ...(coupon ? { coupon: `${coupon.code}: ${formatMoney(off)} off` } : {}), items: text, name: c.name, phone: '+91' + c.phone, email: c.email || '-', address: c.address, city: c.city, state: c.state, pin: c.pin, ...(user ? { account: user.id } : {}) };
  // Razorpay allows 15 notes of up to 255 characters
  for (const key in notes) notes[key] = notes[key].slice(0, 255);
  const saved = await razorpay('/orders', {
    amount, currency: STORE.currency, receipt: orderId, notes,
    // Take the money as soon as the bank approves it. An approval that comes more than half an hour late is sent back.
    ...(cod ? {} : { payment: { capture: 'automatic', capture_options: { automatic_expiry_period: 30, manual_expiry_period: 60, refund_speed: 'normal' } } }),
  });
  if (databaseOn()) {
    const stored = Promise.all([addOrders([{ id: saved.id, receipt: orderId, amount, notes, created_at: saved.created_at }], test), user && keepPhone(user.id, notes.phone).catch(() => { /* only a convenience */ })]);
    await within(4500, stored).then(() => cod && afterwards(sendMails([orderId])), e => console.error(orderId, 'is not in the database yet.', e.message));
    // Only a paid order uses up a code with a limit, so that closing the payment window costs nothing. But then nobody may begin any number of
    // orders with it and pay for them all: three at a time.
    if (user && coupon && coupon.limited && await heldWith(coupon.code, user.id, test, 4).catch(() => 0) > 3) throw new ShopError(409, 'That code has been used up.', { coupon: true });
  }
  return { orderId, razorpayOrderId: saved.id, amount, currency: STORE.currency, keyId, test, off, expected: expectedFor(lines[0].p) };
}

// Checks that a payment the browser reports is real. Only Razorpay and this server know the secret the signature is made with.
export async function verifyPayment({ razorpay_order_id: order, razorpay_payment_id: payment, razorpay_signature: signature }) {
  const { secret, test } = keys(), wrong = () => new ShopError(400, 'This payment could not be confirmed. If money has left your account, please contact us before paying again.');
  if (!/^order_\w{1,40}$/.test(order) || !/^pay_\w{1,40}$/.test(payment) || !/^[0-9a-f]{64}$/.test(signature)) throw wrong();
  if (!timingSafeEqual(createHmac('sha256', secret).update(order + '|' + payment).digest(), Buffer.from(signature, 'hex'))) throw wrong();
  // The payment is genuine. The rest is detail, so if Razorpay is slow to give it, the shopper still hears that they have paid.
  const [o, p] = await Promise.all(['/orders/' + order, '/payments/' + payment].map(path => razorpay(path).catch(() => null)));
  if (p && p.status === 'authorized') await razorpay(`/payments/${payment}/capture`, { amount: p.amount, currency: p.currency }).catch(() => { /* taken already, or Razorpay will do it */ });
  if (databaseOn() && (o || p)) {
    const paid = { ...(p || { amount: o.amount }), id: payment, status: p && p.status === 'refunded' ? 'refunded' : 'captured' };
    await within(4500, record([{ ...(o || { id: order }), payments: { items: [paid] } }])).catch(e => console.error('A payment is not in the database yet', order, e.message));
  }
  return { orderId: o && o.receipt, status: 'paid', paidBy: p && p.method, test };
}

// ---------- Keeping the database up to date ----------
// Work the shopper need not wait for. Vercel stops a function once it has answered, unless it is told about such work.
function afterwards(work) {
  const done = work.catch(e => console.error('Left for the daily sync:', e.message)), vercel = globalThis[Symbol.for('@vercel/request-context')], context = vercel && vercel.get && vercel.get();
  if (context && context.waitUntil) context.waitUntil(done);
}
// Gives up waiting after a while. The work itself goes on if it can.
export function within(ms, work) {
  let timer;
  return Promise.race([work, new Promise((_, no) => { timer = setTimeout(no, ms, new Error('It took too long')); })]).finally(() => clearTimeout(timer));
}

const paymentsOf = o => (o.payments && o.payments.items) || [];
const isPaid = p => p.status === 'captured' || p.status === 'refunded';

// Writes down what Razorpay says about these orders of its. However a payment is found out about (the shopper's browser, the count of
// pre-orders, the sync, a customer looking at their orders) it ends here, maybe several times and at once. So a row is only ever moved on
// from payment_started, or to refunded, once: what the owner has set by hand since stays. Gives back the orders that have no row (lost), and
// the Razorpay ids of those whose row could not be changed (failed). One order that the database won't have must not hold up the others.
async function record(orders) {
  const rows = await findOrders(orders.map(o => o.id)), missing = orders.filter(o => !rows.has(o.id) && String(o.receipt || '').startsWith('GLY-'));
  if (missing.length) {
    await addOrders(missing, isTest());
    for (const [id, row] of await findOrders(missing.map(o => o.id))) rows.set(id, row);
  }
  const sold = [], failed = [];
  for (const o of orders) try {
    const row = rows.get(o.id), paid = paymentsOf(o).filter(isPaid), kept = paid.filter(p => p.status === 'captured' && (p.amount_refunded || 0) < p.amount), p = kept[0] || paid[0];
    if (!row || !p) continue;
    if (row.status === 'payment_started') { row.status = await markPaid(row, { ...p, amount: o.amount || p.amount }); if (kept.length) sold.push(row.id); }
    else if (!row.payment_method && p.method && p.id === row.razorpay_payment_id) await addMethod(row, p.method);
    // Given back. Not if more has been paid than this: the balance came by a payment link, and the shop still has that.
    if (!kept.length && MAY_BE_REFUNDED.includes(row.status) && !row.order_events.some(e => e.status === 'refunded') && Math.round(row.amount_paid * 100) <= (o.amount || p.amount)) {
      try { if (!row.balance_link_id || !await closeLink(row)) await markRefunded(row); } catch (e) { console.error(row.id, 'has been refunded. The daily check will write it down.', e.message); }
    }
  } catch (e) {
    if (!e.status) throw e;            // the database has stopped answering, so the others would fail as well
    console.error(rows.get(o.id).id, 'could not be brought up to date. It will be tried again.', e.message);
    failed.push(o.id);
  }
  if (sold.length) afterwards(sendMails(sold));
  return { lost: orders.filter(o => !rows.has(o.id)), failed };
}

// Has the balance of these orders been paid, by the payment links that the owner's page made (owner.mjs)? Those are then paid in full.
export async function checkLinks(rows) {
  let paid = 0;
  await Promise.allSettled(rows.slice(0, 10).map(async row => {
    if ((await razorpay('/payment_links/' + encodeURIComponent(row.balance_link_id))).status !== 'paid') return;
    await linkPaid(row); paid++;
  }));
  return paid;
}

export async function checkAllLinks() {
  const links = await linksOpen(isTest());
  for (let i = 0; i < links.length; i += 10) await checkLinks(links.slice(i, i + 10));
}
// The order is off, or the balance came some other way: closes its link, so that nobody can pay by it any more. If somebody has already,
// that is written down instead. Gives back whether they had.
export async function closeLink(row) {
  const at = '/payment_links/' + encodeURIComponent(row.balance_link_id), { status } = await razorpay(at);
  if (status === 'paid') await linkPaid(row);
  else if (status !== 'cancelled' && status !== 'expired') await razorpay(at + '/cancel', {});
  return status === 'paid';
}

// Sends the emails that are due (mail.mjs writes them), for these orders or for all. Whatever doesn't go out is tried again later.
export async function sendMails(ids) {
  if (!mailOn() || !databaseOn()) return;
  for (const [kind, write] of [['confirmation', confirmationMail], ['delivered', deliveredMail]]) for (const row of await mailsDue(kind, isTest(), ids)) {
    if (!await claimMail(row.id, kind)) continue;
    try { await sendMail({ to: row.email, ...write(toOrder(row)) }); } catch (e) {
      console.error(`The ${kind} email for ${row.id} did not go out:`, e.message);
      if (e.code >= 550 || /customer’s email address/.test(e.message)) continue;     // this address is no good, but others may be
      if (!e.unsure) return;             // the mail server isn't having any: all of them later. unsure: it may have gone out, so rather none than two
    }
    await mailSent(row.id, kind);
  }
}

// What else needs doing now and then. Any visit may set it off, at most every five minutes, so that nothing waits for the daily sync.
let tidied = 0;
const tidyUp = () => { if (databaseOn() && hasKeys() && Date.now() - tidied > 3e5) { tidied = Date.now(); afterwards(tidy()); } };
async function tidy() {
  // While pre-booking, the count of what is left turns up new payments. Afterwards they are looked for here.
  if (!Object.values(PRODUCTS).some(prebookOf)) await notePaid((await razorpay(`/payments?from=${Math.floor(Date.now() / 1000) - 2 * 86400}&count=100`)).items.filter(p => p.order_id && p.status === 'captured'));
  await checkAllLinks();
  await sendMails();
}

// Counting the pre-orders turns up every payment, so someone who closed the page straight after paying is soon recorded
const noted = new Set();
async function notePaid(payments) {
  const fresh = payments.filter(p => !noted.has(p.order_id)).slice(0, 100);
  if (!databaseOn() || !fresh.length) return;
  const { lost, failed } = await record(fresh.map(p => ({ id: p.order_id, payments: { items: [p] } }))), again = new Set(failed);
  // No row: made before there was a database, or while it was down. Or not an order of ours at all, such as a payment link.
  for (const [n, { id, payments: its }] of lost.entries()) {
    const o = n < 20 ? await razorpay('/orders/' + id).catch(() => null) : null, now = o && await record([{ ...o, payments: its }]);
    if (!now || now.failed.length || (now.lost.length && o.notes && o.notes.order === o.receipt)) again.add(id);
  }
  for (const p of fresh) if (!again.has(p.order_id)) noted.add(p.order_id);    // each is looked at once, or until it is stored
}

// Once a day (api/cron/sync.mjs): goes through Razorpay's orders of the last 45 days, but none from before pre-booking opened. It adds those that
// are missing, and marks what has been paid or fully refunded. Running it again, or twice at once, changes nothing more. It does all it can
// before it says that something went wrong.
export async function syncOrders() {
  let wrong = '';
  await stayAwake().catch(e => { wrong = e.message; });      // a table that can't be read may be one that the orders don't need
  if (!hasKeys()) { if (wrong) throw new Error(wrong); return; }
  const pre = Object.values(PRODUCTS).map(p => p.prebook).find(Boolean), from = Math.max(pre ? Date.parse(pre.opens) / 1000 : 0, Math.floor(Date.now() / 1000) - 45 * 86400), seen = new Set();
  for (let skip = 0; skip < 20000; skip += 100) {
    const { items } = await razorpay(`/orders?from=${from}&count=100&skip=${skip}&expand[]=payments`);
    const fresh = items.filter(o => !seen.has(o.id) && String(o.receipt || '').startsWith('GLY-'));    // a new order while this is reading moves the rest down the list
    for (const o of fresh) seen.add(o.id);
    if (fresh.length && (await record(fresh)).failed.length) wrong ||= 'Some orders could not be brought up to date';
    if (items.length < 100) break;
  }
  await checkAllLinks();
  await sendMails();
  if (wrong) throw new Error(wrong);
}

// ---------- The customer's own page ----------
// Who is signed in, and what to fill in for them
export async function me(request) {
  const login = loginOn(), user = visitor(request);
  if (!user) return { login, user: null, details: null };
  const details = await lastDetails(user.id, isTest()).catch(e => { console.error(e.message); return null; });
  return { login, user: { name: user.name, email: user.email }, details };
}

export async function myOrders(request) {
  if (!loginOn()) throw new ShopError(503, 'Signing in isn’t available just now. Please try again later.');
  const { id, name, email } = shopper(request), list = () => ordersOf(id, isTest());
  let rows;
  try {
    // Orders made without an account may have been added since they signed in (409: the owner has deleted this customer)
    await claimOrders(id, email).catch(e => { if (e.status !== 409) throw e; });
    rows = await list();
  } catch (e) {
    console.error(e.message);
    throw new ShopError(502, 'We couldn’t load your orders just now. Please try again.');
  }
  // They may have paid and closed the page before the shop heard of it, or have just paid the balance
  const links = rows.filter(r => r.status === 'balance_due' && r.balance_link_id).slice(0, 5);
  const open = rows.filter(r => r.status === 'payment_started' && r.razorpay_order_id && Date.parse(r.created_at) > Date.now() - 2 * 864e5).slice(0, 5);
  if (open.length + links.length && hasKeys()) {
    let found = false;
    const check = async r => {
      const { items } = await razorpay(`/orders/${r.razorpay_order_id}/payments`);
      if (items.some(isPaid)) { await record([{ id: r.razorpay_order_id, payments: { items } }]); found = true; }
    };
    await within(5000, Promise.allSettled([...open.map(check), checkLinks(links).then(n => { if (n) found = true; })])).catch(() => { /* next time, or the sync */ });
    if (found) rows = await list().catch(() => rows);
  }
  return { user: { name, email }, orders: rows.filter(r => r.status !== 'payment_started').map(toOrder) };
}

// What the customer thought of an order of theirs. Only the shop's owner gets to see it.
export async function rate({ id, stars, comment }, request) {
  if (!loginOn()) throw new ShopError(503, 'Ratings can’t be saved just now. Please try again later.');
  const user = shopper(request);
  if (typeof id !== 'string' || id.length > 60 || !Number.isInteger(stars) || stars < 1 || stars > 5) throw new ShopError(400, 'Please choose from one to five stars.');
  const text = typeof comment === 'string' ? comment.trim() : '';
  if (text.length > 1000) throw new ShopError(400, 'Please keep the comment under 1,000 characters.');
  let rating;
  try { rating = await saveRating(user.id, isTest(), id, { stars, comment: text }); } catch (e) {
    console.error(e.message);
    throw new ShopError(502, 'We couldn’t save your rating just now. Please try again.');
  }
  if (!rating) throw new ShopError(404, 'We couldn’t find that order in your account.');
  return { rating };
}

// Turns a function from request to a cookie into a POST handler that sets it
export const setsCookie = work => async request => {
  const res = await answer(() => { checkOrigin(request); return { ok: true }; })(request);
  if (res.ok) res.headers.append('Set-Cookie', work(request));
  return res;
};
