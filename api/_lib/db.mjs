// The shop's database: a Supabase project that only this server talks to, through its REST API. db/schema.sql makes the tables.
//
// Razorpay knows what has been paid. The database is where the owner looks orders up and moves them along, and where customers see
// theirs. It may be slow, down or not set up at all: orders are taken all the same, and the sync (shop.mjs) adds what was missed. The one
// thing that can't be done without it is signing in, so while it is down only people who are signed in already can order.
//
// Environment variables, never in a file that is committed:
//   SUPABASE_URL          https://xxxx.supabase.co
//   SUPABASE_SECRET_KEY   secret: it opens every row (or SUPABASE_SERVICE_ROLE_KEY, the older kind)
//
// The database holds rupees, everything else counts in paise. This file is the only place that turns one into the other.
import { PRODUCTS } from '../../liquid-noir/assets/js/store/catalog.js';
import { expected } from '../../liquid-noir/assets/js/store/delivery.js';

function settings() {
  const { SUPABASE_URL: at = '', SUPABASE_SECRET_KEY: now = '', SUPABASE_SERVICE_ROLE_KEY: older = '' } = process.env, key = now.trim() || older.trim();
  const url = URL.canParse(at.trim()) ? new URL(at.trim()) : null;
  return key && url && /^https?:$/.test(url.protocol) ? { url: url.origin, key } : null;
}
export const databaseOn = () => !!settings();

// ---------- Supabase's REST API ----------
// These errors end up in the host's logs, so they say what went wrong and never who it was about: the database's own message can
// hold a name or an address, and the one for a malformed header holds the key.
class DbError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code; }
}
const HINTS = { 42501: ', no rights to this table: run db/schema.sql', PGRST205: ', no such table: run db/schema.sql', PGRST204: ', a column is missing: run db/schema.sql on a new project' };

async function call(path, { method = 'GET', body, prefer, wait = 4000 } = {}) {
  const { url, key } = settings(), what = method + ' ' + path.split('?')[0]; let res, text, data;
  try {
    res = await fetch(url + '/rest/v1/' + path, {
      method,
      // A key of the new kind goes in apikey alone. An older one (eyJ...) is a token as well, and has to be in both.
      headers: { apikey: key, ...(key.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + key }), ...(body ? { 'Content-Type': 'application/json' } : {}), ...(prefer ? { Prefer: prefer } : {}) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(wait),
    });
    text = await res.text();
  } catch (e) { throw new DbError(`The database did not answer (${what}): ${(e.cause && e.cause.code) || e.name}`, 0, ''); }
  try { data = text ? JSON.parse(text) : null; } catch { /* a web page, if the project is paused */ }
  if (!res.ok) {
    const code = (/^\w{1,10}$/.exec((data && data.code) || '') || [''])[0];
    throw new DbError(`The database refused (${what}): ${res.status} ${code}${HINTS[code] || (res.status === 401 ? ', wrong key?' : '')}`, res.status, code);
  }
  if (text && !data) throw new DbError(`The database answered nonsense (${what})`, 0, '');
  return data;
}
// Values for a filter. They come from Razorpay and Google, so nothing in them may be read as part of the question.
const is = value => 'eq.' + encodeURIComponent(value);
const oneOf = values => 'in.(' + values.map(v => encodeURIComponent('"' + String(v).replace(/[\\"]/g, '\\$&') + '"')).join() + ')';

// ---------- From one to the other ----------
const rupees = paise => Math.trunc(paise / 100) + '.' + String(paise % 100).padStart(2, '0');   // 19905 → "199.05", with no fractions in between
const paise = value => Math.round(Number(value) * 100) || 0;
// Postgres takes no NUL and no half of a surrogate pair
const words = v => String(v ?? '').toWellFormed().replace(/[\0-\x1f\x7f]+/g, ' ').trim() || null;
const time = seconds => new Date(Number.isFinite(seconds) ? seconds * 1000 : Date.now()).toISOString();
export const isId = v => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);

// Razorpay's order → a row. Its notes hold everything about it (createOrder in shop.mjs); with no notes at all, Razorpay sends [].
const preBooked = id => id.startsWith('GLY-PRE-'), launch = Object.values(PRODUCTS).map(p => p.prebook).find(Boolean) || null;
const notesOf = o => (o.notes && !Array.isArray(o.notes) ? o.notes : {});
function rowOf(o, test) {
  const n = notesOf(o), cod = n.payment === 'CASH ON DELIVERY';
  const [, r = '0', p = ''] = /^₹([\d,]+)(?:\.(\d{1,2}))?/.exec(n.balance) || [];           // "₹2,100 to collect before dispatch"
  const total = rupees(o.amount + r.replace(/,/g, '') * 100 + +p.padEnd(2, '0'));
  const [, coupon, off] = /^([A-Z0-9-]+): ₹([\d,.]+) off$/.exec(n.coupon) || [];                 // "ADI200: ₹200 off"
  const days = expected(Number.isFinite(o.created_at) ? o.created_at * 1000 : Date.now(), preBooked(o.receipt) ? launch : null);
  return {
    id: o.receipt, status: cod ? 'confirmed' : 'payment_started',
    name: words(n.name), phone: words(n.phone), email: n.email === '-' ? null : words(n.email), address: words(n.address), city: words(n.city), state: words(n.state), pin: words(n.pin),
    items: words(n.items), quantity: [...String(n.items ?? '').matchAll(/(?:^|; )(\d+) × /g)].reduce((sum, m) => sum + +m[1], 0) || null,
    total, amount_paid: '0.00', balance: total, coupon: coupon || null, discount: off ? off.replace(/,/g, '') : '0.00', payment_method: cod ? 'cod' : null, expected_from: days.from, expected_to: days.to,
    customer_id: isId(n.account) ? n.account : null, razorpay_order_id: o.id, test, created_at: time(o.created_at),
  };
}

// ---------- Orders ----------
// Which of these Razorpay orders are stored, by Razorpay's id
export async function findOrders(ids) {
  if (!ids.length) return new Map();
  const rows = await call(`orders?select=id,status,total,amount_paid,payment_method,balance_link_id,razorpay_order_id,razorpay_payment_id,order_events(status)&razorpay_order_id=${oneOf(ids)}`);
  return new Map(rows.map(r => [r.razorpay_order_id, r]));
}

// Gives Razorpay's ids of the rows that were added. A row whose number is there already is left out, and the one there stays as it is.
async function insert(rows) {
  try {
    const added = await call('orders?on_conflict=id&select=razorpay_order_id', { method: 'POST', body: rows, prefer: 'resolution=ignore-duplicates,return=representation' });
    return added.map(r => r.razorpay_order_id);
  } catch (e) {
    if (e.status !== 400 && e.status !== 409) throw e;
    // Something is wrong with a row, not with the database. It must not keep the others out.
    if (rows.length > 1) { const added = []; for (const row of rows) added.push(...await insert([row])); return added; }
    if (e.code === '23503' && rows[0].customer_id) return insert([{ ...rows[0], customer_id: null }]);   // the account has been deleted since
    console.error('An order could not be stored', rows[0].id, e.message);
    return [];
  }
}

// Adds Razorpay orders. It is safe if another request is adding the same ones.
export async function addOrders(orders, test) {
  const rows = new Map(orders.map(o => [o.id, rowOf(o, test)])), added = new Set(await insert([...rows.values()]));
  const left = orders.filter(o => !added.has(o.id));
  if (!left.length) return;
  // Someone else was quicker, or the number is taken: the four characters can come up twice in a day. Such an order gets a longer
  // number rather than getting lost. Not so if the owner typed that row in, or if this is a payment link that carries an order's number.
  const holder = new Map((await call(`orders?select=id,razorpay_order_id&id=${oneOf(left.map(o => o.receipt))}`)).map(r => [r.id, r.razorpay_order_id]));
  const twice = left.filter(o => holder.get(o.receipt) && holder.get(o.receipt) !== o.id && notesOf(o).order === o.receipt);
  if (twice.length) await insert(twice.map(o => ({ ...rows.get(o.id), id: o.receipt + '-' + o.id.slice(-4) })));
}

// The changes the server makes to a row by itself. The filter on the status is what keeps them right when two requests come at once,
// or when the owner has just changed it by hand: only a row that is still where we saw it changes.
export async function markPaid(row, { id, amount, method, created_at }) {
  // The deposit never pays for all of a pre-order, whatever could be read of its balance
  const balance = Math.max(0, paise(row.total) - amount), status = balance || preBooked(row.id) ? 'pre_ordered' : 'confirmed';
  await call(`orders?id=${is(row.id)}&status=eq.payment_started`, { method: 'PATCH', body: { status, amount_paid: rupees(amount), balance: rupees(balance), payment_method: words(method), razorpay_payment_id: id, paid_at: time(created_at) } });
  return status;
}
export const MAY_BE_REFUNDED = ['pre_ordered', 'balance_due', 'confirmed'];
export const markRefunded = row => call(`orders?id=${is(row.id)}&status=in.(${MAY_BE_REFUNDED})`, { method: 'PATCH', body: { status: 'refunded' } });
// How many orders this customer has started in the last day, up to max
export const madeToday = async (customer, test, max) => (await call(`orders?select=id&customer_id=${is(customer)}&test=is.${test}&created_at=gt.${encodeURIComponent(new Date(Date.now() - 864e5).toISOString())}&limit=${max}`, { wait: 1200 })).length;
// How it was paid, for when Razorpay was too slow to say so at the time
export const addMethod = (row, method) => call(`orders?id=${is(row.id)}&payment_method=is.null`, { method: 'PATCH', body: { payment_method: words(method) } });

// ---------- Coupons ----------
// One code, with how many orders have used it if there is a limit to that; or null
export async function findCoupon(code, test) {
  const [row] = await call(`coupons?select=amount_off,active,ends_at,max_uses&code=${is(code)}`, { wait: 2500 });
  if (!row) return null;
  const used = row.max_uses === null ? 0 : (await call(`orders?select=id&coupon=${is(code)}&test=is.${test}&status=not.in.(${UNUSED})&limit=${row.max_uses}`, { wait: 2500 })).length;
  return { off: paise(row.amount_off), active: row.active, endsAt: row.ends_at && Date.parse(row.ends_at), left: row.max_uses === null ? Infinity : row.max_uses - used };
}
const UNUSED = ['payment_started', 'cancelled', 'refunded'];     // orders that don't count as having used their coupon
// How many orders this customer has begun with a code and not paid, up to max
export const heldWith = async (code, customer, test, max) => (await call(`orders?select=id&coupon=${is(code)}&customer_id=${is(customer)}&test=is.${test}&status=eq.payment_started&limit=${max}`, { wait: 2500 })).length;

// ---------- Payment links ----------
// Orders with a link for the balance that wasn't paid when we last looked
export const linksOpen = test => call(`orders?select=id,status,total,balance_link_id&balance_link_id=not.is.null&balance=gt.0&status=in.(balance_due,dispatched,delivered)&test=is.${test}&order=updated_at.desc&limit=50`);
export const linkPaid = row => call(`orders?id=${is(row.id)}&status=eq.${row.status}&balance=gt.0`, { method: 'PATCH', body: { amount_paid: row.total, balance: 0, ...(row.status === 'balance_due' ? { status: 'confirmed' } : {}) } });

// ---------- The owner's page ----------
const ALL = 'orders?select=*,order_events(status,at),ratings(stars,comment,status,rated_at)&order_events.order=at.asc,id.asc';
export async function allOrders(test) {
  const rows = [];
  for (let from = 0; from < 2e4; from += 1000) {           // Supabase gives a thousand at a time
    const part = await call(`${ALL}&test=is.${test}&order=created_at.desc,id.desc&limit=1000&offset=${from}`, { wait: 9000 });
    rows.push(...part);
    if (part.length < 1000) break;
  }
  return rows;
}
export const oneOrder = async (id, test) => (await call(`${ALL}&id=${is(id)}&test=is.${test}`))[0] || null;
export const allCoupons = () => call('coupons?select=*&order=created_at.desc,code.asc');
export const saveCoupon = ({ code, off, active, endsAt, maxUses, note }) => call('coupons?on_conflict=code', { method: 'POST', body: { code, amount_off: rupees(off), active, ends_at: endsAt, max_uses: maxUses, note: words(note) }, prefer: 'resolution=merge-duplicates' });
// What the owner has changed about an order, by the names the page has for things. Anything that isn't given stays.
export function changeOrder(row, { status, courier, trackingNumber, trackingUrl, notes, expected: when, link: made }) {
  const set = {}, given = (key, v) => { if (v !== undefined) set[key] = words(v); };
  given('courier', courier); given('tracking_number', trackingNumber); given('tracking_url', trackingUrl);
  if (notes !== undefined) set.private_notes = String(notes ?? '').toWellFormed().replace(/[\0-\x08\x0b-\x1f\x7f]+/g, '').trim() || null;     // these may have several lines
  if (when !== undefined) Object.assign(set, { expected_from: (when && when.from) || null, expected_to: (when && when.to) || null });
  if (made !== undefined) Object.assign(set, { balance_link: made && made.short_url, balance_link_id: made && made.id });
  if (status !== undefined) set.status = status;
  // Moved on to "paid in full" by hand: then the balance has been paid, whichever way that was
  if (status === 'confirmed' && paise(row.balance) > 0 && row.payment_method !== 'cod') Object.assign(set, { amount_paid: row.total, balance: 0 });
  // And back again, when that was a mistake: the balance is what is left after the deposit
  if (['pre_ordered', 'balance_due'].includes(status) && preBooked(row.id) && launch && row.quantity && !paise(row.balance)) {
    const deposit = Math.min(paise(row.total), row.quantity * launch.deposit);
    Object.assign(set, { amount_paid: rupees(deposit), balance: rupees(paise(row.total) - deposit) });
  }
  // The customer may be paying by the link at this very moment: an order that has moved on by itself isn't put back
  return Object.keys(set).length ? call(`orders?id=${is(row.id)}${made ? '&status=in.(pre_ordered,balance_due)' : ''}`, { method: 'PATCH', body: set }) : null;
}
const iso = v => (v ? new Date(v).toISOString() : null);
export function toAdmin(row) {
  return {
    id: row.id, status: row.status, createdAt: iso(row.created_at), paidAt: iso(row.paid_at), test: row.test, ...Object.fromEntries(DETAILS.map(k => [k, row[k] || ''])),
    items: row.items || '', quantity: row.quantity || 0, total: paise(row.total), paid: paise(row.amount_paid), balance: paise(row.balance), discount: paise(row.discount), coupon: row.coupon || null, paymentMethod: row.payment_method || null,
    courier: row.courier || '', trackingNumber: row.tracking_number || '', trackingUrl: row.tracking_url || '', balanceLink: link(row.balance_link), notes: row.private_notes || '',
    expected: row.expected_from ? { from: row.expected_from, to: row.expected_to } : null, payment: row.razorpay_payment_id || null,
    mailed: { confirmation: iso(row.confirmation_mailed_at), delivered: iso(row.delivered_mailed_at) }, rating: ratingOf(row),
    events: row.order_events.map(e => ({ status: e.status, at: iso(e.at) })),
  };
}
export const toRating = row => { const [r] = [row.ratings || []].flat(); return r ? { orderId: row.id, name: row.name || '', stars: r.stars, comment: r.comment, status: r.status, at: iso(r.rated_at) } : null; };
export const toCoupon = (row, orders) => ({ code: row.code, off: paise(row.amount_off), active: row.active, endsAt: iso(row.ends_at), maxUses: row.max_uses, note: row.note || '', used: orders.filter(o => o.coupon === row.code && !UNUSED.includes(o.status)).length });

// ---------- Emails ----------
// An order can get two: when it is confirmed and when it has been delivered. Orders whose email is still to go out, or with ids, only those of
// them. Not those of more than three days ago: when emails are set up later on, nobody should hear about something long past.
const MAILS = { confirmation: ['pre_ordered', 'balance_due', 'confirmed'], delivered: ['delivered'] };
export async function mailsDue(kind, test, ids) {
  const since = Date.now() - 3 * 864e5, rows = await call(`orders?select=${SHOWN}&${kind}_mailed_at=is.null&status=in.(${MAILS[kind]})&email=not.is.null&test=is.${test}${ids ? '&id=' + oneOf(ids) : ''}&order=updated_at.desc&limit=30`);
  return rows.filter(r => Math.max(0, ...(kind === 'delivered' ? r.order_events.filter(e => e.status === 'delivered').map(e => Date.parse(e.at)) : [Date.parse(r.created_at)])) > since);
}
// Before an email goes out, the order is marked, and only whoever marks it sends it: two requests may be at it at once. If it then doesn't go
// out, it may be tried again after ten minutes.
export async function claimMail(id, kind) {
  const ago = new Date(Date.now() - 6e5).toISOString();
  return (await call(`orders?id=${is(id)}&${kind}_mailed_at=is.null&mail_tried_at=lt.${encodeURIComponent(ago)}&select=id`, { method: 'PATCH', body: { mail_tried_at: time() }, prefer: 'return=representation' })).length > 0;
}
export const mailSent = (id, kind) => call(`orders?id=${is(id)}`, { method: 'PATCH', body: { [kind + '_mailed_at']: time(), mail_tried_at: new Date(0).toISOString() } });

// ---------- Ratings ----------
// One for each order: rating it again replaces the first. The order must be this customer's own. Gives null if it isn't, or can't be rated.
const RATED = ['pre_ordered', 'balance_due', 'confirmed', 'dispatched', 'delivered'];
export async function saveRating(customer, test, id, { stars, comment }) {
  const [order] = await call(`orders?select=id,status&id=${is(id)}&customer_id=${is(customer)}&test=is.${test}`);
  if (!order || !RATED.includes(order.status)) return null;
  const [row] = await call('ratings?on_conflict=order_id&select=stars,comment', { method: 'POST', body: { order_id: order.id, stars, comment: words(comment) || '', status: order.status, rated_at: time() }, prefer: 'resolution=merge-duplicates,return=representation' });
  return row;
}
// The database gives the one rating of an order as itself, or in a list, depending on its version
export const ratingOf = row => { const [r] = [row.ratings || []].flat(); return r ? { stars: r.stars, comment: r.comment } : null; };

// ---------- Customers ----------
// By Google's id for the account, which never changes. The email address can. Gives { id, name }.
export async function saveCustomer({ googleId, email, name }) {
  const [row] = await call('customers?on_conflict=google_id&select=id,name', {
    method: 'POST', prefer: 'resolution=merge-duplicates,return=representation',
    body: { google_id: googleId, email, last_login_at: time(), ...(words(name) ? { name: words(name) } : {}) },
  });
  return row;
}
// Gives this person the orders made without an account for their address, which Google has checked is theirs. Capitals may differ, so it
// has to be a pattern, and in those _ stands for any letter. That is escaped, and what comes back is compared once more all the same:
// nobody may ever get the orders of an address that only looks like theirs.
export async function claimOrders(customer, email) {
  const found = await call(`orders?select=id,email&customer_id=is.null&status=neq.payment_started&email=ilike.${encodeURIComponent(email.replace(/[\\%_]/g, '\\$&'))}&limit=100`);
  const theirs = found.filter(r => r.email.toLowerCase() === email.toLowerCase()).map(r => r.id);
  if (theirs.length) await call(`orders?customer_id=is.null&id=${oneOf(theirs)}`, { method: 'PATCH', body: { customer_id: customer } });
}
// The first mobile number they order with, for the owner to find next to their name
export const keepPhone = (customer, phone) => call(`customers?id=${is(customer)}&phone=is.null`, { method: 'PATCH', body: { phone } });

const DETAILS = ['name', 'phone', 'email', 'address', 'city', 'state', 'pin'];
const details = row => Object.fromEntries(DETAILS.map(k => [k, k === 'phone' ? (row.phone || '').replace(/^\+91/, '') : row[k] || '']));
// What was filled in last time, or null
export async function lastDetails(customer, test) {
  const [row] = await call(`orders?select=${DETAILS}&customer_id=${is(customer)}&test=is.${test}&order=created_at.desc&limit=1`, { wait: 2500 });
  return row ? details(row) : null;
}

// What the customer may see, on the orders page and in emails
const SHOWN = `id,status,${DETAILS},items,quantity,total,amount_paid,balance,coupon,discount,payment_method,balance_link,balance_link_id,expected_from,expected_to,courier,tracking_number,tracking_url,test,created_at,razorpay_order_id,order_events(status,at),ratings(stars,comment)`;
export const ordersOf = (customer, test) => call(`orders?select=${SHOWN}&customer_id=${is(customer)}&test=is.${test}&order=created_at.desc,id.desc&limit=200&order_events.order=at.asc,id.asc`);

// The owner types these in. Only a real https address becomes a link on the page.
const link = v => { const t = (v || '').trim(); return URL.canParse(t) && new URL(t).protocol === 'https:' ? new URL(t).href : null; };
// A row → what the customer's page gets. Private notes and Razorpay's ids stay here.
export function toOrder(row) {
  const preorder = preBooked(row.id), there = ['delivered', 'cancelled', 'refunded'].includes(row.status);
  return {
    id: row.id, status: row.status, createdAt: new Date(row.created_at).toISOString(), preorder, test: row.test,
    items: (row.items || '').split('; ').filter(Boolean).map(t => { const m = /^(\d+) × (.+)$/.exec(t); return m ? { text: m[2], qty: +m[1] } : { text: t, qty: 1 }; }),
    total: paise(row.total), paid: paise(row.amount_paid), balance: paise(row.balance), coupon: row.coupon || null, discount: paise(row.discount), paymentMethod: row.payment_method || null,
    deliverTo: details(row),
    courier: (row.courier || '').trim() || null, trackingNumber: (row.tracking_number || '').trim() || null, trackingUrl: link(row.tracking_url), balanceLink: link(row.balance_link),
    dispatchBy: preorder && launch ? launch.launch : null, expected: row.expected_from && !there ? { from: row.expected_from, to: row.expected_to } : null,
    rating: ratingOf(row), canRate: RATED.includes(row.status),
    events: row.order_events.filter(e => e.status !== 'payment_started').map(e => ({ status: e.status, at: new Date(e.at).toISOString() })),
  };
}

// A free Supabase project is switched off after a quiet week, so the daily sync always asks each table for something
export const stayAwake = () => Promise.all([['customers', 'id'], ['orders', 'id'], ['order_events', 'id'], ['coupons', 'code'], ['ratings', 'order_id']].map(([table, key]) => call(`${table}?select=${key}&limit=1`)));
