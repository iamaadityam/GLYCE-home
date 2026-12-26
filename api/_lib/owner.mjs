// What the owner's page (/admin/) can see and do. Only for people who have signed in with Google with one of the addresses in the environment
// variable OWNER_EMAILS (several, with commas between them). It is looked at every time, so taking an address out works at once.
import { loginOn, siteOf, visitor } from './auth.mjs';
import { allCoupons, allOrders, changeOrder, linkPaid, oneOrder, saveCoupon, toAdmin, toCoupon, toRating } from './db.mjs';
import { mailOn } from './mail.mjs';
import { checkAllLinks, closeLink, countLeft, hasKeys, isTest, razorpay, sendMails, ShopError, within } from './shop.mjs';
import { prebookOf, PRODUCTS } from '../../liquid-noir/assets/js/store/catalog.js';
import { STORE } from '../../liquid-noir/assets/js/store/config.js';

function owner(request) {
  const owners = (process.env.OWNER_EMAILS || '').toLowerCase().split(/[\s,;]+/).filter(Boolean), off = 'This page isn’t set up yet: docs/ORDERS.md says how.';
  if (!loginOn()) throw new ShopError(503, off);
  const user = visitor(request);
  if (!user) throw new ShopError(401, 'Please sign in first.', { signIn: true });
  if (!owners.length) throw new ShopError(503, off);
  if (!owners.includes(user.email.toLowerCase())) throw new ShopError(403, 'This page is for the shop’s owner.', { email: user.email });
  return user;
}
// The database's own words are for the logs
const stored = async work => { try { return await work; } catch (e) { console.error(e.message); throw new ShopError(502, 'The database isn’t answering just now. Please try again.'); } };

export async function adminHome(request) {
  const { name, email } = owner(request), test = isTest(), pre = Object.values(PRODUCTS).map(prebookOf).find(Boolean);
  const [, left] = await Promise.all([
    hasKeys() ? within(4000, checkAllLinks()).catch(e => console.error('The payment links could not be checked.', e.message)) : null,
    pre ? within(4000, countLeft(pre)).catch(() => null) : null,
  ]);
  const [rows, coupons] = await stored(Promise.all([allOrders(test), allCoupons()]));
  return {
    owner: { name, email }, test, mail: mailOn(), prebook: pre ? { left, limit: pre.limit } : null, orders: rows.map(toAdmin),
    ratings: rows.map(toRating).filter(Boolean).sort((a, b) => (a.at < b.at ? 1 : -1)), coupons: coupons.map(c => toCoupon(c, rows)),
  };
}

const oops = message => new ShopError(400, message), STATUSES = ['pre_ordered', 'balance_due', 'confirmed', 'dispatched', 'delivered', 'cancelled', 'refunded'];
const isDay = v => typeof v === 'string' && /^20\d\d-\d\d-\d\d$/.test(v) && !isNaN(new Date(v)) && new Date(v).toISOString().startsWith(v);
async function orderOf(id) {
  const row = typeof id === 'string' && id.length <= 60 ? await stored(oneOrder(id, isTest())) : null;
  if (!row) throw oops('That order isn’t there any more. Press Refresh.');
  return row;
}

async function save({ id, set }) {
  if (!set || typeof set !== 'object') throw oops('Nothing to save.');
  const { status, courier, trackingNumber, trackingUrl, notes, expected: when } = set;
  if (status !== undefined && !STATUSES.includes(status)) throw oops('An order can’t have that status.');
  for (const [v, max] of [[courier, 80], [trackingNumber, 80], [trackingUrl, 500], [notes, 2000]]) if (v !== undefined && (typeof v !== 'string' || v.length > max)) throw oops(`Please keep it under ${max} characters.`);
  if (trackingUrl && trackingUrl.trim() && !(URL.canParse(trackingUrl.trim()) && new URL(trackingUrl.trim()).protocol === 'https:')) throw oops('The tracking link has to start with https://');
  if (when !== undefined && when !== null && !(isDay(when.from) && (!when.to || (isDay(when.to) && when.to >= when.from)))) throw oops('Check the delivery dates: the last day can’t be before the first.');
  let row = await orderOf(id), made;
  if (status !== undefined && row.status === 'payment_started') throw oops('Nothing has been paid for this order yet. Once it has, the shop moves it on by itself.');
  // It is off, or has been paid some other way: the link must not take any more money. If it has already, the order says so.
  if (['confirmed', 'cancelled', 'refunded'].includes(status) && status !== row.status && row.balance_link_id && toAdmin(row).balance) {
    const paid = await closeLink(row).catch(() => { throw new ShopError(502, 'Razorpay isn’t answering, so its payment link is still open. Nothing has changed: please try again.'); });
    if (paid) row = await orderOf(id); else made = null;
  }
  await stored(changeOrder(row, { status, courier, trackingNumber, trackingUrl, notes, expected: when, link: made }));
  // The email goes out now, so that the page can say whether it has
  if (status === 'delivered' && row.status !== 'delivered') await within(14000, sendMails([row.id])).catch(e => console.error('An email will have to wait:', e.message));
  return { order: toAdmin(await orderOf(id)) };
}

// Makes the payment link for the balance. Razorpay sends it to the customer by SMS and email, and reminds them. Each link has a reference
// that Razorpay takes only once, so pressing the button twice, or trying again after the connection dropped, can't ask anyone to pay twice.
async function link({ id }, request) {
  const row = await orderOf(id), amount = toAdmin(row).balance;
  if (!['pre_ordered', 'balance_due'].includes(row.status)) throw oops('Only a pre-order that hasn’t been paid in full can get a payment link.');
  if (amount < 100) throw oops('There is nothing left to pay on this order.');
  let made = null;
  for (let n = 1; n <= 9 && !made; n++) {
    const reference_id = `Balance ${row.id}${n > 1 ? ' ' + n : ''}`, [old] = (await razorpay('/payment_links?reference_id=' + encodeURIComponent(reference_id))).payment_links || [];
    const wrong = old && old.status === 'created' && old.amount !== amount;           // the balance has been corrected since
    if (wrong) await razorpay(`/payment_links/${encodeURIComponent(old.id)}/cancel`, {});
    if (wrong || (old && ['expired', 'cancelled'].includes(old.status))) continue;    // that one is over: make another
    made = old || await razorpay('/payment_links', {
      amount, currency: STORE.currency, accept_partial: false, reference_id, description: `The rest of your pre-order ${row.id}: ${row.items || 'GLYCE'}`.slice(0, 2000),
      customer: { name: row.name || 'Customer', ...(row.phone ? { contact: row.phone } : {}), ...(row.email ? { email: row.email } : {}) },
      notify: { sms: !!row.phone, email: !!row.email }, reminder_enable: true, notes: { order: row.id },
      callback_url: (siteOf(request) || 'https://www.glyceperipherals.in') + '/account/', callback_method: 'get',
    });
  }
  if (!made) throw oops('This order has had too many payment links. Please make one in Razorpay.');
  await stored(changeOrder(row, { status: 'balance_due', link: made }));
  if (made.status === 'paid') await stored(linkPaid({ ...row, status: 'balance_due' }));
  return { order: toAdmin(await orderOf(id)) };
}

async function coupon({ code, off, active, endsAt, maxUses, note }) {
  const clean = String(code || '').replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z0-9-]{2,20}$/.test(clean)) throw oops('A code has 2 to 20 letters, digits or hyphens.');
  if (!Number.isInteger(off) || off < 100 || off > 1e7) throw oops('Enter how many rupees it takes off.');
  if (endsAt && (typeof endsAt !== 'string' || isNaN(new Date(endsAt)))) throw oops('Check the end date.');
  if (maxUses != null && !(Number.isInteger(maxUses) && maxUses > 0 && maxUses < 1e6)) throw oops('Enter how many orders can use it, or leave it empty.');
  await stored(saveCoupon({ code: clean, off, active: active !== false, endsAt: endsAt ? new Date(endsAt).toISOString() : null, maxUses: maxUses ?? null, note: String(note || '').slice(0, 200) }));
  const [rows, coupons] = await stored(Promise.all([allOrders(isTest()), allCoupons()]));
  return { coupons: coupons.map(c => toCoupon(c, rows)) };
}

const ACTIONS = { save, link, coupon };
export async function adminDo(body, request) {
  owner(request);
  if (!Object.hasOwn(ACTIONS, body.action)) throw oops('That can’t be done.');
  return ACTIONS[body.action](body, request);
}
