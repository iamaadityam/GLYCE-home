// Buy now: a full-screen glass sheet in four steps (order, delivery, payment, done). The site sells one product, so
// every Buy now button opens straight onto it; the shopper picks how many and checks out.
// UI only. The order lives in store/cart.js, prices in store/catalog.js, and paying is handed to store/payments, which
// runs the preview now and Razorpay once config.js and the backend in docs/PAYMENTS.md are set up. Nothing here
// changes when payments go live.
import { cart } from './store/cart.js';
import { product } from './store/catalog.js';
import { formatMoney } from './store/money.js';
import { pay, METHODS, isPreview } from './store/payments/index.js';
import { STORE } from './store/config.js';

const $ = id => document.getElementById(id);
const bag = $('bag'), bmain = $('bmain'), form = $('order'), next = $('bNext'), back = $('bBack'), err = $('oErr');
const STEPS = ['order', 'details', 'pay', 'done'];
let step = 'order', busy = false, isOpen = false, lastFocus = null, swap = 0;

// ---------- Money ----------
const fee = () => (cart.count() ? STORE.deliveryFee || 0 : 0);
const listTotal = () => cart.lines().reduce((n, l) => n + (l.product.compareAt || l.product.price) * l.qty, 0);
const grandTotal = () => cart.total() + fee();
const priceHtml = (now, was) => '<span class="price">' +
  (was > now ? `<s><span class="vh">Was </span>${formatMoney(was)}</s> <span class="vh">now </span>` : '') + formatMoney(now) + '</span>';
const method = () => (bag.querySelector('input[name=pay]:checked') || {}).value;

// ---------- Payment choices (from config.js) ----------
$('payOpts').insertAdjacentHTML('beforeend', STORE.payments.methods.filter(m => METHODS[m]).map((m, i) =>
  `<label class="ptile fold"><input type="radio" name="pay" value="${m}"${i ? '' : ' checked'}><strong>${METHODS[m].label}</strong><small>${METHODS[m].note}</small><em>${METHODS[m].online ? 'Pay now' : 'Pay later'}</em></label>`).join(''));
$('payNote').textContent = isPreview()
  ? 'Preview checkout: no payment is taken and no order is sent.'
  : 'Online payments are processed securely by Razorpay. Cash on delivery is paid at your door.';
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
        <div class="qty" role="group" aria-label="Quantity"><button type="button" data-act="dec" aria-label="One fewer"${l.qty <= 1 ? ' disabled' : ''}>−</button><output aria-live="polite">${l.qty}</output><button type="button" data-act="inc" aria-label="One more"${l.qty >= STORE.maxQty ? ' disabled' : ''}>+</button></div>
      </div>
    </div>`).join('');
  if (keep) {
    const b = $('lines').querySelector(`.bline[data-id="${keep[0]}"] [data-act="${keep[1]}"]`);
    (b && !b.disabled ? b : $('bclose')).focus({ preventScroll: true });
  }
}

// The stage shows one pad per unit ordered, stacked, up to three; past that a count says how many
function renderStage() {
  const l = cart.lines()[0], n = l ? l.qty : 0, shown = Math.min(n, 3);
  $('oPads').innerHTML = l ? Array.from({ length: shown }, (_, k) =>
    `<img src="${l.product.image}" alt="" style="--k:${shown - 1 - k}">`).join('') : '';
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
  const list = listTotal(), saved = list - cart.total();
  $('sSub').textContent = formatMoney(list);
  $('sSave').textContent = formatMoney(saved);
  $('sSave').parentElement.hidden = saved <= 0;
  $('sShip').textContent = fee() ? formatMoney(fee()) : 'Free';
  $('total').textContent = formatMoney(grandTotal());
  renderCta();
}

function renderCta() {
  if (busy) return;
  next.disabled = !cart.count() && step !== 'done';
  // The amount drops out of "Place order" on the narrowest phones (the total sits just above the button)
  next.innerHTML = step === 'order' || step === 'details' ? 'Continue'
    : METHODS[method()] && !METHODS[method()].online ? 'Place order<span class="ctap">&nbsp;· ' + formatMoney(grandTotal()) + '</span>'
    : 'Pay ' + formatMoney(grandTotal());
  // Back slides in beside Continue on the delivery and payment steps (styles key off data-step); inert keeps it out of
  // reach while it is folded away
  // (the attribute, not the property, so the styles see it in browsers without inert too)
  const away = step !== 'details' && step !== 'pay';
  back.toggleAttribute('inert', away);
  back.tabIndex = away ? -1 : 0;
  bag.querySelectorAll('.ptile').forEach(t => t.classList.toggle('sel', t.querySelector('input').checked));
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
  showError('');
  bmain.scrollTop = 0;
  el.offsetWidth;
  el.classList.add('on');
  bag.classList.remove('swap');
  renderCta();
}

function showError(msg) { err.textContent = msg; err.hidden = !msg; }

// ---------- Open and close ----------
// Same stairs as the menu; the content waits for the panes (--d0) on the way in.
// The menu's five panes, rising from the bottom instead of dropping from the top. --mw/--mh place the print across them.
if (window.glyceScrollbar) window.glyceScrollbar($('bbar'), bmain);
function sizeSheet() { const w = bag.clientWidth, h = bag.clientHeight; bag.style.setProperty('--mw', w + 'px'); bag.style.setProperty('--mh', h + 'px'); }
addEventListener('resize', () => { if (isOpen) sizeSheet(); });

function open(at = 'order') {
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
  if (busy || !isOpen) return;
  isOpen = false;
  bag.classList.remove('open');
  bag.setAttribute('aria-hidden', 'true');
  // Once it has folded away, nothing in it moves until it is opened again
  setTimeout(() => { if (!isOpen) bag.classList.add('rest'); }, 1000);
  bag.style.removeProperty('--kb');
  if (window.glyceOverlay) window.glyceOverlay.close();
  // After an order, the next Buy now starts a fresh one
  if (step === 'done') setTimeout(() => { if (!isOpen) show('order'); }, 700);
  if (lastFocus) lastFocus.focus({ preventScroll: true });
}

// ---------- Delivery details ----------
const FIELDS = { name: 'fName', phone: 'fPhone', email: 'fEmail', address: 'fAddr', city: 'fCity', pin: 'fPin', state: 'fState' };
const digits = v => v.replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '');
const RULES = {
  name: v => v.trim().length >= 2 || 'Enter your full name.',
  phone: v => /^[6-9]\d{9}$/.test(digits(v)) || 'Enter a 10-digit mobile number.',
  email: v => !v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) || 'Check your email address.',
  address: v => v.trim().length >= 6 || 'Enter your house, street and area.',
  city: v => v.trim().length >= 2 || 'Enter your city.',
  pin: v => /^[1-9]\d{5}$/.test(v.trim()) || 'Enter a 6-digit PIN code.',
  state: v => !!v || 'Choose your state.',
};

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

function readCustomer() {
  const v = k => $(FIELDS[k]).value.trim();
  return { name: v('name'), phone: digits(v('phone')), email: v('email'), address: v('address'), city: v('city'), state: v('state'), pin: v('pin') };
}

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
  const lines = cart.lines(), total = formatMoney(grandTotal());
  showError('');
  setBusy(true);
  try {
    // The server prices the order itself: only ids, quantities and the delivery details go out
    const res = await pay({ items: cart.items(), customer, method: m });
    if (res.status === 'cancelled') { showError('Payment cancelled. You have not been charged.'); return; }
    const paid = res.status === 'paid';
    $('doneTitle').textContent = paid ? 'Payment received' : 'Order placed';
    $('doneMsg').textContent = `Thank you, ${customer.name.split(' ')[0]}. ` +
      (paid ? 'Your order is paid and on its way to being packed.' : 'You pay ' + total + ' in cash when it arrives.') +
      (isPreview() ? ' This is a preview, so no order was sent.' : '');
    const rows = [
      ['Order', res.orderId],
      ['Items', lines.map(l => l.qty + ' × ' + l.product.name + ', ' + l.product.variant).join('\n')],
      ['Total', total + (paid ? ', paid by ' + METHODS[m].paidBy : ', cash on delivery')],
      ['Deliver to', `${customer.name}\n${customer.address}, ${customer.city}, ${customer.state} ${customer.pin}\n+91 ${customer.phone}`],
    ];
    $('receipt').innerHTML = rows.map(() => '<div><dt></dt><dd></dd></div>').join('');
    $('receipt').querySelectorAll('div').forEach((d, i) => {
      d.querySelector('dt').textContent = rows[i][0];
      const dd = d.querySelector('dd'); dd.textContent = rows[i][1]; dd.style.whiteSpace = 'pre-line';
    });
    cart.clear();
    show('done');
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
const vv = window.visualViewport;
if (vv) {
  const kb = () => {
    if (!isOpen || vv.scale > 1.05) return;
    const covered = bag.getBoundingClientRect().bottom - (vv.offsetTop + vv.height);
    bag.style.setProperty('--kb', Math.max(0, Math.round(covered)) + 'px');
  };
  vv.addEventListener('resize', kb); vv.addEventListener('scroll', kb);
}
bag.addEventListener('focusin', e => {
  if (!e.target.matches('input:not([type=radio]),textarea,select') || !matchMedia('(pointer:coarse)').matches) return;
  setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
});

cart.subscribe(() => { renderOrder(); renderSummary(); });
renderOrder();
renderSummary();
show('order');
