// GLYCE "Your shop" (/admin/): where the owner handles orders, ratings and coupons. No dependencies.
// The server decides who the owner is and does all the work (/api/admin, docs/ORDERS.md). This file shows what it says, always as text and
// never as HTML, and follows only https links. It holds customers' private details, so nothing of it is kept in the browser: it is gone once
// the page is closed.
(() => {
'use strict';
const $ = s => document.querySelector(s);
const html = document.documentElement, box = $('#orders'), hello = $('#hello'), title = $('#title'), fresh = $('#fresh');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const jump = 'scrollBehavior' in html.style ? y => scrollTo({ left: 0, top: y, behavior: 'instant' }) : y => scrollTo(0, y);

// ---------- Building the page: as in account.js ----------
const SVG = 'http://www.w3.org/2000/svg';
const el = (tag, props, ...kids) => {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name);
  if (cls.length) e.className = cls.join(' ');
  for (const k in props) if (props[k] != null) e.setAttribute(k, props[k]);
  e.append(...kids.filter(k => k != null && k !== false && k !== ''));
  return e;
};
const svg = (cls, size, ...paths) => {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', `0 0 ${size} ${size}`); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true');
  paths.forEach(([d, fill]) => { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); if (fill) p.setAttribute('fill', fill); s.append(p); });
  return s;
};
const STAR = ['M12 2.9l2.56 6.48 6.95.43-5.37 4.44 1.74 6.74L12 17.25 6.12 20.99l1.74-6.74-5.37-4.44 6.95-.43z'];
// Google's own G, in its own colours, as its rules for sign-in buttons ask
const G = [
  ['M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z', '#EA4335'],
  ['M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z', '#4285F4'],
  ['M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z', '#FBBC05'],
  ['M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z', '#34A853'],
];
const SIGN_IN = '/api/auth/google?next=' + encodeURIComponent('/admin/'), RAZORPAY = 'https://dashboard.razorpay.com/';

const str = v => (v == null ? '' : String(v).trim()), num = v => (Number.isFinite(+v) ? +v : 0), many = (n, thing) => n + ' ' + thing + (n === 1 ? '' : 's');
const money = paise => { const n = paise % 100 ? 2 : 0; return '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: n, maximumFractionDigits: n }); };
// Dates are the shop's: India's, wherever the page is opened
const dates = how => { const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', ...how }); return at => { const d = new Date(at); return at && !isNaN(d) ? f.format(d) : ''; }; };
const day = dates({ day: 'numeric', month: 'long', year: 'numeric' }), dayOnly = dates({ day: 'numeric', month: 'long' }), short = dates({ day: 'numeric', month: 'short' }), moment = dates({ day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const isDay = d => /^\d{4}-\d\d-\d\d$/.test(d);
// "2 to 6 January": as dayRange in liquid-noir/assets/js/store/delivery.js
const days = ({ from, to }) => (!from ? '' : !to || to === from ? dayOnly(from + 'T12:00:00Z') : `${from.slice(0, 7) === to.slice(0, 7) ? +from.slice(8) : dayOnly(from + 'T12:00:00Z')} to ${dayOnly(to + 'T12:00:00Z')}`);
const mobile = v => { const m = /^\+91(\d{5})(\d{5})$/.exec(v); return m ? `+91 ${m[1]} ${m[2]}` : v; };
const https = v => { try { const u = new URL(str(v)); return u.protocol === 'https:' ? u.href : ''; } catch (e) { return ''; } };
const nb = t => el('span.nb', null, t);
const say = t => { $('#say').textContent = t; };

const pair = (label, ...value) => el('p.pair', null, el('span', null, label), ' ', el('b', null, ...value));
const button = (text, act, key, cls = '') => { const b = el('button.btn' + cls, { type: 'button', 'data-k': key }, text); b.addEventListener('click', act); return b; };
const tiny = (text, act, key, name) => { const b = el('button.tiny', { type: 'button', 'data-k': key, 'aria-label': name }, text); b.addEventListener('click', act); return b; };
const away = (href, text, key, cls = '') => el('a.btn.go' + cls, { href, target: '_blank', rel: 'noopener noreferrer', 'data-k': key }, text, ' ', el('i', { 'aria-hidden': 'true' }, '→'), el('span.sr', null, ' (opens in a new tab)'));
const link = (href, text, key) => el('a', { href, target: '_blank', rel: 'noopener noreferrer', 'data-k': key }, text, el('span.sr', null, ' (opens in a new tab)'));
const starsOf = n => el('span.stars', { role: 'img', 'aria-label': n + ' out of 5 stars' }, ...[1, 2, 3, 4, 5].map(i => svg(i <= n ? 'star on' : 'star', 24, STAR, STAR)));
const google = () => el('a.google', { href: SIGN_IN, 'data-k': 'in' }, svg('g', 48, ...G), 'Continue with Google');

const copy = async text => {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* an older browser, or one that won't: the old way */ }
  const t = el('textarea', { readonly: '', 'aria-hidden': 'true', style: 'position:fixed;top:0;left:0;opacity:0;font-size:16px' }), was = document.activeElement;
  t.value = text; document.body.append(t); t.select(); t.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* no */ }
  t.remove(); if (was && was.focus) was.focus({ preventScroll: true });
  return ok;
};
const copier = (text, what, key, label = 'Copy') => {
  let late = 0;
  const b = tiny(label, async () => {
    const ok = await copy(text);
    b.textContent = ok ? 'Copied' : 'Couldn’t copy'; say(ok ? what + ' copied.' : 'That could not be copied.');
    clearTimeout(late); late = setTimeout(() => { b.textContent = label; }, 2000);
  }, key, label === 'Copy' ? 'Copy: ' + what : null);
  return b;
};

// Builds a part of the page again without the keyboard noticing: what had it, by its data-k, gets it back, with the caret where it was.
// spare: what gets it if that is gone.
const keep = (work, spare) => {
  const on = document.activeElement, key = on && on.getAttribute('data-k'), caret = key ? on.selectionStart : null;
  work();
  if (!key || document.activeElement === on) return;
  const k = [...box.querySelectorAll('[data-k]')].find(x => x.getAttribute('data-k') === key) || (spare && spare());
  if (k) { k.focus({ preventScroll: true }); if (caret != null && k.setSelectionRange) k.setSelectionRange(caret, caret); }
};

// ---------- What the server sent ----------
let data = null;            // everything, tidied; null while nobody is signed in who may see it
const ui = {}, of = id => ui[id] || (ui[id] = { draft: {}, tell: {} });    // for each order: open, what is typed and not saved (draft), the question it is asking (ask), and what became of a change (tell)
const PAID_BY = { upi: 'UPI', card: 'card', netbanking: 'net banking', wallet: 'wallet', emi: 'EMI', paylater: 'pay later', cod: 'cash on delivery' };
const LABEL = { payment_started: 'Payment started', pre_ordered: 'Pre-booked', balance_due: 'Balance due', confirmed: 'Paid in full', dispatched: 'Dispatched', delivered: 'Delivered', cancelled: 'Cancelled', refunded: 'Refunded' };
const label = o => (o.status === 'confirmed' ? 'Ready to send' : o.status === 'dispatched' ? 'On the way' : o.status === 'payment_started' ? 'Not paid' : o.status === 'balance_due' && o.pay ? 'Link sent' : LABEL[o.status] || o.status);

const starry = n => Math.min(5, Math.max(1, Math.round(num(n))));
const plain = t => str(t).normalize('NFC').toLowerCase();
const tidyOrder = raw => {
  const e = raw.expected || {}, m = raw.mailed || {}, r = raw.rating, o = {
    id: str(raw.id), status: str(raw.status), at: raw.createdAt, paidAt: raw.paidAt, name: str(raw.name), phone: str(raw.phone), email: str(raw.email), address: str(raw.address), city: str(raw.city), state: str(raw.state), pin: str(raw.pin),
    items: str(raw.items), qty: num(raw.quantity), total: num(raw.total), paid: num(raw.paid), left: num(raw.balance), saved: num(raw.discount), coupon: str(raw.coupon), by: PAID_BY[raw.paymentMethod] || '', cod: raw.paymentMethod === 'cod', payment: str(raw.payment),
    courier: str(raw.courier), trackingNumber: str(raw.trackingNumber), trackingUrl: str(raw.trackingUrl), notes: str(raw.notes), from: isDay(e.from) ? e.from : '', to: isDay(e.to) ? e.to : '', pay: https(raw.balanceLink),
    test: !!raw.test, events: (Array.isArray(raw.events) ? raw.events : []).filter(x => x && x.at), mailed: { confirmation: m.confirmation, delivered: m.delivered }, rating: r && r.stars ? { stars: starry(r.stars), comment: str(r.comment) } : null,
  };
  o.find = plain([o.name, o.email, o.id].join(' ')); o.digits = o.phone.replace(/\D/g, '');
  return o;
};
const list = v => (Array.isArray(v) ? v.filter(Boolean) : []);
const tidyCoupons = v => list(v).map(c => ({ code: str(c.code), off: num(c.off), active: !!c.active, endsAt: c.endsAt || null, maxUses: c.maxUses == null ? null : num(c.maxUses), used: num(c.used), note: str(c.note) }));
const tidy = raw => ({
  name: str(raw.owner && raw.owner.name), email: str(raw.owner && raw.owner.email), test: !!raw.test, mail: !!raw.mail, prebook: raw.prebook || null, coupons: tidyCoupons(raw.coupons),
  orders: list(raw.orders).filter(o => o.id).map(tidyOrder).sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0)),
  ratings: list(raw.ratings).map(r => ({ id: str(r.orderId), name: str(r.name), stars: starry(r.stars), comment: str(r.comment), at: r.at })),
});
const orderOf = id => data && data.orders.find(o => o.id === id);
// A server with test keys only deals with test orders, any other only with real ones. If the other kind ever turns up, it is kept apart.
const ours = o => o.test === data.test;

// ---------- Which orders are shown ----------
const is = (...all) => o => all.includes(o.status) && ours(o);
const TABS = [
  ['waiting', 'Waiting for the balance', is('pre_ordered', 'balance_due')], ['ready', 'Ready to send', is('confirmed')], ['away', 'On the way', is('dispatched')], ['done', 'Done', is('delivered')],
  ['off', 'Cancelled', is('cancelled', 'refunded')], ['all', 'All paid orders', o => o.status !== 'payment_started' && ours(o)], ['unpaid', 'Unfinished payments', is('payment_started')], ['test', 'Test orders', o => !ours(o)],
];
const count = key => data.orders.filter(TABS.find(t => t[0] === key)[2]).length;
let view = 'orders', tab = '', query = '', room = 50;                 // room: how many rows are drawn. The rest are a press away.
const goTo = () => history.replaceState(null, '', '#' + (view === 'orders' ? tab : view));
{ const at = location.hash.slice(1); if (/^(ratings|coupons)$/.test(at)) view = at; else if (TABS.some(t => t[0] === at)) tab = at; }

const chosen = () => {
  const q = plain(query), words = q.split(/\s+/), digits = /^[\d\s()+-]{3,}$/.test(q) ? q.replace(/\D/g, '').replace(/^0+/, '') : '';
  // A search looks through everything, so that nobody has to know first how far an order has come
  if (q) return data.orders.filter(o => words.every(w => o.find.includes(w)) || (digits && o.digits.includes(digits)));
  return data.orders.filter(TABS.find(t => t[0] === tab)[2]);
};

// ---------- Changing an order ----------
const value = (o, key) => { const d = of(o.id).draft[key]; return d === undefined ? o[key] : d; };
const changed = (o, keys) => keys.filter(k => str(value(o, k)) !== o[k]);
const dirty = o => changed(o, Object.keys(of(o.id).draft)).length > 0;
const SENDING = ['courier', 'trackingNumber', 'trackingUrl', 'from', 'to'];
// Only what has changed is sent, so nothing that was changed elsewhere meanwhile is put back
const setOf = (o, keys) => {
  const set = {}, now = changed(o, keys);
  now.forEach(k => { if (k !== 'from' && k !== 'to') set[k] = str(value(o, k)); });
  if (now.includes('from') || now.includes('to')) { const from = value(o, 'from'), to = value(o, 'to'); set.expected = from ? { from, to: to || null } : null; }
  return set;
};
const problem = o => {
  const url = str(value(o, 'trackingUrl')), from = value(o, 'from'), to = value(o, 'to');
  if (url && !https(url)) return ['trackingUrl', 'The tracking link has to start with https://'];
  for (const k of ['from', 'to']) if (value(o, k) && !isDay(value(o, k))) return [k, 'Write the day like this: 2027-01-31.'];      // (only a browser without date fields lets anybody type something else)
  if (to && !from) return ['from', 'Fill in the first day too, or only that one.'];
  if (to && to < from) return ['to', 'The last day can’t be before the first.'];
  return null;
};

const why = (status, d) => (status === 401 ? ['You’ve been signed out, so this isn’t saved. ', link(SIGN_IN, 'Sign in again in another tab'), ', then press it again here.']
  : [status === 0 ? (navigator.onLine === false ? 'You seem to be offline, so this isn’t saved.' : 'There was no answer, so it may or may not have been saved. Press Refresh to see.') : str(d.error) || 'That didn’t work. Please try again.']);

let writes = 0;             // so that an answer that was on its way when something was saved doesn't put the old state back
// place: where on the card it says how it went. done: what to say then. keys: what was typed that is saved now.
const run = async (id, place, body, done, keys = []) => {
  const u = of(id), sent = keys.map(k => [k, u.draft[k]]);
  if (u.busy) return;
  u.busy = place; u.tell = { [place]: { text: ['Saving…'] } }; redraw(id); say('Saving…'); writes++;
  const { status, text } = await ask('/api/admin', { ...body, id }, 40000), d = read(text), ok = status === 200 && d.order, words = ok && typeof done === 'function' ? done(tidyOrder(d.order)) : done;
  u.busy = ''; writes++;
  if (!data) return;
  const li = rows[id], inIt = li && li.contains(document.activeElement);
  if (ok) {
    shown = '';
    sent.forEach(([k, v]) => { if (u.draft[k] === v) delete u.draft[k]; });
    u.ask = ''; if (place === 'hand') u.pick = '';
    data.orders = data.orders.map(o => (o.id === id ? tidyOrder(d.order) : o));
  }
  u.tell = { [place]: ok ? { text: [words] } : { bad: true, text: why(status, d) } };
  say(ok ? words : 'Not saved. ' + u.tell[place].text.map(t => t.textContent || t).join('')); redraw(id, ok && inIt && place === 'hand' && `[data-k="pick ${id}"]`); keep(() => { drawSums(); drawTabs(); tally(); });
};
const save = (o, place, keys, extra, done) => {
  const wrong = keys.includes('trackingUrl') && problem(o);
  if (wrong) { of(o.id).ask = ''; of(o.id).tell = { [place]: { bad: true, text: [wrong[1]], field: wrong[0] } }; redraw(o.id); say(wrong[1]); const f = box.querySelector(`[data-k="${wrong[0]} ${o.id}"]`); if (f) f.focus(); return; }
  run(o.id, place, { action: 'save', set: { ...setOf(o, keys), ...extra } }, done, keys);
};

// ---------- An order, opened ----------
const tell = (o, place) => { const t = of(o.id).tell[place]; return el('p.tell' + (t && t.bad ? '.bad' : ''), null, ...(t ? t.text.map(x => (x.nodeType ? x.cloneNode(true) : x)) : [])); };
// A button that changes something doesn't, yet: it asks first, below itself. A second press in the same moment doesn't count as the answer.
const question = (o, place, text, yes, act) => {
  const u = of(o.id), at = Date.now(), busy = !!u.busy;
  const go = button(busy ? 'Saving…' : yes, () => { if (Date.now() - at > 450) act(); }, 'yes ' + o.id, '.solid'), no = button('Not now', () => { if (u.busy) return; u.ask = u.pick = ''; u.tell = {}; redraw(o.id, back); }, 'no ' + o.id);
  const back = `[data-k="${(place === 'hand' ? 'pick' : place) + ' ' + o.id}"]`;
  if (busy) [go, no].forEach(b => b.setAttribute('aria-disabled', 'true'));
  return el('div.asks', { role: 'group', 'aria-label': yes, tabindex: '-1', 'data-k': 'asks ' + o.id }, el('p', null, ...[].concat(text)), el('div.act', null, go, no, tell(o, place === 'hand' ? 'hand' : 'step')));
};
const asker = (o, what, text, cls) => button(text, () => { const u = of(o.id); if (u.busy) return; u.ask = what; u.tell = {}; redraw(o.id, '.asks'); }, what + ' ' + o.id, cls);
const arrives = o => (!data.mail ? 'Emails aren’t set up, so the customer isn’t told: their page will just say “Delivered”.' : !o.email ? 'There’s no email address on this order, so the customer isn’t told: their page will just say “Delivered”.'
  : o.mailed.delivered ? 'Their page will say “Delivered”. They’ve had the email about it already.' : ['The customer gets an email at ', el('span.any', null, o.email), ' that it has been delivered.']);
const delivered = o => 'Saved. It’s delivered.' + (data.mail && o.email && !o.mailed.delivered ? ' The email hasn’t gone out yet: the shop tries again within a day.' : '');
// The server closes a link that is still open when the order is off, or paid some other way
const ends = o => (o.pay && o.left > 0 ? ', and the payment link stops working' : '');
const QUESTION = {
  link: o => question(o, 'link', [`Razorpay will send ${o.name || 'the customer'} a payment link for ${money(o.left)}`, ...(o.phone ? [', by SMS to ', nb(mobile(o.phone))] : []), ...(o.email ? [o.phone ? ' and by email to ' : ', by email to ', el('span.any', null, o.email)] : []), '.',
    !o.phone && !o.email && ' This order has neither a phone number nor an email address, so you’ll have to pass the link on yourself.'], 'Send the link', () => run(o.id, 'step', { action: 'link' }, 'Done. Razorpay has the link and sends it to the customer.')),
  paid: o => question(o, 'paid', `Only if the ${money(o.left)} came another way, by bank transfer for example: when someone pays by the link, the shop notices by itself. Their page will say “Paid in full”${ends(o)}.`, 'Yes, it’s paid', () => run(o.id, 'step', { action: 'save', set: { status: 'confirmed' } }, 'Saved. It’s ready to send.')),
  sent: o => {
    const gone = [!str(value(o, 'courier')) && 'courier', !str(value(o, 'trackingNumber')) && 'tracking number'].filter(Boolean).join(' or ');
    return question(o, 'sent', `Their page will say “On its way”${gone ? `. You haven’t filled in a ${gone}` : ', with the courier and the tracking number'}. No email goes out for this.`, 'Yes, it’s on its way', () => save(o, 'step', SENDING, { status: 'dispatched' }, 'Saved. It’s on the way.'));
  },
  arrived: o => question(o, 'arrived', arrives(o), 'Yes, it’s delivered', () => run(o.id, 'step', { action: 'save', set: { status: 'delivered' } }, delivered)),
  hand: o => {
    const to = of(o.id).pick, page = (t, more = '') => `Their page will say “${t}”${more}.`;
    const text = {
      pre_ordered: page('You’re pre-booked'), balance_due: o.pay ? 'Their page will show the payment link that is there already.' : 'This doesn’t make a payment link. “Send payment link” does.',
      confirmed: (o.left > 0 && !o.cod ? `This also counts the ${money(o.left)} that is still to pay as paid. ` : '') + page('Paid in full', ends(o)), dispatched: page('On its way'), delivered: arrives(o),
      cancelled: [page('Cancelled', ends(o)), ' This gives no money back. Do that in ', link(RAZORPAY, 'Razorpay', 'rz ' + o.id), '.'], refunded: [page('Refunded', ends(o)), ' This gives no money back by itself. Do that in ', link(RAZORPAY, 'Razorpay', 'rz ' + o.id), /^(pre_ordered|balance_due|confirmed)$/.test(o.status) ? ': a full refund there changes this by itself within a day.' : '.'],
    }[to];
    return question(o, 'hand', text || '', 'Change it', () => run(o.id, 'hand', { action: 'save', set: { status: to } }, to === 'delivered' ? delivered : `Saved. It is now “${LABEL[to]}”.`));
  },
};

// A field for something about an order. What is typed is kept apart from what is saved (draft), so nothing gets lost: not if saving
// fails, nor when the page is brought up to date.
const field = (o, key, name, props = {}, type = 'input') => {
  const u = of(o.id), t = Object.values(u.tell)[0], e = el(type + '.field', { 'data-k': key + ' ' + o.id, autocomplete: 'off', 'aria-invalid': t && t.field === key ? 'true' : null, ...props });
  e.value = value(o, key);
  e.addEventListener('input', () => { u.draft[key] = e.value; e.removeAttribute('aria-invalid'); e.closest('form').dispatchEvent(new Event('typed')); });
  return el('label.entry.' + key, null, el('span', null, name), e);
};
// Fields with a button that saves them, once there is something to save
const form = (o, place, keys, fields, ...more) => {
  const u = of(o.id), b = el('button.btn', { type: 'submit', 'data-k': 'save ' + place + ' ' + o.id }, 'Save'), said = place === 'step' && u.ask === 'sent' ? el('p.tell') : tell(o, place), f = el('form.saves', { novalidate: '' }, ...fields, el('div.act', null, ...more, b, said));
  const ready = () => { if (changed(o, keys).length && !u.busy) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true'); };
  f.addEventListener('typed', () => { ready(); if (!u.busy) { said.textContent = ''; u.tell = {}; } });
  f.addEventListener('submit', e => { e.preventDefault(); if (!u.busy && changed(o, keys).length) save(o, place, keys, {}, 'Saved.'); });
  ready();
  return f;
};
const sending = (o, place, ...more) => form(o, place, SENDING, [el('div.fields', null,
  field(o, 'courier', 'Courier', { maxlength: 80, list: 'couriers' }), field(o, 'trackingNumber', 'Tracking number', { maxlength: 80, spellcheck: 'false' }), field(o, 'trackingUrl', 'Tracking link', { maxlength: 500, type: 'url', placeholder: 'https://' }),
  field(o, 'from', 'Estimated delivery, from', { type: 'date' }), field(o, 'to', 'To (can stay empty)', { type: 'date' }))], ...more);

// What has to be done next: the first thing in an opened order
const step = o => {
  const u = of(o.id), due = days(o), left = money(o.left);
  const s = {
    pre_ordered: { line: 'Pre-booked', text: `${money(o.paid)} is paid. ${left} is due before you send it.`, act: [asker(o, 'link', 'Send payment link', '.solid')] },
    balance_due: o.pay ? { line: 'Waiting for the balance', text: `The customer has a payment link for ${left}. When it’s paid, the shop notices by itself.`, act: [el('div.pair.pay', null, el('span', null, 'Payment link'), ' ', el('b', null, link(o.pay, o.pay.replace(/^https:\/\//, ''), 'pay ' + o.id)), copier(o.pay, 'Payment link', 'copy pay ' + o.id)), asker(o, 'paid', 'Mark as paid')] }
      : { line: 'Balance due', text: `${left} is still to pay, and there’s no payment link yet.`, act: [asker(o, 'link', 'Send payment link', '.solid'), asker(o, 'paid', 'Mark as paid')] },
    confirmed: { line: 'Ready to send', text: (o.cod && o.left > 0 ? `They pay ${left} in cash when it arrives.` : 'Paid in full.') + ' Fill in how it goes, then mark it as dispatched.' },
    dispatched: { line: 'On the way', text: [due ? `Estimated delivery ${due}.` : 'There’s no estimated delivery date yet.', o.cod && o.left > 0 ? ` They pay ${left} in cash.` : ''], act: [asker(o, 'arrived', 'Mark as delivered', '.solid'), https(o.trackingUrl) && away(https(o.trackingUrl), 'Track parcel', 'track ' + o.id)] },
    delivered: { line: 'Delivered', text: 'All done.' },
    cancelled: { line: 'Cancelled', text: 'Money is given back in Razorpay, not here.', act: [away(RAZORPAY, 'Open Razorpay', 'rz1 ' + o.id)] },
    refunded: { line: 'Refunded', text: 'Nothing left to do.' },
    payment_started: { line: 'Not paid', text: 'The payment window was opened, but nothing has been paid. If they still pay, the shop notices by itself.' },
  }[o.status] || { line: o.status, text: '' };
  return el('section.step', null, el('h4.line', { tabindex: '-1' }, s.line), el('p.text', null, ...[].concat(s.text)),
    s.act && el('div.act', null, ...s.act), o.status === 'confirmed' && sending(o, 'step', asker(o, 'sent', 'Mark as dispatched', '.solid')),
    QUESTION[u.ask] && u.ask !== 'hand' && QUESTION[u.ask](o), o.status !== 'confirmed' && (!u.ask || u.ask === 'hand') && tell(o, 'step'));
};

// As it goes on a parcel
const onLabel = o => [o.name, o.address, [o.city, o.pin].filter(Boolean).join(' '), o.state, o.phone && 'Phone: ' + mobile(o.phone)].filter(Boolean).join('\n');
const facts = o => {
  const row = (name, what, note) => el('div', null, el('dt', null, name), el('dd', null, what, note && el('small', null, note))), place = [o.city, [o.state, o.pin].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const mail = (name, at) => el('li', null, el('span', null, name), el('span', null, at ? el('time', null, moment(at)) : 'Not sent'));
  return el('div.facts', null,
    el('section', null, el('h5', null, 'Customer'), el('address', null, el('span', null, o.name || 'No name'),
      o.phone && el('span', null, el('a', { href: 'tel:' + o.phone.replace(/[^\d+]/g, ''), 'data-k': 'tel ' + o.id }, mobile(o.phone))), o.email && el('span', null, el('a', { href: 'mailto:' + encodeURIComponent(o.email).replace(/%40/g, '@'), 'data-k': 'mail ' + o.id }, o.email))),
      el('h5', null, 'Address'), el('address', null, el('span', null, o.address || 'No address'), place && el('span', null, place)), (o.address || place) && copier(onLabel(o), 'Address', 'copy to ' + o.id, 'Copy for the label')),
    el('section', null, el('h5', null, 'Order'), el('p.items', null, o.items || 'Nothing listed'), el('dl', null,
      o.saved > 0 && row('Coupon' + (o.coupon && ' ' + o.coupon), '−' + money(o.saved)), row('Paid', money(o.paid), o.paid > 0 && o.by && 'by ' + o.by), o.left > 0 && row(o.cod ? 'Cash on delivery' : 'Still to pay', money(o.left)), row('Total', money(o.total))),
      o.payment && el('p.ref', null, 'Razorpay ', el('span', null, o.payment), ' ', copier(o.payment, 'Payment number', 'copy rz ' + o.id))),
    el('section', null, el('h5', null, 'History'), el('ul.log', null, ...(o.events.length ? o.events : [{ status: 'payment_started', at: o.at }]).map(e => el('li', null, el('span', null, LABEL[e.status] || str(e.status)), el('time', null, moment(e.at))))),
      el('h5', null, 'Emails'), data.mail || o.mailed.confirmation || o.mailed.delivered ? el('ul.log', null, mail('Order confirmed', o.mailed.confirmation), (o.status === 'delivered' || o.mailed.delivered) && mail('Delivered', o.mailed.delivered)) : el('p.none', null, 'Not set up yet.'),
      o.rating && el('h5', null, 'Their rating'), o.rating && starsOf(o.rating.stars), o.rating && o.rating.comment && el('p.quote', null, o.rating.comment)));
};

const HAND = ['pre_ordered', 'balance_due', 'confirmed', 'dispatched', 'delivered', 'cancelled', 'refunded'];
const edits = o => {
  const u = of(o.id), pick = el('select.field', { 'data-k': 'pick ' + o.id }, el('option', { value: '' }, LABEL[o.status] || o.status), ...HAND.filter(s => s !== o.status).map(s => el('option', { value: s }, LABEL[s])));
  pick.value = u.pick || '';
  pick.addEventListener('change', () => { if (u.busy) { pick.value = u.pick || ''; return; } u.pick = pick.value; u.ask = u.pick && 'hand'; u.tell = {}; redraw(o.id, u.pick && '.asks'); });
  // An order that hasn’t been paid for yet has no delivery, and only a payment can move it on
  const begun = o.status !== 'payment_started';
  return el('div.edits', null,
    begun && o.status !== 'confirmed' && el('section', null, el('h5', null, 'Delivery'), sending(o, 'sending')),
    el('section', null, el('h5', null, 'Private notes'), form(o, 'notes', ['notes'], [field(o, 'notes', 'Only you see these', { rows: 3, maxlength: 2000 }, 'textarea')])),
    begun && el('section', null, el('h5', null, 'Correct the status'), el('label.entry', null, el('span', null, 'If something went differently'), pick), u.ask === 'hand' && u.pick && QUESTION.hand(o), u.ask !== 'hand' && tell(o, 'hand')));
};

// ---------- The list ----------
const rows = {};            // the rows on the page, by order number
const row = o => {
  const u = of(o.id), inside = el('div'), key = 'row ' + o.id, id = 'o-' + o.id;
  const b = el('button', { type: 'button', 'aria-controls': id, 'data-k': key }), li = el('li', { 'data-id': o.id }, el('h3', null, b), el('div.fold', { id, role: 'region', 'aria-label': 'Order ' + o.id }, inside));
  const draw = () => {
    const x = orderOf(o.id) || o, owed = x.left > 0 && !/^(cancelled|refunded|payment_started)$/.test(x.status);
    li.className = `is-${x.status}${/^(cancelled|refunded|payment_started)$/.test(x.status) ? ' off' : ''}${u.open ? ' open' : ''}`; b.setAttribute('aria-expanded', !!u.open); b.textContent = '';
    b.append(el('b', null, x.name || 'No name', x.test && ' ', x.test && el('span.test', null, 'Test'), dirty(x) && !u.open && ' ', dirty(x) && !u.open && el('span.test', null, 'Not saved')), ' ', el('span.id', null, x.id), ' ', el('span.where', null, [x.qty && many(x.qty, 'pad'), x.city].filter(Boolean).join(' · ')), ' ',
      el('time', null, short(x.at)), ' ', el('span.sum', null, money(owed ? x.left : x.total), owed && ' due'), ' ', el('span.state', null, label(x)), el('i', { 'aria-hidden': 'true' }));
    if (u.open) { inside.textContent = ''; inside.append(el('div.order', null, step(x), facts(x), edits(x))); }
  };
  b.addEventListener('click', () => { if (u.open) shut(u); else u.open = true; keep(draw); });
  li.draw = draw; draw();
  return li;
};
// to: what in it gets the keyboard next, if not what had it
const redraw = (id, to) => {
  const li = rows[id]; if (!li || !li.isConnected) return;
  const had = li.contains(document.activeElement);
  keep(li.draw, () => had && li.querySelector('.line'));
  const next = to && li.querySelector(to); if (next) next.focus({ preventScroll: true });
};

const sums = el('div.sums'), tabs = el('div.tabs', { role: 'group', 'aria-label': 'Which orders' }), rowsBox = el('div.history'), stale = el('p.told.stale', { role: 'status', hidden: '' });
const drawSums = () => {
  const go = (key, name, note) => { const n = count(key), b = el('button', { type: 'button', 'data-k': 'sum ' + key }, el('b', null, n), ' ', el('span', null, name), note && ' ', note && el('small', null, note)); b.addEventListener('click', () => choose(key, true)); return b; };
  const real = data.orders.filter(ours), sum = (key, test) => real.filter(test).reduce((n, o) => n + o[key], 0), p = data.prebook;
  sums.textContent = '';
  sums.append(go('waiting', 'To be paid', money(sum('left', is('pre_ordered', 'balance_due')))), go('ready', 'Ready to send'), go('away', 'On the way'), go('done', 'Delivered'));
  if (p) sums.append(el('div', null, el('b', null, p.left == null ? '?' : Math.max(0, num(p.limit) - num(p.left))), ' ', el('span', null, 'Pre-booked'), ' ', el('small', null, p.left == null ? 'Razorpay isn’t answering' : `of ${num(p.limit)} pads`)));
  sums.append(el('div.wide', null, el('b', null, money(sum('paid', o => !/^(payment_started|cancelled|refunded)$/.test(o.status)))), ' ', el('span', null, 'Paid in all'), ' ', el('small', null, data.test ? 'test money' : 'cancelled left out')));
};
const drawTabs = () => {
  const along = tabs.scrollLeft; let on = null;
  tabs.textContent = '';
  TABS.forEach(([key, name]) => {
    const n = count(key); if (!n && /^(unpaid|test)$/.test(key) && tab !== key) return;
    const b = el('button' + (/^(unpaid|test)$/.test(key) ? '.apart' : ''), { type: 'button', 'aria-pressed': String(!query && tab === key), 'data-k': 'tab ' + key }, name, ' ', el('small', null, n));
    b.addEventListener('click', () => choose(key)); tabs.append(b); if (!query && tab === key) on = b;
  });
  tabs.scrollLeft = along;
  // On a phone they are wider than the screen: the chosen one is moved into sight
  if (on && (on.offsetLeft < along || on.offsetLeft + on.offsetWidth > along + tabs.clientWidth)) tabs.scrollLeft = on.offsetLeft - (tabs.clientWidth - on.offsetWidth) / 2;
};
// Closing an order forgets its questions, but not what is typed
const shut = u => { u.open = false; if (!u.busy) Object.assign(u, { ask: '', pick: '', tell: {} }); };
const shutAll = () => Object.keys(ui).forEach(id => shut(ui[id]));
// Orders that are open stay in sight, even if they have moved on and belong in another tab now
const total = el('p'), tally = () => { const n = chosen().length; total.textContent = many(n, 'order') + (query ? ' found, in everything' : ''); };
const drawList = () => {
  tally();
  const all = chosen(), here = new Set(all), shown = data.orders.filter(o => here.has(o) || of(o.id).open), some = shown.slice(0, room);
  Object.keys(rows).forEach(id => delete rows[id]);
  rowsBox.textContent = '';
  rowsBox.append(el('div.over', null, total, all.length > 0 && tiny('Download as spreadsheet', () => download(chosen()), 'csv')));
  if (!shown.length) { rowsBox.append(el('p.none', null, query ? 'Nobody by that name, phone number, order number or email.' : data.orders.length ? 'Nothing here at the moment.' : 'Orders will be listed here as they come in.')); return; }
  rowsBox.append(el('ul', null, ...some.map(o => (rows[o.id] = row(o)))));
  if (shown.length > some.length) {
    const more = button(`Show ${Math.min(50, shown.length - some.length)} more`, () => {
      const at = room; room += 50; const ul = rowsBox.querySelector('ul'), next = shown.slice(at, room).map(o => (rows[o.id] = row(orderOf(o.id) || o)));
      ul.append(...next); next[0].querySelector('button').focus({ preventScroll: true });
      if (shown.length > room) more.textContent = `Show ${Math.min(50, shown.length - room)} more`; else more.remove();
    }, 'more');
    rowsBox.append(more);
  }
};
const choose = (key, far) => {
  tab = key; query = ''; search.value = ''; room = 50; shutAll();
  if (view !== 'orders') { view = 'orders'; keep(drawView); } else keep(() => { drawTabs(); drawList(); });
  // From the numbers at the top of a small phone, the list is out of sight
  if (far && tabs.getBoundingClientRect().bottom > innerHeight * .8) scrollBy({ top: views.getBoundingClientRect().top - 90, behavior: still ? 'auto' : 'smooth' });
  goTo(); say(`${TABS.find(t => t[0] === key)[1]}: ${many(count(key), 'order')}.`);
};
const search = el('input.field', { type: 'search', placeholder: 'Name, phone, order or email', 'aria-label': 'Search all orders by name, phone, order number or email', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search', 'data-k': 'search' });
let late = 0;
search.addEventListener('input', () => { clearTimeout(late); late = setTimeout(() => { query = search.value.trim(); room = 50; shutAll(); drawTabs(); drawList(); say(`${many(chosen().length, 'order')}.`); }, 120); });

// ---------- As a spreadsheet ----------
// Made here, from what is listed. Excel would run a cell that starts with one of = + - @ as a formula, and a customer types their own name: those
// get an apostrophe first. So do long numbers and ones that start with 0, which it would otherwise change.
const cell = v => { const t = str(v), s = typeof v === 'string' && /^([=+\-@＝＋－＠\t\r]|(0\d+|\d{12,})$)/.test(t) ? "'" + t : t; return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const COLUMNS = [
  ['Order', o => o.id], ['Ordered', o => moment(o.at)], ['Status', o => LABEL[o.status] || o.status], ['Name', o => o.name], ['Phone', o => o.phone.replace(/^\+91(?=\d{10}$)/, '')], ['Email', o => o.email], ['Address', o => o.address], ['City', o => o.city], ['State', o => o.state], ['PIN', o => o.pin],
  ['Items', o => o.items], ['Pads', o => o.qty], ['Total (₹)', o => o.total / 100], ['Paid (₹)', o => o.paid / 100], ['Still to pay (₹)', o => o.left / 100], ['Coupon', o => o.coupon], ['Coupon took off (₹)', o => o.saved / 100], ['Paid by', o => o.by], ['Razorpay payment', o => o.payment],
  ['Courier', o => o.courier], ['Tracking number', o => o.trackingNumber], ['Tracking link', o => o.trackingUrl], ['Estimated from', o => o.from], ['Estimated to', o => o.to], ['Stars', o => (o.rating ? o.rating.stars : '')], ['Comment', o => (o.rating ? o.rating.comment : '')], ['Private notes', o => o.notes], ['Test order', o => (o.test ? 'Test' : '')],
];
const csv = all => '\ufeff' + [COLUMNS.map(c => cell(c[0])), ...all.map(o => COLUMNS.map(c => cell(c[1](o))))].map(r => r.join()).join('\r\n') + '\r\n';
const download = all => {
  const url = URL.createObjectURL(new Blob([csv(all)], { type: 'text/csv;charset=utf-8' })), today = new Date(Date.now() + 198e5).toISOString().slice(0, 10);
  const a = el('a', { href: url, download: `glyce-orders-${today}-${query ? 'search' : tab}.csv` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 20000); say(`${many(all.length, 'order')} downloaded.`);
};

// ---------- Ratings ----------
const ratings = () => {
  const real = data.ratings.filter(r => { const o = orderOf(r.id); return !o || ours(o); }), mean = real.reduce((n, r) => n + r.stars, 0) / real.length;
  if (!data.ratings.length) return el('p.none', null, 'Nobody has rated an order yet.');
  return el('div.said', null, real.length > 0 && el('p.mean', null, el('b', null, mean.toFixed(1)), ' ', el('span', null, `out of 5, from ${many(real.length, 'rating')}`)), el('ul', null, ...data.ratings.map(r => {
    const o = orderOf(r.id), b = tiny(r.id, () => {
      query = search.value = r.id; room = 50; view = 'orders'; shutAll(); of(r.id).open = true; drawView(); goTo();
      const li = rows[r.id]; if (li) { li.scrollIntoView(); li.querySelector('button').focus({ preventScroll: true }); }
    }, 'rated ' + r.id, 'Open order ' + r.id);
    return el('li', null, starsOf(r.stars), el('div', null, r.comment && el('p.quote', null, r.comment), el('p.by', null, [r.name || 'No name', day(r.at)].filter(Boolean).join(' · '), o && !ours(o) && el('span.test', null, 'Test'))), o && b);
  })));
};

// ---------- Coupons ----------
const EMPTY = { code: '', off: '', ends: '', max: '', note: '' }, fill = { ...EMPTY }, cu = { tell: null, busy: '', ask: null };      // the new one, as far as it is typed
const saveCoupon = async (c, place, done) => {
  if (cu.busy) return;
  cu.busy = place; cu.tell = { place, text: ['Saving…'] }; keep(drawView); say('Saving…'); writes++;
  const { status, text } = await ask('/api/admin', { action: 'coupon', ...c }, 30000), d = read(text), ok = status === 200 && Array.isArray(d.coupons);
  cu.busy = ''; writes++;
  if (!data) return;
  if (ok) { shown = ''; data.coupons = tidyCoupons(d.coupons); cu.ask = null; if (place === 'new') Object.assign(fill, EMPTY); }
  cu.tell = { place, bad: !ok, text: ok ? [done] : why(status, d) }; say(ok ? done : 'Not saved. ' + cu.tell.text.map(t => t.textContent || t).join(''));
  if (view === 'coupons') keep(drawView);
};
const typedCoupon = () => {
  const code = fill.code.replace(/\s+/g, '').toUpperCase(), m = /^₹?\s*(\d[\d,]*)(?:\.(\d{1,2}))?$/.exec(fill.off.trim()), off = m ? m[1].replace(/,/g, '') * 100 + +(m[2] || '').padEnd(2, '0') : 0, max = fill.max.trim(), endsAt = fill.ends ? new Date(fill.ends + 'T23:59:59+05:30') : null;
  if (!/^[A-Z0-9-]{2,20}$/.test(code)) return { field: 'code', wrong: 'A code has 2 to 20 letters, digits or hyphens.' };
  if (off < 100) return { field: 'off', wrong: 'Enter how many rupees it takes off.' };
  if (endsAt && isNaN(endsAt)) return { field: 'ends', wrong: 'Write the day like this: 2027-01-31.' };
  if (endsAt && endsAt < Date.now()) return { field: 'ends', wrong: 'That day has already passed.' };
  if (max && !/^[1-9]\d{0,5}$/.test(max)) return { field: 'max', wrong: 'Enter a whole number, or leave it empty.' };
  return { c: { code, off, active: true, endsAt: endsAt && endsAt.toISOString(), maxUses: max ? +max : null, note: fill.note.trim() } };
};
const said = place => { const t = cu.tell && cu.tell.place === place ? cu.tell : null; return el('p.tell' + (t && t.bad ? '.bad' : ''), null, ...(t ? t.text : [])); };
const coupons = () => {
  const typed = (key, name, props) => {
    const e = el('input.field', { 'data-k': 'new ' + key, autocomplete: 'off', 'aria-invalid': cu.tell && cu.tell.field === key ? 'true' : null, ...props }); e.value = fill[key];
    e.addEventListener('input', () => { fill[key] = e.value; e.removeAttribute('aria-invalid'); }); return el('label.entry', null, el('span', null, name), e);
  };
  const add = el('button.btn.solid', { type: 'submit', 'data-k': 'new add', 'aria-disabled': cu.busy ? 'true' : null }, 'Add coupon'), f = el('form.adding', { novalidate: '' }, el('h2', null, 'Add a coupon'), el('div.fields', null,
    typed('code', 'Code', { maxlength: 24, autocapitalize: 'characters', spellcheck: 'false' }), typed('off', 'Takes off the order (₹)', { inputmode: 'decimal', maxlength: 12 }), typed('ends', 'Last day (optional)', { type: 'date' }), typed('max', 'For how many orders (optional)', { inputmode: 'numeric', maxlength: 6 }), typed('note', 'Note for yourself (optional)', { maxlength: 200 })),
  !cu.ask && el('div.act', null, add, said('new')));
  if (cu.ask) {
    const { c, was, at } = cu.ask, go = button(cu.busy ? 'Saving…' : 'Change it', () => { if (Date.now() - at > 450) saveCoupon(c, 'new', `Saved. ${c.code} takes ${money(c.off)} off.`); }, 'new yes', '.solid'), no = button('Not now', () => { cu.ask = null; cu.tell = null; keep(drawView, () => box.querySelector('[data-k="new add"]')); }, 'new no');
    if (cu.busy) [go, no].forEach(b => b.setAttribute('aria-disabled', 'true'));
    f.append(el('div.asks', { role: 'group', tabindex: '-1', 'aria-label': 'Change the coupon', 'data-k': 'new asks' }, el('p', null, `There is a coupon ${c.code} already, which takes ${money(was.off)} off. Change it to what you’ve typed here, and switch it on?`), el('div.act', null, go, no, said('new'))));
  }
  f.addEventListener('submit', e => {
    e.preventDefault(); if (cu.busy) return;
    const { c, wrong, field: at } = typedCoupon(), was = c && data.coupons.find(x => x.code === c.code);
    if (wrong) { cu.tell = { place: 'new', bad: true, text: [wrong], field: at }; drawView(); say(wrong); box.querySelector(`[data-k="new ${at}"]`).focus(); return; }
    if (was) { cu.ask = { c, was, at: Date.now() }; cu.tell = null; drawView(); box.querySelector('.asks').focus({ preventScroll: true }); return; }
    saveCoupon(c, 'new', `Saved. ${c.code} takes ${money(c.off)} off.`);
  });
  return el('div', null, data.coupons.length ? el('ul.codes', null, ...data.coupons.map(c => {
    const over = c.endsAt && Date.parse(c.endsAt) < Date.now(), gone = c.maxUses != null && c.used >= c.maxUses;
    const s = el('button.switch', { type: 'button', role: 'switch', 'aria-checked': String(c.active), 'aria-label': c.code, 'aria-disabled': cu.busy ? 'true' : null, 'data-k': 'switch ' + c.code }, el('i', { 'aria-hidden': 'true' }), el('span', { 'aria-hidden': 'true' }, c.active ? 'On' : 'Off'));
    s.addEventListener('click', () => saveCoupon({ code: c.code, off: c.off, active: !c.active, endsAt: c.endsAt, maxUses: c.maxUses, note: c.note }, c.code, `Saved. ${c.code} is ${c.active ? 'off' : 'on'}.`));
    return el('li' + (c.active && !over && !gone ? '' : '.off'), null, el('b', null, c.code), el('span.less', null, money(c.off) + ' off'), el('span', null, c.maxUses == null ? `Used ${c.used} time${c.used === 1 ? '' : 's'}` : `Used ${c.used} of ${c.maxUses} times`),
      el('span', null, c.endsAt ? (over ? 'Ended ' : 'Until ') + day(c.endsAt) : 'No end date'), s, c.note && el('p.quote', null, c.note), said(c.code));
  })) : el('p.none', null, 'There are no coupons yet.'), f);
};

// ---------- The whole page ----------
const views = el('nav.views', { 'aria-label': 'Orders, ratings and coupons' }), part = el('div.part');
const drawView = () => {
  views.textContent = ''; part.textContent = '';
  [['orders', 'Orders'], ['ratings', 'Ratings'], ['coupons', 'Coupons']].forEach(([key, name]) => {
    const b = el('button', { type: 'button', 'aria-pressed': String(view === key), 'data-k': 'view ' + key }, name);
    b.addEventListener('click', () => { if (view === key) return; view = key; keep(drawView); goTo(); }); views.append(b);
  });
  if (view === 'orders') { part.append(search, tabs, rowsBox); drawTabs(); drawList(); } else part.append(view === 'ratings' ? ratings() : coupons());
};
const mine = () => {
  const oops = el('p.oops', { role: 'alert' });
  return el('section.mine', { 'aria-label': 'Your account' }, el('div', null, data.name && pair('Signed in as', data.name), pair('Email', data.email), button('Sign out', e => signOut(e.currentTarget, oops), 'out')), oops);
};
// The first tab with something to do in it, unless one was chosen. People who only got as far as the payment window count when there is nobody else.
const start = () => { if (!tab) tab = ['ready', 'waiting', 'away', 'done', 'all', 'unpaid'].find(count) || 'all'; };
const parts = () => {
  start(); drawSums(); drawView();
  const known = el('datalist', { id: 'couriers' }, ...[...new Set(data.orders.map(o => o.courier).filter(Boolean))].slice(0, 20).map(c => el('option', { value: c })));
  return [data.test && el('p.told.trial', null, 'These are test orders: the shop is using Razorpay’s test keys. Nobody has paid real money, and nothing has to be sent.'), sums, el('div', null, views, part, known), mine()].filter(Boolean);
};
const put = (all, quiet) => {
  box.textContent = ''; box.className = quiet || still ? '' : 'come'; box.removeAttribute('aria-busy');
  all.forEach((p, i) => p.style.setProperty('--i', i)); box.append(...all);
};

// Everything that isn't the shop itself: signed out, not the owner, not set up, trouble
const picture = () => el('div.pimg', { 'aria-hidden': 'true' }, el('picture', null, el('source', { type: 'image/webp', srcset: '/assets/images/liquid-noir-pad.webp' }), el('img', { src: '/assets/images/liquid-noir.jpg', alt: '', decoding: 'async' })));
const card = (name, line, text, told, ...act) => { data = null; fresh.hidden = true; hello.textContent = 'For the owner'; return put([el('section.order.' + name, { 'aria-labelledby': 'line' }, el('div.news', null, el('div.words', null, el('h2.line', { id: 'line' }, line), el('p.text', null, ...[].concat(text)), told && el('p.told', null, told), act.length > 0 && el('div.act', null, ...act)), picture()))]); };
const retry = () => button('Try again', () => load(true), 'again', '.solid');
const out = why => { forget(); card('guest', 'Sign in', 'For the shop’s owner. Use the Google account that the shop knows as yours.', why, google()); say(why || 'You are not signed in.'); };
const stranger = email => {
  forget(); const oops = el('p.oops', { role: 'alert' });
  card('guest', 'Not your page', ['You’re signed in as ', el('b.any', null, email || 'someone else'), ', and that isn’t the shop’s owner. Sign out, then sign in with the right address.'], '', button('Sign out', e => signOut(e.currentTarget, oops), 'out', '.solid'));
  box.querySelector('.words').append(oops); say('You are signed in, but not as the owner.');
};
const forget = () => { data = null; shown = ''; query = search.value = ''; [sums, tabs, rowsBox, part].forEach(e => { e.textContent = ''; }); Object.keys(ui).forEach(k => delete ui[k]); Object.keys(rows).forEach(k => delete rows[k]); Object.assign(fill, EMPTY); };

// While it loads: the page itself with example orders, and a bar in place of each word
const wait = () => {
  const like = (status, i) => ({ id: 'GLY-PRE-000000-000' + i, status, createdAt: Date.now(), name: 'Name Surname', city: 'City', quantity: 1, total: 249900, paid: 19900, balance: 230000 }), at = tab;
  data = tidy({ owner: { name: 'Name Surname', email: 'name@example.com' }, orders: Array.from({ length: 8 }, (_, i) => like('pre_ordered', i)), ratings: [], coupons: [], prebook: { left: 20, limit: 50 } });
  if (view === 'orders') tab = tab || 'waiting';
  const ghost = el('div.ghost', { 'aria-hidden': 'true' }, ...parts().map(p => p.cloneNode(true))), words = document.createTreeWalker(ghost, NodeFilter.SHOW_TEXT), texts = [];
  ghost.inert = true; data = null; tab = at;
  while (words.nextNode()) if (words.currentNode.data.trim()) texts.push(words.currentNode);
  texts.forEach(t => { const s = el('s'); t.replaceWith(s); s.append(t); });
  ghost.querySelectorAll('a,button,input').forEach(b => b.setAttribute('tabindex', '-1')); ghost.querySelectorAll('[id]').forEach(b => b.removeAttribute('id')); ghost.querySelectorAll('[placeholder]').forEach(b => b.removeAttribute('placeholder'));
  forget(); box.textContent = ''; box.className = ''; box.append(ghost); box.setAttribute('aria-busy', 'true');
};

// ---------- Asking the server ----------
const TOLD = { cancelled: 'You cancelled signing in. You can try again whenever you like.', failed: 'Signing in didn’t work. Please try again.', off: 'Signing in isn’t set up yet.' };
const asked = new URLSearchParams(location.search);
let told = TOLD[asked.get('signin')] || '';
if (asked.has('signin')) { asked.delete('signin'); history.replaceState(null, '', location.pathname + (asked.toString() && '?' + asked) + location.hash); }

let turn = 0, shown = '', since = 0;         // which request counts, what it said, and when
const ask = async (url, body, ms = 25000) => {
  const stop = window.AbortController && new AbortController(), t = stop && setTimeout(() => stop.abort(), ms);
  try { const r = await fetch(url, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) }, cache: 'no-store', signal: stop ? stop.signal : undefined }); return { status: r.status, text: await r.text() }; }
  catch (e) { return { status: 0, text: '' }; } finally { clearTimeout(t); }
};
const read = text => { try { return JSON.parse(text) || {}; } catch (e) { return {}; } };
const unsaved = () => !!data && (data.orders.some(dirty) || Object.values(fill).some(Boolean));

// again: asked for with a button, so the keyboard goes back to the top. quiet: what is there stays until there is something new.
const load = async (again, quiet) => {
  const n = ++turn, w = writes, had = !!data;
  if (!quiet) { wait(); say('Loading the orders.'); if (again) title.focus({ preventScroll: true }); }
  const { status, text } = await ask('/api/admin'), d = read(text);
  if (n !== turn) return true;
  if (quiet && w !== writes) return load(false, true);            // something was saved meanwhile
  if (status === 200 && Array.isArray(d.orders)) {
    since = Date.now(); told = ''; stale.hidden = true; fresh.hidden = false;
    if (text === shown) return true;
    data = tidy(d); shown = text; hello.textContent = data.name ? 'Hello, ' + data.name.split(/\s+/)[0] : 'Hello';
    if (had) keep(() => put(parts(), true)); else { put(parts()); drawTabs(); }
    say(!had ? `${many(count('ready'), 'order')} ready to send, ${count('waiting')} waiting for the balance.` : 'Up to date.');
    return true;
  }
  if (quiet && !had && status !== 403) return false;              // signed out, and it says so already
  const offline = status === 0 && navigator.onLine === false;
  if (quiet && had && ((status !== 401 && status !== 403) || unsaved())) {       // (a page that is already there is worth more than an error)
    stale.textContent = ''; stale.hidden = false; if (!stale.isConnected) box.prepend(stale);
    stale.append(...(status === 401 ? ['You’ve been signed out. ', link(SIGN_IN, 'Sign in again in another tab'), ' to save what you’ve typed here.'] : status === 403 ? [str(d.error)] : [`This is how things stood at ${dates({ hour: '2-digit', minute: '2-digit' })(since)}. ${offline ? 'You seem to be offline.' : 'The shop didn’t answer just now.'}`]));
    return;
  }
  since = status === 401 || status === 403 ? Date.now() : 0;
  if (status === 401) return out(had ? 'You’ve been signed out. Please sign in again.' : told);
  if (status === 403) return stranger(str(d.email));
  forget();
  if (status === 503) card('sorry', 'Not set up yet', str(d.error) || 'This page isn’t set up yet: docs/ORDERS.md says how.', '', retry());
  else card('sorry', 'That didn’t load', offline ? 'You seem to be offline. Check your connection, then try again.' : (status >= 500 && str(d.error)) || 'The orders didn’t come. They’re safe. Please try again in a moment.', '', retry());
  say(box.querySelector('.text').textContent);
};
const signOut = async (b, oops) => {
  if (unsaved() && !confirm('Something you typed isn’t saved yet. Sign out all the same?')) return;
  b.disabled = true; oops.textContent = '';
  const { status } = await ask('/api/auth/signout', {});
  if (status !== 200) { b.disabled = false; oops.textContent = 'You’re still signed in: that didn’t go through. Please try again.'; return; }
  turn++; since = 0; out('You’re signed out.'); jump(0); title.focus({ preventScroll: true });
};

fresh.addEventListener('click', async () => {
  if (fresh.getAttribute('aria-disabled')) return;
  fresh.setAttribute('aria-disabled', 'true'); fresh.textContent = 'Refreshing…';
  const ok = await load(false, true);
  fresh.removeAttribute('aria-disabled'); fresh.textContent = ok ? 'Up to date' : 'No answer';
  setTimeout(() => { if (!fresh.getAttribute('aria-disabled')) fresh.textContent = 'Refresh'; }, 1800);
});
load();
// Back on this page after more than a minute away: look again
const look = () => { if (!document.hidden && since && Date.now() - since > 6e4) load(false, true); };
document.addEventListener('visibilitychange', look);
addEventListener('pageshow', e => { if (e.persisted) look(); });
addEventListener('beforeunload', e => { if (unsaved()) { e.preventDefault(); e.returnValue = ''; } });
})();
