// GLYCE "Your orders" (/account/): what a signed-in customer has ordered and where it is. No dependencies.
// The server says who is signed in and what they ordered (GET /api/me/orders); this file only shows it. Everything it sends is put on
// the page as text, never as HTML, and its links are followed only if they are https.
(() => {
'use strict';
const $ = s => document.querySelector(s);
const html = document.documentElement, box = $('#orders'), hello = $('#hello'), title = $('#title');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const jump = 'scrollBehavior' in html.style ? y => scrollTo({ left: 0, top: y, behavior: 'instant' }) : y => scrollTo(0, y);

// ---------- Building the page ----------
// el('p.big', { id: 'x' }, 'text', child): anything that isn't an element goes in as text; null, false and '' are left out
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
const TICK = [['M20 1.5a18.5 18.5 0 1 1 0 37 18.5 18.5 0 0 1 0-37z'], ['M12.5 20.5l5.2 5.2 10-11']];
const STAR = ['M12 2.9l2.56 6.48 6.95.43-5.37 4.44 1.74 6.74L12 17.25 6.12 20.99l1.74-6.74-5.37-4.44 6.95-.43z'];
// Google's own G, in its own colours, as its rules for sign-in buttons ask
const G = [
  ['M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z', '#EA4335'],
  ['M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z', '#4285F4'],
  ['M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z', '#FBBC05'],
  ['M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z', '#34A853'],
];

const str = v => (v == null ? '' : String(v).trim()), num = v => (Number.isFinite(+v) ? +v : 0);
const money = paise => { const n = paise % 100 ? 2 : 0; return '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: n, maximumFractionDigits: n }); };
// Dates are the shop's: India's, wherever the page is opened
const day = (at, year) => {
  const d = new Date(at); if (!at || isNaN(d)) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: year ? 'numeric' : undefined, timeZone: 'Asia/Kolkata' });
};
// "2 to 6 January": as dayRange in liquid-noir/assets/js/store/delivery.js, which is a module and brings the whole catalogue along
const days = w => {
  const at = d => (/^\d{4}-\d\d-\d\d$/.test(d) ? day(d + 'T12:00:00Z') : ''), from = w && at(w.from), to = from && at(w.to);
  return !from || !to || to === from ? from || '' : `${w.from.slice(0, 7) === w.to.slice(0, 7) ? +w.from.slice(8) : from} to ${to}`;
};
const mobile = v => (/^\d{10}$/.test(v) ? `+91 ${v.slice(0, 5)} ${v.slice(5)}` : v);
const https = v => { try { const u = new URL(str(v)); return u.protocol === 'https:' ? u.href : ''; } catch (e) { return ''; } };
const nb = t => el('span.nb', null, t);     // kept on one line: a phone number, a date
const say = t => { $('#say').textContent = t; };

const pair = (label, ...value) => el('p.pair', null, el('span', null, label), ' ', el('b', null, ...value));
const button = (text, act, key) => { const b = el('button.btn', { type: 'button', 'data-k': key }, text); b.addEventListener('click', () => act(b)); return b; };
// A link to another site, in a new tab that knows nothing about this one
const away = (href, text, key, solid = '.solid') => el('a.btn.go' + solid, { href, target: '_blank', rel: 'noopener noreferrer', 'data-k': key }, text, ' ', el('i', { 'aria-hidden': 'true' }, '→'), el('span.sr', null, ' (opens in a new tab)'));

const copy = async text => {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* an older browser, or one that won't: the old way */ }
  const t = el('textarea', { readonly: '', 'aria-hidden': 'true', style: 'position:fixed;top:0;left:0;opacity:0;font-size:16px' }), was = document.activeElement;
  t.value = text; document.body.append(t); t.select(); t.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* no */ }
  t.remove(); if (was && was.focus) was.focus({ preventScroll: true });
  return ok;
};
const copier = (b, text, what) => {
  const label = b.textContent; let late = 0;
  b.addEventListener('click', async () => {
    const ok = await copy(text);
    b.textContent = ok ? 'Copied' : 'Couldn’t copy'; say(ok ? what + ' copied.' : 'That could not be copied.');
    clearTimeout(late); late = setTimeout(() => { b.textContent = label; }, 2000);
  });
  return b;
};

// The top half of an order, and the whole of every other message: a line, what it means, what to do, and the pad
const picture = () => el('picture', null, el('source', { type: 'image/webp', srcset: '/assets/images/liquid-noir-pad.webp' }), el('img', { src: '/assets/images/liquid-noir.jpg', alt: '', loading: 'lazy', decoding: 'async' }));
const news = ({ head = 'h2', line, id, tick, text, more, act, pad = true }) => el('div.news', null,
  el('div.words', null,
    el(head + '.line', { id }, tick && svg('tick', 40, ...TICK), line),
    text && el('p.text', null, ...[].concat(text)), more,
    act && act.length > 0 && el('div.act', null, ...act)),
  pad && el('div.pimg', { 'aria-hidden': 'true' }, picture()));

// ---------- One order ----------
const PAID_BY = { upi: 'UPI', card: 'card', netbanking: 'net banking', wallet: 'wallet', emi: 'EMI', paylater: 'pay later' };
const LABEL = { pre_ordered: 'Pre-ordered', balance_due: 'Balance due', confirmed: 'Paid in full', dispatched: 'Dispatched', delivered: 'Delivered', cancelled: 'Cancelled', refunded: 'Refunded' };
const label = o => (o.status === 'confirmed' && o.cod ? 'Order placed' : LABEL[o.status] || 'Received');

// What the server sent, with nothing missing
const gave = r => (r && r.stars >= 1 ? { stars: Math.min(5, Math.round(r.stars)), comment: str(r.comment) } : null);
const tidy = raw => {
  const to = raw.deliverTo || {}, o = {
    id: str(raw.id), status: str(raw.status), at: raw.createdAt, pre: !!raw.preorder && raw.paymentMethod !== 'cod', test: !!raw.test, cod: raw.paymentMethod === 'cod', by: PAID_BY[raw.paymentMethod] || '',
    // ("1 × Glyce Edge 2.0, Liquid Noir": the number is shown on its own)
    items: (Array.isArray(raw.items) ? raw.items : []).map(i => ({ text: str(i && i.text).replace(/^\d+\s*[×x]\s*/, ''), qty: num(i && i.qty) || 1 })).filter(i => i.text),
    total: num(raw.total), paid: num(raw.paid), left: num(raw.balance), coupon: str(raw.coupon), saved: num(raw.discount), launch: str(raw.dispatchBy), due: days(raw.expected), rating: gave(raw.rating), rate: raw.canRate === true,
    to: { name: str(to.name), phone: mobile(str(to.phone)), email: str(to.email), address: str(to.address), city: str(to.city), state: str(to.state), pin: str(to.pin) },
    courier: str(raw.courier), number: str(raw.trackingNumber), track: https(raw.trackingUrl), pay: https(raw.balanceLink),
    events: (Array.isArray(raw.events) ? raw.events : []).filter(e => e && e.at),
  };
  o.off = o.status === 'cancelled' || o.status === 'refunded';
  // The owner moves an order on by its status, so from "Paid in full" on, nothing is owed, whatever the amounts next to it still say
  if (!o.cod && /^(confirmed|dispatched|delivered)$/.test(o.status)) { o.paid = o.total; o.left = 0; }
  if (o.status === 'balance_due' && !o.left) o.left = Math.max(0, o.total - o.paid);
  return o;
};

// What it says about itself
const story = o => {
  const rest = money(o.left), phone = o.to.phone ? nb(o.to.phone) : 'your mobile number', cash = o.cod && o.left > 0 ? ` You pay ${rest} in cash when it arrives.` : '';
  const when = o.events.filter(e => e.status === o.status).map(e => day(e.at, true)).pop(), on = when ? [' on ', nb(when)] : [];
  switch (o.status) {
    case 'pre_ordered': return { line: 'You’re pre-booked', tick: true, text: [`Thank you. We’ve got your pre-order${o.paid ? ' and your ' + money(o.paid) : ''}.`, ...(o.left ? [' Before we dispatch it, we’ll send a payment link to ', phone, ` for the remaining ${rest}.`] : [])] };
    case 'balance_due': return { line: 'Balance due', text: [`The remaining ${rest} is due before we dispatch your order.`, ...(o.pay ? [] : [' We’ll send a payment link to ', phone, '.'])] };
    case 'confirmed': return { line: label(o), tick: true, text: 'Thank you. ' + (o.cod ? 'We’ve got your order.' + cash : (o.pre ? 'There’s nothing left to pay' : 'We’ve got your order') + ', and the next step is dispatch.') };
    case 'dispatched': return { line: 'On its way', text: 'Your order has left us and is on its way to you.' + cash };
    case 'delivered': return { line: 'Delivered', tick: true, text: 'Your order has arrived. Enjoy the glide.' };
    case 'cancelled': return { line: 'Cancelled', text: ['This order was cancelled', ...on, '.'] };
    case 'refunded': return { line: 'Refunded', text: ['This order was refunded', ...on, '.'] };
    default: return { line: 'Order received', text: '' };
  }
};

// Where it is. A step's date is the day the order got there; if the owner took it back a step, later dates no longer count.
const track = o => {
  const steps = o.pre ? [['pre_ordered', 'Pre-ordered'], ['confirmed', 'Balance paid']] : [['confirmed', o.cod || o.status !== 'confirmed' && !o.paid ? 'Order placed' : 'Paid in full']];
  steps.push(['dispatched', 'Dispatched'], ['delivered', 'Delivered']);
  const place = s => Math.max(steps.findIndex(x => x[0] === s), /^(pre_ordered|balance_due)$/.test(s) ? 0 : -1), now = place(o.status);
  if (now < 0) return null;
  const dates = [o.at];
  o.events.forEach(e => { const i = place(e.status); if (i < 0) return; dates.length = Math.min(dates.length, i + 1); if (!dates[i]) dates[i] = e.at; });
  return el('ol.track', { 'aria-label': 'Progress', style: '--n:' + steps.length }, ...steps.map(([, name], i) => {
    const at = i <= now && day(dates[i]), due = o.launch && name === 'Dispatched' && i > now;
    return el('li' + (i <= now ? '.done' : '') + (i === now ? '.now' : ''), { 'aria-current': i === now ? 'step' : null, style: '--i:' + i },
      i < steps.length - 1 && el('i', { 'aria-hidden': 'true' }), el('b', null, name), el('span.sr', null, i <= now ? ', done' : ', still to come'),
      at ? el('time', { datetime: new Date(dates[i]).toISOString() }, at) : due ? el('small', null, 'By ' + o.launch) : null);
  }));
};

const facts = o => {
  const row = (name, value, note) => el('div', null, el('dt', null, name), el('dd', null, value, note && el('small', null, note)));
  const coupon = o.saved > 0 && row('Coupon' + (o.coupon && ' ' + o.coupon), '−' + money(o.saved));
  const paid = o.paid > 0 && row('Paid', money(o.paid), !o.cod && o.by && (!o.pre || o.left > 0) && 'by ' + o.by);
  const left = o.left > 0 && !o.off && !(o.cod && o.status === 'delivered') && row(o.cod ? 'To pay in cash' : 'Still to pay', money(o.left));
  const { name, address, city, state, pin, phone } = o.to, place = [city, [state, pin].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return el('div.facts', null,
    el('section', null, el('h3', null, 'What you ordered'), el('ul', null, ...o.items.map(i => {
      const [thing, ...kind] = i.text.split(', '), noir = /liquid noir/i.test(i.text);
      return el('li' + (noir ? '.seen' : ''), null, noir && el('div.pimg', { 'aria-hidden': 'true' }, picture()),
        el('div', null, el('b', null, thing), kind.length > 0 && el('span', null, kind.join(', ')), el('span', null, 'Quantity ' + i.qty)));
    }))),
    el('section', null, el('h3', null, 'Payment'), el('dl', null, coupon, paid, left, row('Total', money(o.total), o.cod && !o.off && !left && 'cash on delivery'))),
    el('section', null, el('h3', null, o.off ? 'Address' : 'Delivery address'), el('address', null, ...[name, address, place, phone].filter(Boolean).map(t => el('span', null, t)))));
};

// The replacement policy wants a film of the unboxing. Damage has to be reported within a day of delivery, so a week later it is no use to anyone.
const film = o => {
  const there = o.events.filter(e => e.status === 'delivered').map(e => Date.parse(e.at)).pop();
  return (o.status === 'dispatched' || (o.status === 'delivered' && !(Date.now() - there > 6048e5))) && el('p.film', null,
    'Film the unboxing: we need it if your pad was damaged on the way. ', el('a', { href: '/replacement-policy/', 'data-k': 'film ' + o.id }, 'Replacement policy'));
};

const order = (o, head, id) => {
  const act = [];
  if (!o.off) {
    if (o.status === 'balance_due') act.push(pair('Still to pay', money(o.left)));
    if (o.due && o.status !== 'delivered') act.push(pair('Estimated delivery', o.due));
    else if (o.launch && /^(pre_ordered|balance_due|confirmed)$/.test(o.status)) act.push(pair('Dispatched by', o.launch));
    if (o.courier) act.push(pair('Courier', o.courier));
    if (o.number) act.push(el('div.pair.number', null, el('span', null, 'Tracking number'), ' ', el('b', null, o.number), copier(el('button.tiny', { type: 'button', 'data-k': 'copy ' + o.id, 'aria-label': 'Copy the tracking number' }, 'Copy'), o.number, 'Tracking number')));
    if (o.status === 'balance_due' && o.pay) act.push(away(o.pay, 'Pay the balance', 'pay ' + o.id));
    if (o.track) act.push(away(o.track, 'Track parcel', 'track ' + o.id, o.status === 'delivered' ? '' : undefined));
  }
  return [news({ ...story(o), head, id, more: film(o), act }), track(o), facts(o), rating(o)].filter(Boolean);
};
const test = o => o.test && el('span.test', null, 'Test');

// ---------- "How was it?" ----------
// Five stars, which are ordinary radio buttons, then a few words if they like, and Send. Once it is sent, what they gave and a way to
// change it. drafts: what isn't sent yet, by order number, so that it is still there when the page is brought up to date.
const drafts = {};
let sending = 0;
const star = on => { const s = svg('star', 24, STAR, STAR); if (on) s.classList.add('on'); return s; };
const rating = o => {
  if (!o.rate) return null;
  const head = el('h3', { tabindex: '-1' }), sec = el('section.rate', { 'data-rate': o.id });
  const fill = (tag, title, stars, ...parts) => { const all = el(tag, null, el('div', null, head, stars), ...parts); head.textContent = title; sec.textContent = ''; sec.append(all); return all; };
  const given = title => {
    const { stars, comment } = o.rating, b = el('button.tiny', { type: 'button', 'data-k': 'rate ' + o.id, 'aria-label': 'Change your rating' }, 'Change');
    b.addEventListener('click', () => { drafts[o.id] = { ...o.rating }; ask(); sec.querySelector('input:checked').focus(); });
    fill('div', title, el('p.stars', { role: 'img', 'aria-label': stars + ' out of 5 stars' }, ...[1, 2, 3, 4, 5].map(n => star(n <= stars))), el('div.gave', null, comment && el('p.text', null, comment), b));
  };
  const ask = () => {
    const now = drafts[o.id] || { stars: 0, comment: '' }, oops = el('p.oops', { role: 'alert' }), send = el('button.btn.solid.send', { type: 'submit', 'data-k': 'send ' + o.id }, 'Send');
    const words = el('textarea.field', { rows: '2', maxlength: '1000', 'data-k': 'say ' + o.id }), more = el('div.more', { hidden: now.stars ? null : '' }, el('label', null, el('span', null, 'Anything to add? (optional)'), words), send);
    const stars = [1, 2, 3, 4, 5].map(n => {
      const i = el('input', { type: 'radio', name: 'stars ' + o.id, value: n, 'data-k': `star ${n} ${o.id}` }); i.checked = n === now.stars;
      i.addEventListener('change', () => {
        now.stars = n; drafts[o.id] = now; paint(n);
        if (more.hidden) { more.hidden = false; if (!still) more.classList.add('in'); }
      });
      return el('label', { style: '--i:' + (n - 1) }, i, star(n <= now.stars), el('span.sr', null, n + (n > 1 ? ' stars' : ' star')));
    });
    const paint = n => stars.forEach((l, i) => l.querySelector('svg').classList.toggle('on', i < n));
    // With a mouse, the stars up to the one it is on light up
    stars.forEach((l, i) => l.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') paint(i + 1); }));
    const group = el('fieldset.stars', null, el('legend.sr', null, 'Your rating'), ...stars), form = fill('form', 'How was it?', group, more, oops);
    group.addEventListener('pointerleave', () => paint(now.stars));
    words.value = now.comment; words.addEventListener('input', () => { now.comment = words.value; drafts[o.id] = now; });
    form.addEventListener('submit', async e => {
      e.preventDefault(); if (sending || !now.stars) return;
      sending = 1; oops.textContent = ''; send.textContent = 'Sending…'; send.setAttribute('aria-disabled', 'true');
      const { status, text } = await get('/api/me/orders', { id: o.id, stars: now.stars, comment: now.comment.trim() }), data = read(text), got = status === 200 && gave(data.rating);
      sending = 0;
      if (got) { delete drafts[o.id]; o.rating = got; given('Thank you'); head.focus({ preventScroll: true }); say('Thank you. Your rating has been sent.'); return; }
      send.textContent = 'Send'; send.removeAttribute('aria-disabled');
      oops.append(status === 401 ? 'You’ve been signed out. Please sign in again, then send it.' : (status >= 400 && str(data.error)) || 'That didn’t go through. Please try again.');
    });
  };
  if (o.rating && !drafts[o.id]) given('Your rating'); else ask();
  return sec;
};

// The latest order, open and large
const latest = o => el('section.order' + (o.off ? '.off' : ''), { 'aria-labelledby': 'line' },
  el('div.slip', null, el('p', null, el('span', null, 'Order '), el('b', null, o.id), ' ', test(o)), el('p', null, el('time', null, day(o.at, true)))),
  ...order(o, 'h2', 'line'));

// An earlier one: a row that opens to the same details, which are only built when it does
const earlier = (o, i) => {
  const inside = el('div'), fold = el('div.fold', { id: 'past' + i, role: 'region', 'aria-label': 'Order ' + o.id }, inside), sum = o.items.map(x => (x.qty > 1 ? x.qty + ' × ' : '') + x.text).join('; ');
  const b = el('button', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'past' + i, 'data-k': 'row ' + o.id },
    el('b', null, o.id, ' ', test(o)), ' ', el('span.what', null, sum), ' ', el('time', null, day(o.at, true)), ' ', el('span.sum', null, money(o.total)), ' ', el('span.state', null, label(o)), el('i', { 'aria-hidden': 'true' }));
  const li = el('li' + (o.off ? '.off' : ''), { 'data-id': o.id }, el('h3', null, b), fold);
  li.open = on => { if (on && !inside.firstChild) inside.append(el('div.order', null, ...order(o, 'h4'))); li.classList.toggle('open', on); b.setAttribute('aria-expanded', on); };
  b.addEventListener('click', () => li.open(!li.classList.contains('open')));
  return li;
};
const before = past => el('section.history', { 'aria-labelledby': 'h-past' }, el('h2', { id: 'h-past' }, 'Order history'),
  past.length ? el('ul', null, ...past.map(earlier)) : el('p.none', null, 'Your earlier orders will be listed here.'));

const mine = user => {
  const oops = el('p.oops', { role: 'alert' });
  return el('section.mine', { 'aria-labelledby': 'h-mine' }, el('h2', { id: 'h-mine' }, 'Your account'),
    el('div', null, user.name && pair('Name', user.name), pair('Email', user.email), button('Sign out', b => signOut(b, oops), 'out')), oops);
};

// ---------- What the page shows ----------
const plain = (name, options) => el('section.order.' + name, { 'aria-labelledby': 'line' }, news({ id: 'line', ...options }));

// The browsers inside other apps, where Google refuses to sign anyone in: the same test as in checkout.js
const UA = navigator.userAgent;
const inApp = /Instagram|FBA[NV]|FB_IAB|FBIOS|Messenger|Snapchat|Twitter|LinkedInApp|Pinterest|MicroMessenger|musical_ly|Bytedance|TikTok|Telegram|\bLine\/|; wv\)/i.test(UA)
  || (/iP(hone|ad|od)/.test(UA) && !/Safari\//.test(UA) && !navigator.standalone);
const guest = told => {
  const path = '/account/' + (wanted && '?rate=' + encodeURIComponent(wanted)), link = location.origin + path;
  return [plain('guest', {
    line: 'Sign in', text: 'See your order, where it is and what you’ve ordered before. Use the email address you ordered with.',
    more: told && el('p.told', null, told),
    act: inApp ? [el('p.inapp', null, el('b', null, 'Google sign-in doesn’t work inside this app’s browser. Open this page in Chrome or Safari.'), ' ', el('span', null, link.replace(/^https?:\/\//, ''))),
      copier(el('button.btn.solid', { type: 'button' }, 'Copy link'), link, 'Link')]
      : [el('a.google', { href: '/api/auth/google?next=' + encodeURIComponent(path), 'data-k': 'in' }, svg('g', 48, ...G), 'Continue with Google')],
  })];
};
const nothing = user => [plain('empty', {
  line: 'Nothing here yet', text: `When you order, you’ll find it here: where it is, what you’ve paid and what’s next. Ordered with an email address other than ${user.email || 'this one'}? Sign out, then sign in with that one.`,
  act: [el('a.btn.solid.go', { href: '/liquid-noir/', 'data-k': 'noir' }, 'See Liquid Noir ', el('i', { 'aria-hidden': 'true' }, '→'))],
}), mine(user)];
const sorry = (line, text) => [plain('sorry', { line, text, act: [button('Try again', () => load(true), 'again')] })];
const all = (user, list) => [wanted && !list.some(o => o.id === wanted) && el('p.told.lost', null, `The order you want to rate isn’t under ${user.email || 'this account'}. Sign out below, then sign in with the email address you ordered with.`),
  latest(list[0]), before(list.slice(1)), mine(user)].filter(Boolean);

// Puts one of these on the page. Coming in, its parts rise one after another; a page that is only being brought up to date changes in
// place: the rows that were open stay open, and the keyboard stays where it was.
const put = (parts, quiet) => {
  const open = quiet ? [...box.querySelectorAll('.open')].map(x => x.getAttribute('data-id')) : [], on = document.activeElement, key = quiet && on && on.getAttribute('data-k'), caret = key && on.selectionStart;
  box.textContent = ''; box.className = quiet || still ? '' : 'come';
  parts.forEach((p, i) => p.style.setProperty('--i', i));
  box.append(...parts); box.removeAttribute('aria-busy');
  box.querySelectorAll('.history li').forEach(li => { if (open.includes(li.getAttribute('data-id'))) li.open(true); });
  if (key) { const k = [...box.querySelectorAll('[data-k]')].find(x => x.getAttribute('data-k') === key); if (k) { k.focus({ preventScroll: true }); if (caret != null) k.setSelectionRange(caret, caret); } }
};
// From the email that asks how it was (?rate=<order number>): straight to that order's stars
const goRate = () => {
  const id = wanted, by = (sel, key) => [...box.querySelectorAll(sel)].find(x => x.getAttribute(key) === id), row = by('.history li', 'data-id');
  wanted = ''; asked.delete('rate'); tidyUrl();
  if (row) row.open(true);
  const at = by('.rate', 'data-rate') || row;
  if (!at) return;
  at.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
  (at.querySelector('h3[tabindex],button')).focus({ preventScroll: true });
};

// While it loads: the page itself, made of example words, with a bar in place of each. So it is as tall as what comes, on any
// screen. Which page comes is a guess from the last visit; the browser remembers only that, nothing about anyone. On a first visit,
// someone who comes from the shop or from Google has probably signed in.
const remember = v => { try { localStorage.setItem('glyce.account', v); } catch (e) { /* then it guesses as on a first visit */ } };
const wait = told => {
  let was = ''; try { was = localStorage.getItem('glyce.account'); } catch (e) { /* likewise */ }
  if (!was) was = /\/liquid-noir\/|google/.test(document.referrer) ? 'orders' : 'guest';
  const like = was === 'guest' || told ? guest(told) : was === 'empty' ? nothing({ email: 'name@example.com' }) : all({ name: 'Name Surname', email: 'name@example.com' }, [tidy({
    id: 'GLY-PRE-000000-0000', status: 'pre_ordered', createdAt: Date.now(), preorder: true, items: [{ text: 'Glyce Edge 2.0, Liquid Noir', qty: 1 }], total: 249900, paid: 19900, balance: 230000, paymentMethod: 'upi', dispatchBy: '31 December', expected: { from: '2027-01-03', to: '2027-01-07' }, canRate: true,
    deliverTo: { name: 'Name Surname', phone: '9000000000', address: 'House, street and area', city: 'City', state: 'State', pin: '000000' } })]);
  const ghost = el('div.ghost', { 'aria-hidden': 'true' }, ...like), words = document.createTreeWalker(ghost, NodeFilter.SHOW_TEXT), texts = [];
  ghost.inert = true;
  while (words.nextNode()) if (words.currentNode.data.trim()) texts.push(words.currentNode);
  texts.forEach(t => { const s = el('s'); t.replaceWith(s); s.append(t); });
  ghost.querySelectorAll('a,button,input').forEach(b => b.setAttribute('tabindex', '-1'));
  ghost.querySelectorAll('[id]').forEach(b => b.removeAttribute('id'));
  box.textContent = ''; box.className = ''; box.append(ghost); box.setAttribute('aria-busy', 'true');
};

// ---------- Asking the server ----------
// ?signin= says how signing in went, if it didn't; it leaves the address so that a refresh doesn't say it again
const TOLD = { cancelled: 'You cancelled signing in. You can try again whenever you like.', failed: 'Signing in didn’t work. Please try again.', off: 'Signing in isn’t available at the moment. Please try again later.' };
const asked = new URLSearchParams(location.search);
const tidyUrl = () => history.replaceState(null, '', location.pathname + (asked.toString() && '?' + asked) + location.hash);
let told = TOLD[asked.get('signin')] || '', wanted = str(asked.get('rate')).slice(0, 60);     // the order to rate: goRate
if (asked.has('signin')) { asked.delete('signin'); tidyUrl(); }

let turn = 0, shown = '', since = 0;         // which request counts, what it said, and when
const get = async (url, body) => {           // with a body, it is sent
  const stop = window.AbortController && new AbortController(), late = stop && setTimeout(() => stop.abort(), 20000);
  try { const r = await fetch(url, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) }, cache: 'no-store', signal: stop ? stop.signal : undefined }); return { status: r.status, text: await r.text() }; }
  catch (e) { return { status: 0, text: '' }; } finally { clearTimeout(late); }
};
const read = text => { try { return JSON.parse(text) || {}; } catch (e) { return {}; } };

// again: the customer asked for it, so the keyboard goes back to the top of the page. quiet: nothing shows until there is something new.
const load = async (again, quiet) => {
  const n = ++turn;
  if (!quiet) { shown = ''; wait(told); say('Loading your orders.'); if (again) title.focus({ preventScroll: true }); }
  const { status, text } = await get('/api/me/orders'), data = read(text);
  if (n !== turn) return;
  if (status === 200 && Array.isArray(data.orders)) {
    since = Date.now(); told = '';
    if (text === shown || (quiet && sending)) return;
    const user = { name: str(data.user && data.user.name), email: str(data.user && data.user.email) };
    const list = data.orders.filter(o => o && o.id && o.status !== 'payment_started').map(tidy).sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
    hello.textContent = user.name ? 'Hello, ' + user.name.split(/\s+/)[0] : 'Hello';
    put(list.length ? all(user, list) : nothing(user), quiet);
    if (wanted && list.length) goRate();
    shown = text; remember(list.length ? 'orders' : 'empty');
    say(!list.length ? 'You have no orders yet.' : quiet ? 'Your orders have been updated.' : `${story(list[0]).line}. ${list.length} order${list.length > 1 ? 's' : ''}.`);
  } else if (status === 401) {
    since = Date.now();
    if (!quiet) out(told); else if (shown) out('You’ve been signed out. Please sign in again.');
  } else if (!quiet) {                       // (a page that is already there is worth more than an error)
    const closed = status === 503 && read((await get('/api/me')).text).login === false;
    if (n !== turn) return;
    const why = closed ? 'Signing in isn’t available at the moment. Orders you’ve already placed aren’t affected.'
      : status === 0 && navigator.onLine === false ? 'You seem to be offline. Check your connection, then try again.' : 'We couldn’t get your orders just now. They’re safe. Please try again in a moment.';
    since = 0; hello.textContent = 'Your account'; put(sorry(closed ? 'Sign-in is closed' : 'That didn’t load', why)); say(why);
  }
};
// Nobody is signed in
const out = why => { shown = ''; hello.textContent = 'Your account'; put(guest(why)); remember('guest'); say(why || 'You are not signed in.'); };

const signOut = async (b, oops) => {
  b.disabled = true; oops.textContent = '';
  let ok = false;
  try { ok = (await fetch('/api/auth/signout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).ok; } catch (e) { /* offline */ }
  if (!ok) { b.disabled = false; oops.textContent = 'You’re still signed in: that didn’t go through. Please try again.'; return; }
  turn++; out('You’re signed out.'); jump(0); title.focus({ preventScroll: true });
};

load();
// Back on this page after more than a minute away (paying the balance, say): look again
const look = () => { if (!document.hidden && since && Date.now() - since > 6e4) load(false, true); };
document.addEventListener('visibilitychange', look);
addEventListener('pageshow', e => { if (e.persisted) look(); });
})();
