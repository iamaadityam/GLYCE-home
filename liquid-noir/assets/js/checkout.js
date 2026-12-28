// Buy now, or Pre-book: a full-screen glass sheet in four steps (order, delivery, payment, done). The site sells one product,
// so every such button opens straight onto it; the shopper picks how many and checks out. While the product is a pre-order
// (prebook in store/catalog.js), the deposit is paid here and the summary says when the rest is due.
// Where the shop has Google sign-in set up, the shopper signs in between the order and the delivery details.
// UI only. The order lives in store/cart.js, prices in store/catalog.js, the rules for the delivery details in
// store/customer.js, and paying is handed to store/payments (Razorpay, or a preview that charges nothing: see config.js).
import { cart } from './store/cart.js';
import { product, prebookOf, heardSale, dueNow as dueEach } from './store/catalog.js';
import { expectedFor, dayRange } from './store/delivery.js';
import { formatMoney } from './store/money.js';
import { cleanCustomer, RULES } from './store/customer.js';
import { api } from './store/api.js';
import { pay, METHODS, PAID_BY, isPreview } from './store/payments/index.js';
import { STORE } from './store/config.js';

const $ = id => document.getElementById(id);
const bag = $('bag'), bmain = $('bmain'), form = $('order'), next = $('bNext'), back = $('bBack'), err = $('oErr');
const STEPS = ['order', 'details', 'pay', 'done'];
let step = 'order', to = step, busy = false, isOpen = false, lastFocus = null, swap = 0;   // to: the step on its way in, until it is there

// ---------- Money ----------
const fee = () => (cart.count() ? STORE.deliveryFee || 0 : 0);
// A button that can't do what was asked shakes its head
function no(b) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); }
bag.addEventListener('animationend', e => { if (e.animationName === 'no') e.target.classList.remove('no'); });
const listTotal = () => cart.lines().reduce((n, l) => n + (l.product.compareAt || l.product.price) * l.qty, 0);
let coupon = null;                           // { code, off }: a code the shop has said is good, and what it takes off the whole order
const off = () => (coupon && cart.count() ? coupon.off : 0);
const grandTotal = () => cart.total() + fee() - off();
const pre = () => { const l = cart.lines()[0]; return l ? prebookOf(l.product) : null; };
// What is paid here: the deposits, which a coupon leaves as they are, or else everything
const dueNow = () => (pre() ? cart.lines().reduce((n, l) => n + dueEach(l.product) * l.qty, 0) : grandTotal());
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
// The quantity rolls up or down to its new number, once
let counts = {};
const rolled = l => { const was = counts[l.id]; return !was || was === l.qty ? '' : ` class="${l.qty > was ? 'up' : 'down'}"`; };
function renderOrder() {
  const lines = cart.lines();
  // Keep focus on the button that was pressed when the lines are redrawn
  const a = document.activeElement, keep = a && a.dataset.act && a.closest('.bline') ? [a.closest('.bline').dataset.id, a.dataset.act] : null;
  $('lines').innerHTML = lines.map((l, i) => `
    <div class="bline fold" data-id="${l.id}" style="--i:${i + 1}">
      <div class="binfo"><strong>${l.product.name}</strong><span>${l.product.variant}${l.product.spec ? ' · ' + l.product.spec : ''}</span></div>
      ${priceHtml(l.product.price * l.qty, (l.product.compareAt || 0) * l.qty)}
      <div class="bctl">
        <div class="qty" role="group" aria-label="Quantity"><button type="button" data-act="dec" aria-label="One fewer"${l.qty <= 1 ? ' disabled' : ''}>−</button><output aria-live="polite"${rolled(l)}><i>${l.qty}</i></output><button type="button" data-act="inc" aria-label="One more"${l.qty >= most ? ' disabled' : ''}>+</button></div>
      </div>
    </div>`).join('');
  counts = Object.fromEntries(lines.map(l => [l.id, l.qty]));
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
  $('sCode').textContent = coupon ? coupon.code : '';
  $('sOff').textContent = '−' + formatMoney(off());
  $('sOff').parentElement.hidden = !off();
  $('sOff').closest('.sum').classList.toggle('cut', !!off());
  if (coupon) sayCoupon(couponWords());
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
  next.classList.remove('load', 'ok');
  next.disabled = step !== 'done' && (!cart.count() || !!full);
  next.classList.toggle('off', step === 'signin' && mustSignIn());   // the way on is the Google button
  // The amount drops out of "Place order" on the narrowest phones (the total sits just above the button)
  next.innerHTML = step === 'order' || step === 'signin' || step === 'details' ? 'Continue'
    : METHODS[method()] && !METHODS[method()].online ? 'Place order<span class="ctap">&nbsp;· ' + formatMoney(dueNow()) + '</span>'
    : 'Pay ' + formatMoney(dueNow());
  bag.querySelectorAll('.ptile').forEach(t => t.classList.toggle('sel', t.querySelector('input').checked));
}

// Beside the steps: Back slides in next to Continue on the steps after the first, and the summary opens to show what is being
// bought on every step but the first (.shut).
function renderSide() {
  // inert keeps Back out of reach while it is folded away (the attribute, so the styles see it in browsers without inert too)
  const away = step === 'order' || step === 'done';
  back.toggleAttribute('inert', away);
  back.tabIndex = away ? -1 : 0;
  bag.classList.toggle('shut', step === 'order');
}

// When it should arrive, wherever that is said: worked out again each time, as the page may have been open for days
const sold = product((document.querySelector('[data-buy]') || { dataset: {} }).dataset.buy);
const eta = () => dayRange(sold && expectedFor(sold));
function renderEta() { document.querySelectorAll('[data-eta]').forEach(e => { if (e.textContent !== eta()) e.textContent = eta(); }); }
renderEta();

function renderShipTo() {
  const c = readCustomer();
  $('shipTo').innerHTML = '<b>Deliver to</b><p></p><p class="due"></p><button class="rm" type="button" data-goto="details">Edit</button>';
  $('shipTo').querySelector('p').textContent =
    `${c.name} · +91 ${c.phone}\n${c.address}, ${c.city}, ${c.state} ${c.pin}`;
  $('shipTo').querySelector('p').style.whiteSpace = 'pre-line';
  $('shipTo').querySelector('.due').textContent = 'Estimated delivery: ' + eta();
}

// ---------- Steps ----------
// Each step's rows fold in one after another; between steps the old rows fold away first.
async function show(s) {
  const my = ++swap, from = bag.querySelector('.bstep.on');
  to = s;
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
  [...el.querySelectorAll('.fold')].filter(f => !f.hidden).forEach((f, i) => { if (!f.classList.contains('bline')) f.style.setProperty('--i', i); });
  if (s === 'pay') renderShipTo();
  const at = STEPS.indexOf(s === 'signin' ? 'details' : s);   // signing in is the way into the delivery details, not a step of its own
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
  // Continue isn't there while signing in, so the keyboard's place moves to the title of the step that comes in
  if (isOpen && (s === 'signin' || (from && from.dataset.step === 'signin'))) lead();
  // These change size as they move, so they start once the new step, the heavier work, has been drawn
  if (!isOpen) renderSide();
  else requestAnimationFrame(() => requestAnimationFrame(() => { if (my === swap) renderSide(); }));
}

function showError(msg) { err.textContent = msg; err.hidden = !msg; }
function lead() {
  const title = bag.querySelector('.bstep.on .bh');
  if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
}

// ---------- Open and close ----------
// Same stairs as the menu; the content waits for the panes (--d0) on the way in.
// The menu's five panes, rising from the bottom instead of dropping from the top. --mw/--mh place the print across them.
if (window.glyceScrollbar) window.glyceScrollbar($('bbar'), bmain);
function sizeSheet() { const w = bag.clientWidth, h = bag.clientHeight; bag.style.setProperty('--mw', w + 'px'); bag.style.setProperty('--mh', h + 'px'); }
addEventListener('resize', () => { if (isOpen) sizeSheet(); });

function open(at = 'order') {
  init();
  renderEta();
  if (isOpen) { show(at); return; }
  if (at !== 'order') show(at);              // straight there: the sheet is still closed, so no step has to fold away first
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
  setTimeout(() => { if (!isOpen) return; if (at === 'order') $('bclose').focus({ preventScroll: true }); else lead(); }, 450);
  checkAgain(); lookAgain();
  if (!me.user && Date.now() - asked > 15e3) ask();     // they may have signed in on the orders page since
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
  if (first) { first.focus(); no(next); return false; }
  return true;
}

// ---------- Coupon ----------
// Only the server knows which codes are good and what they take off. It is asked when a code is applied, and again when the quantity
// changes or the sheet is opened, and it checks once more when the order is placed. The code is kept for this browser session.
const COUPON = 'glyce.coupon.v1', cIn = $('cCode'), cBtn = $('cBtn'), cSays = $('cSays');
let applying = null, asks = 0, appliedAt = 0, refused = '', counted = 0, soon = 0;   // refused: a code the shop turned down, still in the field

function sayCoupon(msg, bad = false) {
  if (cSays.textContent !== msg) cSays.textContent = msg;   // (it is read out each time it is written)
  cSays.classList.toggle('bad', bad);
  if (bad) cIn.setAttribute('aria-invalid', 'true'); else cIn.removeAttribute('aria-invalid');
}
function setCoupon(c) {
  coupon = c;
  try { if (c) sessionStorage.setItem(COUPON, JSON.stringify(c)); else sessionStorage.removeItem(COUPON); } catch { /* storage off */ }
  renderCoupon();
  renderSummary();
}
function renderCoupon() {
  if (coupon) cIn.value = coupon.code;
  cIn.readOnly = !!(coupon || applying);
  $('coup').classList.toggle('on', !!coupon);
  cBtn.classList.toggle('load', !!applying);
  cBtn.innerHTML = applying ? 'Checking' : (coupon ? 'Remove' : 'Apply') + '<span class="vh"> coupon</span>';
}
// What it does to the amounts: during pre-booking nothing changes about what is paid now, so say where the money comes off
const couponWords = () => `${formatMoney(off())} off. ` + (dueLater() ? `${formatMoney(dueNow())} now, ${formatMoney(dueLater())} before dispatch.` : `You pay ${formatMoney(dueNow())}.`);

// Resolves to whether there is a good code on the order afterwards
function applyCoupon() {
  if (applying) return applying;
  const code = cIn.value.trim();
  if (!code) { sayCoupon('Type your code first.', true); no(cBtn); cIn.focus(); return Promise.resolve(false); }
  sayCoupon('');
  asks++;
  applying = (api.quote ? api.quote({ items: cart.items(), code }) : Promise.reject(new Error('Please reload the page to use a code.'))).then(c => {
    applying = null; refused = ''; appliedAt = Date.now();
    setCoupon({ code: c.code, off: c.off });
    // On a phone, put the keyboard away: the amounts are under it
    if (document.activeElement === cIn && matchMedia('(pointer:coarse)').matches) cIn.blur();
    return true;
  }, x => { applying = null; refused = x.coupon ? code : ''; renderCoupon(); sayCoupon(x.message, true); no(cBtn); return false; });
  renderCoupon();
  return applying;
}
function dropCoupon(msg) {
  asks++;
  refused = msg ? cIn.value : '';
  if (!msg) cIn.value = '';
  setCoupon(null);
  sayCoupon(msg || 'Coupon removed.', !!msg);
}
// Quietly. If it can't be asked just now the coupon stays: the server has the last word when the order is placed.
async function checkAgain() {
  clearTimeout(soon);
  if (!coupon || !cart.count() || !api.quote) return;
  const my = ++asks, was = coupon;
  try {
    const c = await api.quote({ items: cart.items(), code: was.code });
    if (my === asks && !busy && (c.code !== was.code || c.off !== was.off)) setCoupon({ code: c.code, off: c.off });
  } catch (x) {
    if (my !== asks || busy || !x.coupon) return;
    dropCoupon(x.message);
    if (isOpen && to !== 'pay' && to !== 'done') showError(`${was.code} has been taken off. ${x.message}`);   // the field isn't on this step
  }
}
$('coup').addEventListener('submit', e => {
  e.preventDefault();
  if (busy) return;
  if (!coupon) applyCoupon();
  else if (Date.now() - appliedAt > 600) dropCoupon();   // (not on the second half of a double click)
});
cIn.addEventListener('keydown', e => { if (e.key === 'Enter' && coupon) e.preventDefault(); });   // Enter applies a code, but doesn't take it off
cIn.addEventListener('input', () => { if (cSays.textContent) sayCoupon(''); });
$('sDrop').addEventListener('click', () => { dropCoupon(); (to === 'pay' ? cIn : next).focus({ preventScroll: true }); });
try {
  const c = JSON.parse(sessionStorage.getItem(COUPON) || 'null');
  if (c && typeof c.code === 'string' && c.off > 0) coupon = { code: c.code, off: c.off };
} catch { /* nothing kept */ }
renderCoupon();

// ---------- Signing in ----------
// With Google, if the shop has that set up: api/me says so, and who is signed in. It is asked in the background and nothing waits
// for the answer. Until it is there, and if there is none, the checkout works without signing in; should the server then
// want it after all, placing the order leads here.
let me = { login: false, user: null, details: null }, asked = 0, asking = null, era = 0;
const mustSignIn = () => me.login && !me.user;
const WHY = {
  cancelled: 'Sign-in was cancelled. Try again whenever you’re ready.',
  failed: 'That sign-in didn’t go through. Please try again.',
  off: 'Google sign-in isn’t available just now. You can continue without it, or try again in a moment.',
  needed: 'You’re not signed in, so the order hasn’t been placed. Everything you typed is kept.',
  offline: 'You’re offline. Connect to the internet, then try again.',
};
let why = '';
function sayWhy(reason) { why = reason; $('signWhy').textContent = WHY[why] || ''; $('signWhy').hidden = !why; }

// The step after this one, or signing in first
const onTo = s => { if (mustSignIn()) { sayWhy(''); show('signin'); } else show(s); };

function ask() {
  if (asking) return asking;
  asked = Date.now();
  const was = era;
  // (just after an update, on a slow connection, the service worker may still hand out an api.js from before it could ask this)
  return (asking = (api.me ? api.me() : Promise.resolve(null)).then(now => {
    asking = null;
    if (was !== era) return;                 // signed out while it was on its way
    if (!now) { renderWho(); return; }
    if (me.user && (!now.user || now.user.email !== me.user.email)) forget();
    me = now;
    fillIn();
    renderWho();
    if (!isOpen || busy) return;
    if (to === 'signin') {
      if (me.user) show('details');
      else { if (why === 'off' && me.login) sayWhy('failed'); renderCta(); }
    } else if (to === 'details' && unsure && mustSignIn() && !form.contains(document.activeElement)) { sayWhy(tried ? 'failed' : ''); show('signin'); }
    unsure = false;
  }));
}

function renderWho() {
  $('signedAs').hidden = $('doneTrack').hidden = !me.user;
  $('signedAs').classList.remove('wait');
  $('signedAs').querySelector('b').textContent = me.user ? me.user.email : '';
}

// What the shop knows of the person signed in: as they gave it with their last order, or else from their Google account
const known = k => String((me.details && me.details[k]) || (me.user && me.user[k]) || '');
function fillIn() {
  if (!me.user) return;
  for (const k in FIELDS) {
    const el = $(FIELDS[k]), v = known(k);
    if (el.value || !v || el === document.activeElement) continue;
    el.value = v;
    if (el.value !== v) el.value = '';       // a state that isn't on the list, say
    check(k, false);
  }
  remember();
}
// ...and takes it out of the form again for the next person. Anything they typed that is different stays.
function forget() {
  const c = readCustomer();
  for (const k in FIELDS) if (c[k] && (c[k] === known(k) || (me.user && c[k] === me.user[k]))) { $(FIELDS[k]).value = ''; check(k, false); }
  remember();
}
function signedOut() { era++; me = { login: true, user: null, details: null }; renderWho(); }

$('notYou').addEventListener('click', async () => {
  const b = $('notYou');
  if (b.getAttribute('aria-disabled')) return;
  b.setAttribute('aria-disabled', 'true');
  try {
    await api.signOut();
    forget(); signedOut();
    if (!busy) { sayWhy(''); show('signin'); }
  } catch (x) { showError(x.message); } finally { b.removeAttribute('aria-disabled'); }
});

// Google returns to ?checkout=details, with &signin=cancelled, failed or off if it didn't work out. The address is cleaned at
// once, so that a reload or a bookmark opens the page as usual. TRIED notes that they went to Google from here: if nobody is
// signed in when they come back, it failed all the same (the browser didn't keep the cookie, most likely).
const TRIED = 'glyce.signin', query = new URLSearchParams(location.search);
const returned = query.has('signin') || query.get('checkout') === 'details';
let tried = false, unsure = false;           // unsure: the sheet opened on the delivery details before it was known who is signed in
if (query.has('signin')) why = ['cancelled', 'off'].includes(query.get('signin')) ? query.get('signin') : 'failed';
if (query.has('signin') || query.has('checkout')) {
  query.delete('signin'); query.delete('checkout');
  const rest = query.toString();
  history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
}
try { tried = !!sessionStorage.getItem(TRIED); sessionStorage.removeItem(TRIED); } catch { /* storage off */ }

$('gBtn').addEventListener('click', e => {
  if (navigator.onLine === false) { e.preventDefault(); sayWhy('offline'); return; }
  remember();
  try { sessionStorage.setItem(TRIED, '1'); } catch { /* storage off */ }
});
// Signed in meanwhile, in another tab, or looking at this page again after going to Google and back
document.addEventListener('visibilitychange', () => { if (!document.hidden && isOpen && to === 'signin') ask(); });
addEventListener('pageshow', e => { if (e.persisted) { ask(); lookAgain(); } });

// Google signs nobody in inside another app's own browser (Instagram's, say): it shows an error instead. There the page has to be
// opened in a real browser first. An app's browser on an iPhone gives itself away by leaving out Safari's name, as the installed app does.
const UA = navigator.userAgent;
const inApp = /Instagram|FBA[NV]|FB_IAB|FBIOS|Messenger|Snapchat|Twitter|LinkedInApp|Pinterest|MicroMessenger|musical_ly|Bytedance|TikTok|Telegram|\bLine\/|; wv\)/i.test(UA)
  || (/iP(hone|ad|od)/.test(UA) && !/Safari\//.test(UA) && !navigator.standalone);
$('gWrap').hidden = $('gNote').hidden = inApp;
$('inApp').hidden = !inApp;
$('copyLink').addEventListener('click', async () => {
  const link = location.origin + location.pathname;
  let ok = true;
  try { await navigator.clipboard.writeText(link); } catch {
    // Not every app's browser lets a page do that: select the address and copy it the old way
    const t = document.createElement('textarea');
    t.value = link; t.readOnly = true; t.className = 'vh';
    $('inApp').append(t); t.select(); t.setSelectionRange(0, link.length);
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    t.remove(); $('copyLink').focus({ preventScroll: true });
  }
  if (ok) {
    const b = $('copyLink');
    b.textContent = 'Copied'; b.classList.add('ok');
    clearTimeout(b.back); b.back = setTimeout(() => { b.textContent = 'Copy link'; b.classList.remove('ok'); }, 2400);
  }
  $('copied').textContent = ok ? 'Link copied. Paste it into Chrome or Safari.' : 'The link couldn’t be copied. The address is ' + link;
});

// ---------- Paying ----------
function setBusy(on) {
  busy = on;
  next.disabled = on; back.disabled = on; $('bclose').disabled = on;
  bag.querySelectorAll('input,textarea,select,.qty button,.rm,#cBtn').forEach(el => { el.disabled = on; });
  if (on) { next.textContent = 'Processing'; next.classList.add('load'); } else { renderOrder(); renderCta(); }
}

async function placeOrder() {
  if (busy || !cart.count()) return;
  if (!detailsOk()) { show('details'); return; }
  // A code typed but not applied: they mean to use it. If it is no good they are told, and can go on without it.
  if (applying || (!coupon && cIn.value.trim() && cIn.value.trim() !== refused)) {
    if (!await applyCoupon()) { cIn.focus(); return; }
    if (busy || !isOpen || to !== 'pay') return;
  }
  const m = method(), customer = readCustomer(), mine = coupon;
  const lines = cart.lines(), total = formatMoney(dueNow()), owed = dueLater(), launch = owed && pre().launch;
  showError('');
  setBusy(true);
  try {
    // The server prices the order itself. The total goes along so that it can tell if this page is showing an old price.
    const res = await pay({ items: cart.items(), customer, method: m, total: dueNow(), code: mine ? mine.code : undefined });
    if (res.status === 'cancelled') { showError('Payment cancelled. You have not been charged.'); return; }
    const paid = res.status === 'paid', less = !mine ? 0 : Number.isInteger(res.off) ? res.off : mine.off;   // the server's word for what came off
    const later = owed ? formatMoney(owed + (mine ? mine.off - less : 0)) : '';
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
      ...(less ? [['Coupon', `${mine.code}, ${formatMoney(less)} off`]] : []),
      [later ? 'Paid now' : 'Total', total + (later && !isPreview() ? ' by ' + (PAID_BY[res.paidBy] || METHODS[m].paidBy) : later ? '' : paid ? ', paid by ' + (PAID_BY[res.paidBy] || METHODS[m].paidBy) : ', cash on delivery')],
      ...(later ? [['Still to pay', later + ', by payment link before dispatch']] : []),
      ...(dayRange(res.expected) ? [['Delivery', 'Estimated ' + dayRange(res.expected)]] : []),
      ['Deliver to', `${customer.name}\n${customer.address}, ${customer.city}, ${customer.state} ${customer.pin}\n+91 ${customer.phone}`],
    ];
    $('receipt').innerHTML = rows.map(() => '<div><dt></dt><dd></dd></div>').join('');
    $('receipt').querySelectorAll('div').forEach((d, i) => {
      d.querySelector('dt').textContent = rows[i][0];
      const dd = d.querySelector('dd'); dd.textContent = rows[i][1]; dd.style.whiteSpace = 'pre-line';
    });
    askRating(me.user && api.rate && !isPreview() && !res.unconfirmed ? res.orderId : '');
    next.textContent = paid ? 'Paid' : 'Placed'; next.classList.replace('load', 'ok');
    try { await show('done'); } catch { /* the order is placed, whatever happens to the page */ }
    cart.clear();                            // only now, or the summary would show an empty order on its way out
    $('doneClose').focus({ preventScroll: true });
  } catch (x) {
    if (x.signIn) { signedOut(); sayWhy('needed'); show('signin'); }
    else if (x.coupon && mine) { dropCoupon(x.message); showError(`${mine.code} has been taken off. ${x.message} You have not been charged.`); }
    else {
      // Things have changed since the page was opened (launch day has come, or the last pre-orders went): show how they are now
      const news = x.status === 409 && await checkRoom(true, true);
      showError(news ? news + ' You have not been charged.' : x.message || 'Something went wrong. You have not been charged.');
    }
  } finally {
    setBusy(false);
    if (postponed) { postponed = false; checkRoom(true); }
  }
}

// ---------- "How was ordering?" ----------
// After an order, for someone signed in: five stars (ordinary radio buttons), then a few words if they like, and Send. They can do it
// again as often as they want, here or on their orders page. Drawn like the ones there.
const STAR = '<path d="M12 2.9l2.56 6.48 6.95.43-5.37 4.44 1.74 6.74L12 17.25 6.12 20.99l1.74-6.74-5.37-4.44 6.95-.43z"/>';
$('stars').insertAdjacentHTML('beforeend', [1, 2, 3, 4, 5].map(n =>
  `<label style="--i:${n - 1}"><input type="radio" name="stars" value="${n}"><svg class="star" viewBox="0 0 24 24" aria-hidden="true">${STAR}${STAR}</svg><span class="vh">${n} star${n > 1 ? 's' : ''}</span></label>`).join(''));
const stars = [...$('stars').querySelectorAll('label')], starred = () => +($('rate').querySelector('input:checked') || { value: 0 }).value;
const paint = n => stars.forEach((l, i) => l.querySelector('svg').classList.toggle('on', i < n));
let rating = '', sending = false;            // rating: the number of the order that the stars are for
// The whole of it into view: what unfolds under the stars would be below the edge of a phone
const seeRating = () => requestAnimationFrame(() => $('rate').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }));
function sayRating(msg, bad = false) { $('rateSays').textContent = msg; $('rateSays').classList.toggle('bad', bad); if (msg) seeRating(); }

function askRating(id) {
  rating = id;
  $('rate').hidden = !id;
  $('rate').reset(); paint(0); sayRating('');
  $('rateMore').hidden = $('rateAgain').hidden = true;
}
function openRating() {
  sayRating(''); $('rateAgain').hidden = true;
  if (!$('rateMore').hidden) return;
  $('rateMore').hidden = false;
  seeRating();
}
$('stars').addEventListener('change', () => { paint(starred()); openRating(); });
// With a mouse, the stars up to the one it is on light up
stars.forEach((l, i) => l.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && !sending) paint(i + 1); }));
$('stars').addEventListener('pointerleave', () => paint(starred()));
$('rateAgain').addEventListener('click', () => { openRating(); $('rate').querySelector('input:checked').focus({ preventScroll: true }); });
$('rate').addEventListener('submit', async e => {
  e.preventDefault();
  if (sending || !starred()) return;
  const id = rating, send = $('rateSend');
  sending = true; sayRating(''); $('stars').disabled = true; send.textContent = 'Sending'; send.classList.add('load'); send.setAttribute('aria-disabled', 'true');
  let failed = '';
  try { await api.rate({ id, stars: starred(), comment: $('rateSay').value.trim() }); } catch (x) { failed = x.message; }
  sending = false; $('stars').disabled = false; send.textContent = 'Send'; send.classList.remove('load'); send.removeAttribute('aria-disabled');
  if (id !== rating) return;                 // closed meanwhile, and on to another order
  if (failed) { sayRating(failed, true); no(send); return; }
  $('rateMore').hidden = true; $('rateAgain').hidden = false;
  sayRating('Thank you. That helps us.');
  if (isOpen) $('rateAgain').focus({ preventScroll: true });
});

// ---------- Wiring ----------
next.addEventListener('click', () => {
  if (step === 'order') onTo('details');
  else if (step === 'signin') show('details');
  else if (step === 'details') { if (detailsOk()) onTo('pay'); }
  else if (step === 'pay') placeOrder();
});
form.addEventListener('submit', e => { e.preventDefault(); if (detailsOk()) onTo('pay'); });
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
function choose(id) {
  if (cart.items().some(i => i.id !== id)) cart.clear();
  if (!cart.count()) cart.add(id, 1);
}
document.querySelectorAll('[data-buy]').forEach(b => {
  b.setAttribute('aria-haspopup', 'dialog');
  b.setAttribute('aria-controls', 'bag');
  b.addEventListener('click', () => {
    const id = b.dataset.buy;
    if (!product(id)) return;
    choose(id);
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

cart.subscribe(() => {
  renderOrder(); renderSummary();
  // Another quantity: ask about the coupon again, once they have stopped pressing
  const n = cart.count();
  if (coupon && n && n !== counted) { clearTimeout(soon); soon = setTimeout(checkAgain, 400); }
  counted = n;
});

// ---------- Pre-booking, or normal sale ----------
// Which of the two it is goes by this clock at first (.live in index.html, prebookOf in catalog.js), and then by what the shop says: the
// clock may be wrong, or the page open since yesterday. The shop is asked when the page opens, at midnight on launch day, and when
// the page or the sheet is looked at again after a while. A payment under way is left alone (the server checks for itself).
// Pre-orders are also limited: once all have been taken the buttons say so, and when few are left, an order can't ask for more.
const html = document.documentElement, CLOSES = sold && sold.prebook ? Date.parse(sold.prebook.closes) : 0;
const buys = [...document.querySelectorAll('[data-buy]')].map(b => ({ b, words: b.innerHTML }));
let lookedAt = 0, postponed = false;

// fresh: not an answer kept from a few seconds ago. paying: from within placeOrder, whose payment has just been turned down.
// Resolves to what to tell the shopper if something about their order has changed.
async function checkRoom(fresh, paying) {
  if (!sold) return '';
  const before = lookedAt;
  lookedAt = Date.now();
  // (just after an update, on a slow connection, the service worker may still hand out an api.js from before it could ask this)
  let now = CLOSES && api.sale ? await api.sale(fresh) : null;
  // Right after midnight that can be an answer from before it
  if (now && !fresh && (now.left === null) !== (Date.now() >= CLOSES)) now = await api.sale(true) || now;
  if (busy && !paying) { postponed = true; return ''; }
  const was = prebookOf(sold), had = cart.count(), own = [full, fewer];
  if (now) heardSale(now.left !== null);
  else if (before < CLOSES && Date.now() >= CLOSES) heardSale(null);   // no answer, and the last one was from before midnight: by the clock
  const pre = prebookOf(sold), turned = !pre !== !was, left = pre && now ? now.left : null, all = most;
  html.classList.toggle('live', !pre);
  if (now || !pre) {
    full = sold.soldOut ? 'It’s sold out just now.' : left === 0 ? `All ${pre.limit} pre-orders have been taken.` : '';
    most = left === null ? STORE.maxQty : Math.min(STORE.maxQty, Math.max(1, left));
    fewer = left === null || left >= STORE.maxQty ? '' : had > most ? `Only ${left} pre-order${left > 1 ? 's are' : ' is'} left.` : fewer;
  }
  buys.forEach(({ b, words }) => {
    if (b.disabled === !!full) return;
    b.disabled = !!full; b.classList.toggle('gone', !!full);
    if (full) b.textContent = 'Sold out'; else b.innerHTML = words;
  });
  cart.items().forEach(i => { if (i.qty > most) cart.setQty(i.id, most); });
  if (turned) { renderOrder(); renderSummary(); renderEta(); if (step === 'pay') renderShipTo(); checkAgain(); }
  else if (cart.count() && most !== all) renderOrder();   // only then: redrawing would swallow a press on + under way
  const news = !turned || full ? (had > cart.count() ? `${fewer} Your order is now for ${cart.count()}.` : '')
    : pre ? `Pre-orders are still open, so you pay ${formatMoney(dueNow())} now and the rest before dispatch.`
    : 'Edge 2.0 is out now, so it’s paid in full when you order.';
  // The sheet may be open already, or a step further. What it says about a payment that has just failed stays, in front.
  if (step !== 'done' && (full || (fewer && (fewer !== own[1] || step === 'order')) || (turned && isOpen))) {
    const msg = full || (turned ? news : fewer), now = err.hidden ? '' : err.textContent;
    showError(!now || own.includes(now) || now.includes(msg) ? msg : now + ' ' + msg);
  }
  if (step !== 'done') renderCta();
  return full ? '' : news;
}
function lookAgain() { if (!busy && Date.now() - lookedAt > 6e4) checkRoom(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) lookAgain(); });
{ const wait = CLOSES - Date.now(); if (wait > 0 && wait < 2 ** 31) setTimeout(() => checkRoom(true), wait + 1000); }

// Filled in ready for the first Buy now, but not while the tiles this page opened under are still clearing
let filled = false;
function init() { if (filled) return; filled = true; renderOrder(); renderSummary(); show('order'); }
if (returned) {
  if (why && why !== 'off') me.login = true;   // it must be on, to have sent them to Google
  ask();
}
(window.glyceArrived || Promise.resolve()).then(async () => {
  init(); checkRoom();
  if (!returned) { ask(); return; }
  // Back from Google: the sheet opens where they left it, once its panes have their picture (or a moment later, whichever is first)
  const buy = document.querySelector('[data-buy]'), print = new Image();
  if (buy && product(buy.dataset.buy)) choose(buy.dataset.buy);
  print.src = 'assets/images/top.jpg';
  await Promise.race([print.decode ? print.decode().catch(() => {}) : 0, new Promise(r => setTimeout(r, 400))]);
  if (isOpen) return;
  let at = why ? 'signin' : 'details';
  if (me.user) at = 'details';
  else if (mustSignIn()) { if (at === 'details') why = tried ? 'failed' : ''; else if (why === 'off') why = 'failed'; at = 'signin'; }
  else if (at === 'details' && asking) { unsure = true; $('signedAs').hidden = false; $('signedAs').classList.add('wait'); }   // its place, until the answer is in
  sayWhy(why);
  open(at);
});
