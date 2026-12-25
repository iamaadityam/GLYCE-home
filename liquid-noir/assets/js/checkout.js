// Buy now, or Pre-book: a full-screen glass sheet in four steps (order, delivery, payment, done). The site sells one product,
// so every such button opens straight onto it; the shopper picks how many and checks out. While the product is a pre-order
// (prebook in store/catalog.js), the deposit is paid here and the summary says when the rest is due.
// UI only. The order lives in store/cart.js, prices in store/catalog.js, the rules for the delivery details in
// store/customer.js, and paying is handed to store/payments (Razorpay, or a preview that charges nothing: see config.js).
import { cart } from './store/cart.js';
import { product } from './store/catalog.js';
import { formatMoney } from './store/money.js';
import { cleanCustomer, RULES } from './store/customer.js';
import { api } from './store/api.js';
import { pay, METHODS, PAID_BY, isPreview } from './store/payments/index.js';
import { STORE } from './store/config.js';

const $ = id => document.getElementById(id);
const bag = $('bag'), bmain = $('bmain'), form = $('order'), next = $('bNext'), back = $('bBack'), err = $('oErr');
const STEPS = ['order', 'details', 'pay', 'done'];
let step = 'order', busy = false, isOpen = false, lastFocus = null, swap = 0;

// ---------- Money ----------
const fee = () => (cart.count() ? STORE.deliveryFee || 0 : 0);
const listTotal = () => cart.lines().reduce((n, l) => n + (l.product.compareAt || l.product.price) * l.qty, 0);
const grandTotal = () => cart.total() + fee();
const pre = () => (cart.lines()[0] || { product: {} }).product.prebook;
const dueNow = () => (pre() ? cart.lines().reduce((n, l) => n + l.product.prebook.deposit * l.qty, 0) : grandTotal());   // what is paid here
const dueLater = () => grandTotal() - dueNow();
// Once pre-orders run low (checkRoom): how many one order can have, and what the sheet says about it
let most = STORE.maxQty, full = '', fewer = '';
const priceHtml = (now, was) => '<span class="price">' +
  (was > now ? `<s><span class="vh">Was </span>${formatMoney(was)}</s> <span class="vh">now </span>` : '') + formatMoney(now) + '</span>';
const method = () => (bag.querySelector('input[name=pay]:checked') || {}).value;

// ---------- Payment choices (from config.js) ----------
$('payOpts').insertAdjacentHTML('beforeend', STORE.payments.methods.filter(m => METHODS[m]).map((m, i) =>
  `<label class="ptile fold"><input type="radio" name="pay" value="${m}"${i ? '' : ' checked'}><strong>${METHODS[m].label}</strong><small>${METHODS[m].note}</small><em>${METHODS[m].online ? 'Pay now' : 'Pay later'}</em></label>`).join(''));
const cod = STORE.payments.methods.includes('cod');
function renderPayNote() {
  $('payNote').textContent = isPreview() ? 'Preview checkout: no payment is taken and no order is sent.'
    : dueLater() ? `You pay ${formatMoney(dueNow())} now. Before we dispatch your order, we’ll send a payment link for the remaining ${formatMoney(dueLater())} to your mobile number.`
    : 'Online payments are processed securely by Razorpay.' + (cod ? ' Cash on delivery is paid at your door.' : '');
}
$('payProvider').textContent = isPreview() ? 'Preview' : 'Secured by Razorpay';

// ---------- Rendering ----------
function renderOrder() {
  const lines = cart.lines();
  // Keep focus on the button that was pressed when the lines are redrawn
  const a = document.activeElement, keep = a && a.dataset.act && a.closest('.bline') ? [a.closest('.bline').dataset.id, a.dataset.act] : null;
  $('lines').innerHTML = lines.map((l, i) => `
    <div class="bline fold" data-id="${l.id}" style="--i:${i + 1}">
      <div class="binfo"><strong>${l.product.name}</strong><span>${l.product.variant}${l.product.spec ? ' · ' + l.product.spec : ''}</span></div>
      ${priceHtml(l.product.price * l.qty, (l.product.compareAt || 0) * l.qty)}
      <div class="bctl">
        <div class="qty" role="group" aria-label="Quantity"><button type="button" data-act="dec" aria-label="One fewer"${l.qty <= 1 ? ' disabled' : ''}>−</button><output aria-live="polite">${l.qty}</output><button type="button" data-act="inc" aria-label="One more"${l.qty >= most ? ' disabled' : ''}>+</button></div>
      </div>
    </div>`).join('');
  if (keep) {
    const b = $('lines').querySelector(`.bline[data-id="${keep[0]}"] [data-act="${keep[1]}"]`);
    (b && !b.disabled ? b : $('bclose')).focus({ preventScroll: true });
  }
}

// The stage shows one pad per unit ordered, stacked, up to three; past that a count says how many. The pads already there stay.
// The front one drops in when the quantity changes: by itself when it is a different pad, otherwise by being put back in its place.
let staged = 0;
function renderStage() {
  const l = cart.lines()[0], n = l ? l.qty : 0, shown = Math.min(n, 3), pads = $('oPads'), front = pads.lastElementChild;
  while (pads.children.length > shown) pads.lastElementChild.remove();
  while (pads.children.length < shown) { const pad = document.createElement('img'); pad.src = l.product.image; pad.alt = ''; pads.append(pad); }
  [...pads.children].forEach((pad, i) => pad.style.setProperty('--k', shown - 1 - i));
  if (front && front === pads.lastElementChild && n !== staged) pads.append(front);
  staged = n;
  $('oQty').textContent = n > 1 ? '× ' + n : '';
  $('sItem').innerHTML = l ? `<img src="${l.product.image}" alt=""><span><strong></strong><small></small></span><b></b>` : '';
  if (l) {
    $('sItem').querySelector('strong').textContent = l.product.name;
    $('sItem').querySelector('small').textContent = l.product.variant + ' · Qty ' + n;
    $('sItem').querySelector('b').textContent = formatMoney(l.product.price * n);
  }
}

function renderSummary() {
  renderStage();
  const later = dueLater(), list = later ? cart.total() : listTotal(), saved = list - cart.total();
  $('sSubL').textContent = later ? 'Launch price' : 'Subtotal';
  $('sSub').textContent = formatMoney(list);
  $('sSave').textContent = formatMoney(saved);
  $('sSave').parentElement.hidden = saved <= 0;
  $('sShip').textContent = fee() ? formatMoney(fee()) : 'Free';
  $('sLater').textContent = formatMoney(later);
  $('sLater').parentElement.hidden = !later;
  $('totalL').textContent = later ? 'Pay now' : 'Total';
  $('total').textContent = formatMoney(dueNow());
  renderPayNote();
  renderCta();
}

function renderCta() {
  if (busy) return;
  next.disabled = step !== 'done' && (!cart.count() || !!full);
  // The amount drops out of "Place order" on the narrowest phones (the total sits just above the button)
  next.innerHTML = step === 'order' || step === 'details' ? 'Continue'
    : METHODS[method()] && !METHODS[method()].online ? 'Place order<span class="ctap">&nbsp;· ' + formatMoney(dueNow()) + '</span>'
    : 'Pay ' + formatMoney(dueNow());
  bag.querySelectorAll('.ptile').forEach(t => t.classList.toggle('sel', t.querySelector('input').checked));
}

// Beside the steps: Back slides in next to Continue on the delivery and payment steps, and the summary opens to show what is being
// bought on every step but the first (.shut).
function renderSide() {
  // inert keeps Back out of reach while it is folded away (the attribute, so the styles see it in browsers without inert too)
  const away = step !== 'details' && step !== 'pay';
  back.toggleAttribute('inert', away);
  back.tabIndex = away ? -1 : 0;
  bag.classList.toggle('shut', step === 'order');
}

function renderShipTo() {
  const c = readCustomer();
  $('shipTo').innerHTML = '<b>Deliver to</b><p></p><button class="rm" type="button" data-goto="details">Edit</button>';
  $('shipTo').querySelector('p').textContent =
    `${c.name} · +91 ${c.phone}\n${c.address}, ${c.city}, ${c.state} ${c.pin}`;
  $('shipTo').querySelector('p').style.whiteSpace = 'pre-line';
}

// ---------- Steps ----------
// Each step's rows fold in one after another; between steps the old rows fold away first.
async function show(s) {
  const my = ++swap, from = bag.querySelector('.bstep.on');
  if (from && isOpen && from.dataset.step !== s) {
    from.classList.remove('on');
    bag.classList.add('swap');
    await new Promise(r => setTimeout(r, 200));
    if (my !== swap) return;
  }
  step = s;
  bag.dataset.step = s;
  bag.querySelectorAll('.bstep').forEach(el => { el.hidden = el.dataset.step !== s; el.classList.remove('on'); });
  const el = bag.querySelector(`.bstep[data-step="${s}"]`);
  [...el.querySelectorAll('.fold')].forEach((f, i) => { if (!f.classList.contains('bline')) f.style.setProperty('--i', i); });
  if (s === 'pay') renderShipTo();
  const at = STEPS.indexOf(s);
  $('steps').querySelectorAll('li').forEach(li => {
    const i = STEPS.indexOf(li.dataset.s);
    li.classList.toggle('on', i === at); li.classList.toggle('past', i < at);
    if (i === at) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
  });
  showError(s === 'done' ? '' : full || (s === 'order' ? fewer : ''));
  bmain.scrollTop = 0;
  el.offsetWidth;
  el.classList.add('on');
  bag.classList.remove('swap');
  renderCta();
  // These change size as they move, so they start once the new step, the heavier work, has been drawn
  if (!isOpen) renderSide();
  else requestAnimationFrame(() => requestAnimationFrame(() => { if (my === swap) renderSide(); }));
}

function showError(msg) { err.textContent = msg; err.hidden = !msg; }

// ---------- Open and close ----------
// Same stairs as the menu; the content waits for the panes (--d0) on the way in.
// The menu's five panes, rising from the bottom instead of dropping from the top. --mw/--mh place the print across them.
if (window.glyceScrollbar) window.glyceScrollbar($('bbar'), bmain);
function sizeSheet() { const w = bag.clientWidth, h = bag.clientHeight; bag.style.setProperty('--mw', w + 'px'); bag.style.setProperty('--mh', h + 'px'); }
addEventListener('resize', () => { if (isOpen) sizeSheet(); });

function open(at = 'order') {
  init();
  if (isOpen) { show(at); return; }
  isOpen = true;
  bag.classList.remove('rest');
  lastFocus = document.activeElement;
  sizeSheet();
  bag.style.setProperty('--d0', '.45s');
  show(at);
  bag.classList.add('open');
  bag.setAttribute('aria-hidden', 'false');
  if (window.glyceOverlay) window.glyceOverlay.open([bag], close);
  setTimeout(() => bag.style.setProperty('--d0', '0s'), 1100);
  setTimeout(() => { if (isOpen) $('bclose').focus({ preventScroll: true }); }, 450);
}

function close() {
  if (busy) return false;                    // paying: stay, whatever was pressed
  if (!isOpen) return;
  isOpen = false;
  bag.classList.remove('open');
  bag.setAttribute('aria-hidden', 'true');
  // Once it has folded away, nothing in it moves until it is opened again
  setTimeout(() => { if (!isOpen) bag.classList.add('rest'); }, 1000);
  lift(0);
  if (window.glyceOverlay) window.glyceOverlay.close();
  // After an order, the next Buy now starts a fresh one
  if (step === 'done') setTimeout(() => { if (!isOpen) show('order'); }, 700);
  if (lastFocus) lastFocus.focus({ preventScroll: true });
}

// ---------- Delivery details ----------
const FIELDS = { name: 'fName', phone: 'fPhone', email: 'fEmail', address: 'fAddr', city: 'fCity', pin: 'fPin', state: 'fState' };
// Remembered for this browser session only, so a reload or a second order doesn't mean typing it all again
const DETAILS = 'glyce.details.v1';
try {
  const saved = JSON.parse(sessionStorage.getItem(DETAILS) || '{}');
  for (const k in FIELDS) if (typeof saved[k] === 'string') $(FIELDS[k]).value = saved[k];
} catch { /* nothing saved */ }
const remember = () => {
  try { sessionStorage.setItem(DETAILS, JSON.stringify(Object.fromEntries(Object.entries(FIELDS).map(([k, id]) => [k, $(id).value])))); } catch { /* storage off */ }
};

function check(key, reveal) {
  const el = $(FIELDS[key]), r = RULES[key](el.value), bad = r !== true;
  if (reveal || el.getAttribute('aria-invalid') === 'true') {
    el.setAttribute('aria-invalid', bad);
    el.closest('.f').querySelector('.ferr').textContent = bad ? r : '';
  }
  return !bad;
}
for (const [key, id] of Object.entries(FIELDS)) {
  const el = $(id);
  el.addEventListener('blur', () => { if (el.value) check(key, true); });
  el.addEventListener('input', () => {
    if (key === 'pin') el.value = el.value.replace(/\D/g, '').slice(0, 6);
    check(key, false);
    remember();
  });
  el.addEventListener('change', () => { check(key, false); remember(); });
}

const readCustomer = () => cleanCustomer(Object.fromEntries(Object.entries(FIELDS).map(([k, id]) => [k, $(id).value])));

function detailsOk() {
  let first = null;
  for (const key in FIELDS) if (!check(key, true) && !first) first = $(FIELDS[key]);
  if (first) { first.focus(); return false; }
  return true;
}

// ---------- Paying ----------
function setBusy(on) {
  busy = on;
  next.disabled = on; back.disabled = on; $('bclose').disabled = on;
  bag.querySelectorAll('input,textarea,select,.qty button,.rm').forEach(el => { el.disabled = on; });
  if (on) next.textContent = 'Processing…'; else { renderOrder(); renderCta(); }
}

async function placeOrder() {
  if (busy || !cart.count()) return;
  if (!detailsOk()) { show('details'); return; }
  const m = method(), customer = readCustomer();
  const lines = cart.lines(), total = formatMoney(dueNow()), later = dueLater() ? formatMoney(dueLater()) : '', launch = later && pre().launch;
  showError('');
  setBusy(true);
  try {
    // The server prices the order itself. The total goes along so that it can tell if this page is showing an old price.
    const res = await pay({ items: cart.items(), customer, method: m, total: dueNow() });
    if (res.status === 'cancelled') { showError('Payment cancelled. You have not been charged.'); return; }
    const paid = res.status === 'paid';
    $('doneTitle').textContent = later ? 'You’re pre-booked' : paid ? 'Payment received' : 'Order placed';
    $('doneMsg').textContent = `Thank you, ${customer.name.split(' ')[0]}. ` +
      (res.unconfirmed ? `Your payment${later ? ' of ' + total : ''} went through, but the connection dropped before we could confirm it here. Your order is saved, so please don’t pay ${later ? 'the ' + total + ' ' : ''}again. Keep the order number below. ` : '') +
      (later ? `Before we dispatch your order, we’ll send a payment link for the remaining ${later} to +91 ${customer.phone}. Pre-orders are dispatched by ${launch}.`
        : res.unconfirmed ? ''
        : paid ? 'Your order is paid and on its way to being packed.' : 'You pay ' + total + ' in cash when it arrives.') +
      (isPreview() ? ' This is a preview, so no order was sent.' : res.test ? ' This was a test: no money has moved and nothing will be sent.' : '');
    const rows = [
      ['Order', res.orderId],
      ['Items', lines.map(l => l.qty + ' × ' + l.product.name + ', ' + l.product.variant).join('\n')],
      [later ? 'Paid now' : 'Total', total + (later && !isPreview() ? ' by ' + (PAID_BY[res.paidBy] || METHODS[m].paidBy) : later ? '' : paid ? ', paid by ' + (PAID_BY[res.paidBy] || METHODS[m].paidBy) : ', cash on delivery')],
      ...(later ? [['Still to pay', later + ', by payment link before dispatch']] : []),
      ['Deliver to', `${customer.name}\n${customer.address}, ${customer.city}, ${customer.state} ${customer.pin}\n+91 ${customer.phone}`],
    ];
    $('receipt').innerHTML = rows.map(() => '<div><dt></dt><dd></dd></div>').join('');
    $('receipt').querySelectorAll('div').forEach((d, i) => {
      d.querySelector('dt').textContent = rows[i][0];
      const dd = d.querySelector('dd'); dd.textContent = rows[i][1]; dd.style.whiteSpace = 'pre-line';
    });
    try { await show('done'); } catch { /* the order is placed, whatever happens to the page */ }
    cart.clear();                            // only now, or the summary would show an empty order on its way out
    $('doneClose').focus({ preventScroll: true });
  } catch (x) {
    showError(x.message || 'Something went wrong. You have not been charged.');
  } finally {
    setBusy(false);
  }
}

// ---------- Wiring ----------
next.addEventListener('click', () => {
  if (step === 'order') show('details');
  else if (step === 'details') { if (detailsOk()) show('pay'); }
  else if (step === 'pay') placeOrder();
});
form.addEventListener('submit', e => { e.preventDefault(); if (detailsOk()) show('pay'); });
back.addEventListener('click', () => show(step === 'pay' ? 'details' : 'order'));
bag.addEventListener('change', e => { if (e.target.name === 'pay') renderCta(); });
bag.addEventListener('click', e => { const g = e.target.closest('[data-goto]'); if (g) show(g.dataset.goto); });

$('lines').addEventListener('click', e => {
  const b = e.target.closest('button[data-act]'); if (!b || busy) return;
  const id = b.closest('.bline').dataset.id, it = cart.items().find(i => i.id === id);
  if (!it) return;
  cart.setQty(id, it.qty + (b.dataset.act === 'inc' ? 1 : -1) || 1);
});

// Every Buy now button names the product. An order holds that product only: anything else left in storage by an older
// version of the site is cleared, and a quantity already chosen is kept.
document.querySelectorAll('[data-buy]').forEach(b => {
  b.setAttribute('aria-haspopup', 'dialog');
  b.setAttribute('aria-controls', 'bag');
  b.addEventListener('click', () => {
    const id = b.dataset.buy;
    if (!product(id)) return;
    if (cart.items().some(i => i.id !== id)) cart.clear();
    if (!cart.count()) cart.add(id, 1);
    open('order');
  });
});
$('bclose').addEventListener('click', close);
$('doneClose').addEventListener('click', close);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen) close(); });

// On-screen keyboard: the sheet is fixed to the layout viewport, which the keyboard doesn't shrink (iOS Safari, Chrome
// on Android). Lift the sheet's bottom edge above the keyboard so the field being typed in and the summary bar stay visible.
const vv = window.visualViewport, sheet = bag.querySelector('.bwrap');
let lifted = 0, measuring = false;
function lift(by) { if (by !== lifted) { lifted = by; sheet.style.bottom = by ? by + 'px' : ''; } }
if (vv) {
  const kb = () => {
    measuring = false;
    if (!isOpen || vv.scale > 1.05) return;
    lift(Math.max(0, Math.round(bag.getBoundingClientRect().bottom - (vv.offsetTop + vv.height))));
  };
  const soon = () => { if (!measuring) { measuring = true; requestAnimationFrame(kb); } };
  vv.addEventListener('resize', soon); vv.addEventListener('scroll', soon);
}
bag.addEventListener('focusin', e => {
  if (!e.target.matches('input:not([type=radio]),textarea,select') || !matchMedia('(pointer:coarse)').matches) return;
  setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
});

cart.subscribe(() => { renderOrder(); renderSummary(); });

// Pre-orders are limited. Once they have all been taken, or the time is up, every Pre-book button says so and is switched
// off; when only a few are left, an order can't ask for more than that. (The server checks again when an order is made.)
async function checkRoom() {
  const p = [...document.querySelectorAll('[data-buy]')].map(b => product(b.dataset.buy)).find(x => x && x.prebook);
  if (!p) return;
  const closed = Date.now() >= Date.parse(p.prebook.closes), left = closed ? 0 : await api.left();
  if (left === null) return;
  if (!left) document.querySelectorAll('[data-buy]').forEach(b => { b.disabled = true; b.classList.add('gone'); b.textContent = closed ? 'Closed' : 'Sold out'; });
  if (busy) return;                          // a payment is under way: the server has checked for itself
  most = Math.min(STORE.maxQty, Math.max(1, left));
  if (!left) full = closed ? 'Pre-booking has closed.' : `All ${p.prebook.limit} pre-orders have been taken.`;
  else if (cart.count() > most) fewer = `Only ${left} pre-order${left > 1 ? 's are' : ' is'} left.`;
  cart.items().forEach(i => { if (i.qty > most) cart.setQty(i.id, most); });
  if (cart.count()) renderOrder();
  // The sheet may be open already, or a step further
  if (step !== 'done' && (full || fewer)) { showError(full || fewer); renderCta(); }
}
// Filled in ready for the first Buy now, but not while the tiles this page opened under are still clearing
let filled = false;
function init() { if (filled) return; filled = true; renderOrder(); renderSummary(); show('order'); }
(window.glyceArrived || Promise.resolve()).then(() => { init(); checkRoom(); });
