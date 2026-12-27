// The shop's server, with a stand-in for Razorpay: nothing leaves this computer and no keys are needed
import { test, mock, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

// Never the real services, whatever is set on this computer
for (const name of Object.keys(process.env)) if (/^(SUPABASE|GOOGLE|MAIL|RAZORPAY)_|^OWNER_EMAILS$/.test(name)) delete process.env[name];
const SECRET = 'a-secret-for-the-tests';
process.env.RAZORPAY_KEY_ID = 'rzp_test_standin';
process.env.RAZORPAY_KEY_SECRET = SECRET;

const { PRODUCTS } = await import('../liquid-noir/assets/js/store/catalog.js');
const { STORE } = await import('../liquid-noir/assets/js/store/config.js');
const { formatMoney } = await import('../liquid-noir/assets/js/store/money.js');
const { POST: order } = await import('../api/orders/index.mjs');
const { POST: quote } = await import('../api/orders/quote.mjs');
const { POST: verify } = await import('../api/payments/verify.mjs');

const ID = 'edge-2-liquid-noir', pad = PRODUCTS[ID], { deposit, limit, closes } = pad.prebook, OFF = 20000;
// These are about a pad that is on sale and delivered free, whatever the catalog and the settings say today
delete pad.soldOut;
STORE.deliveryFee = 0;
const DURING = Date.parse(closes) - 864e5, SINCE = Date.parse(closes) + 864e5;
const customer = { name: 'Asha Rao', phone: '9876543210', email: 'asha@example.com', address: '12, MG Road, Indiranagar', city: 'Bengaluru', pin: '560001', state: 'Karnataka' };

let payments, orders;
const realFetch = globalThis.fetch;
before(() => {
  globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
    const { host, pathname, searchParams } = new URL(url);
    assert.equal(host, 'api.razorpay.com', 'only Razorpay is asked');
    const path = pathname.replace('/v1', '');
    if (path === '/payments') { const skip = +(searchParams.get('skip') || 0); return Response.json({ items: payments.slice(skip, skip + 100) }); }
    if (path === '/orders' && method === 'POST') { const made = { id: 'order_standin' + orders.length, created_at: Math.floor(Date.now() / 1000), ...JSON.parse(body) }; orders.push(made); return Response.json(made); }
    if (path.startsWith('/orders/')) return Response.json({ id: 'order_standin0', receipt: 'GLY-PRE-261226-TEST', amount: deposit });
    if (path.startsWith('/payments/')) return Response.json({ id: 'pay_standin0', status: 'captured', method: 'upi', amount: deposit });
    return Response.json({ error: { description: 'Not in the stand-in: ' + path } }, { status: 404 });
  };
});
beforeEach(() => { payments = []; orders = []; mock.timers.enable({ apis: ['Date'], now: DURING }); });
test.afterEach(() => mock.timers.reset());
after(() => { globalThis.fetch = realFetch; });

const post = async (handler, body, origin = 'https://shop.example') => {
  const res = await handler(new Request('https://shop.example/api/orders', { method: 'POST', headers: { host: 'shop.example', origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  return { status: res.status, ...await res.json() };
};
const buy = (more = {}) => post(order, { items: [{ id: ID, qty: 1 }], customer, total: deposit, method: 'upi', ...more });
const paid = pads => ({ id: 'pay_' + payments.length, order_id: 'order_x', status: 'captured', amount: pads * deposit, amount_refunded: 0, description: 'Order GLY-PRE-X' });

test('a pre-order charges the deposit, and notes the rest and where to send it', async () => {
  const made = await buy();
  assert.equal(made.status, 200);
  assert.equal(orders[0].amount, deposit);
  assert.ok(orders[0].notes.balance.startsWith(formatMoney(pad.price - deposit) + ' '));
  for (const key of ['name', 'email', 'address', 'city', 'state', 'pin']) assert.equal(orders[0].notes[key], customer[key]);
  assert.equal(orders[0].notes.phone, '+919876543210');
  assert.match(made.orderId, /^GLY-PRE-\d{6}-[2-9A-HJKMNP-Z]{4}$/);
});

test('a price changed in the browser is refused', async () => {
  assert.equal((await buy({ total: 100 })).status, 409);
  assert.equal((await buy({ items: [{ id: ID, qty: 1, price: 100 }], total: 100 })).status, 409);
  assert.equal(orders.length, 0);
});

test('odd quantities and unknown products are refused', async () => {
  for (const items of [[], [{ id: ID, qty: 0 }], [{ id: ID, qty: -1 }], [{ id: ID, qty: 1.5 }], [{ id: ID, qty: 11 }], [{ id: 'nothing', qty: 1 }], [{ id: '__proto__', qty: 1 }], [{ id: ID, qty: 1 }, { id: ID, qty: 1 }]]) {
    assert.equal((await buy({ items })).status, 400, JSON.stringify(items));
  }
  assert.equal(orders.length, 0);
});

test('a coupon comes off the balance of a pre-order, never off the deposit', async () => {
  assert.equal((await post(quote, { items: [{ id: ID, qty: 1 }], code: ' adi200 ' })).off, OFF);
  assert.equal((await buy({ code: 'ADI200' })).status, 200);
  assert.equal(orders[0].amount, deposit);
  assert.ok(orders[0].notes.balance.startsWith(formatMoney(pad.price - deposit - OFF) + ' '));
});

test('a coupon counts once for an order, however many pads are in it', async () => {
  assert.equal((await post(quote, { items: [{ id: ID, qty: 3 }], code: 'ADI200' })).off, OFF);
});

test('a code that does not exist is refused', async () => {
  assert.equal((await post(quote, { items: [{ id: ID, qty: 1 }], code: 'FREE' })).status, 400);
  assert.equal((await buy({ code: 'FREE' })).status, 409);
  assert.equal(orders.length, 0);
});

test('no more pads can be pre-booked than there are', async () => {
  payments = [paid(limit - 1)];
  assert.equal((await buy({ items: [{ id: ID, qty: 2 }], total: 2 * deposit })).status, 409);
  assert.equal((await buy()).status, 200);
  payments = [paid(limit)];
  assert.equal((await buy()).status, 409);
});

test('a refund frees the place again', async () => {
  payments = [paid(limit - 1), { ...paid(1), id: 'pay_back', status: 'refunded', amount_refunded: deposit }];
  assert.equal((await buy()).status, 200);
});

test('since launch day the full price is paid at once, less the coupon', async () => {
  mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: SINCE });
  assert.equal((await buy()).status, 409, 'a page still showing the deposit has to be reloaded');
  assert.equal((await buy({ total: pad.price })).status, 200);
  assert.equal((await buy({ total: pad.price - OFF, code: 'ADI200' })).status, 200);
  assert.deepEqual(orders.map(o => o.amount), [pad.price, pad.price - OFF]);
  assert.equal(orders[0].notes.balance, undefined);
});

test('only the shop itself can place an order', async () => {
  const items = [{ id: ID, qty: 1 }];
  assert.equal((await post(order, { items, customer, total: deposit }, 'https://elsewhere.example')).status, 403);
  assert.equal(orders.length, 0);
});

test('a payment counts only with the signature of Razorpay', async () => {
  const ids = { razorpay_order_id: 'order_standin0', razorpay_payment_id: 'pay_standin0' }, sign = text => createHmac('sha256', SECRET).update(text).digest('hex');
  const real = await post(verify, { ...ids, razorpay_signature: sign('order_standin0|pay_standin0') });
  assert.equal(real.status, 'paid');
  for (const razorpay_signature of ['', 'f'.repeat(64), sign('order_standin0|pay_another')]) assert.match((await post(verify, { ...ids, razorpay_signature })).error, /could not be confirmed/);
});

test('nothing is sold while the pad is sold out', async () => {
  pad.soldOut = true;
  try { assert.equal((await buy()).status, 409); } finally { delete pad.soldOut; }
  assert.equal(orders.length, 0);
});

test('an order that could not be delivered is refused before anyone pays', async () => {
  assert.equal((await buy({ customer: { ...customer, pin: '' } })).status, 400);
  assert.equal(orders.length, 0);
});

test('only payments for a pre-order take a place', async () => {
  payments = [paid(limit - 1), { ...paid(1), id: 'pay_failed', status: 'failed' }, { ...paid(1), id: 'pay_link', description: '#link' }];
  assert.equal((await buy()).status, 200);
  payments = [paid(limit - 1), { ...paid(1), id: 'pay_waiting', status: 'authorized' }];
  assert.equal((await buy()).status, 409);
});

test('once signing in is set up, nobody can order without', async () => {
  const set = { SUPABASE_URL: 'https://database.example', SUPABASE_SECRET_KEY: 'x', GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: 'x' };
  Object.assign(process.env, set);
  try { assert.equal((await buy()).status, 401); } finally { for (const name in set) delete process.env[name]; }
});
