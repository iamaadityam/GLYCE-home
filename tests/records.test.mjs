// Every pre-order ends up in the database with what is needed to reach the customer, also when something goes wrong on the way.
// Razorpay and Supabase are stand-ins: nothing leaves this computer and no keys are needed.
import { test, mock, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

for (const name of Object.keys(process.env)) if (/^(SUPABASE|GOOGLE|MAIL|RAZORPAY)_|^(OWNER_EMAILS|CRON_SECRET)$/.test(name)) delete process.env[name];
const SECRET = 'a-secret-for-the-tests';
Object.assign(process.env, { RAZORPAY_KEY_ID: 'rzp_test_standin', RAZORPAY_KEY_SECRET: SECRET, SUPABASE_URL: 'https://db.example', SUPABASE_SECRET_KEY: 'a-key-for-the-tests' });

const { PRODUCTS } = await import('../liquid-noir/assets/js/store/catalog.js');
const { countLeft, createOrder, syncOrders, verifyPayment } = await import('../api/_lib/shop.mjs');
const ID = 'edge-2-liquid-noir', pre = PRODUCTS[ID].prebook, DURING = Date.parse(pre.closes) - 864e5;
delete PRODUCTS[ID].soldOut;
const customer = { name: 'Asha Rao', phone: '9876543210', email: 'asha@example.com', address: '12, MG Road, Indiranagar', city: 'Bengaluru', pin: '560001', state: 'Karnataka' };

let n = 0, orders, payments, rows, broken, asked;          // broken: (method, table, body or query) => the status to refuse with
const realFetch = globalThis.fetch, listOf = v => [...decodeURIComponent(v).matchAll(/"([^"]*)"/g)].map(m => m[1]);
before(() => {
  mock.method(console, 'error', () => {});
  globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
    const { host, pathname, search, searchParams: q } = new URL(url), sent = body ? JSON.parse(body) : null;
    if (host === 'api.razorpay.com') {
      const path = pathname.replace('/v1', ''), skip = +(q.get('skip') || 0); asked.push(path);
      if (path === '/payments') return Response.json({ items: payments.slice(skip, skip + 100) });
      if (path === '/orders' && method === 'POST') { const made = { id: 'order_' + ++n, created_at: Math.floor(Date.now() / 1000), ...sent }; orders.push(made); return Response.json(made); }
      if (path === '/orders') return Response.json({ items: orders.slice(skip, skip + 100).map(o => ({ ...o, payments: { items: payments.filter(p => p.order_id === o.id) } })) });
      const one = [...orders, ...payments].find(x => path.endsWith('/' + x.id));
      return one ? Response.json(one) : Response.json({ error: {} }, { status: 404 });
    }
    assert.equal(host, 'db.example', 'only Razorpay and the database are asked');
    const table = pathname.split('/').pop(), refused = broken(method, table, sent || decodeURIComponent(search));
    if (refused) return Response.json({ code: 'XX000' }, { status: refused });
    if (table !== 'orders') return Response.json([]);
    if (method === 'POST') { const added = sent.filter(r => !rows.some(x => x.id === r.id)); rows.push(...structuredClone(added)); return Response.json(added); }
    const id = (q.get('id') || '').replace(/^eq\./, '');
    if (method === 'PATCH') { rows.filter(r => r.id === id && (!q.get('status') || r.status === q.get('status').slice(3))).forEach(r => Object.assign(r, sent)); return new Response(null, { status: 204 }); }
    const by = q.get('razorpay_order_id') ? ['razorpay_order_id', listOf(q.get('razorpay_order_id'))] : /^in\./.test(q.get('id') || '') ? ['id', listOf(q.get('id'))] : null;
    return Response.json(by ? rows.filter(r => by[1].includes(r[by[0]])).map(r => ({ ...r, order_events: [] })) : []);
  };
});
beforeEach(() => { orders = []; payments = []; rows = []; asked = []; broken = () => 0; mock.timers.enable({ apis: ['Date'], now: DURING }); });
test.afterEach(() => mock.timers.reset());
after(() => { globalThis.fetch = realFetch; });

const order = () => createOrder({ items: [{ id: ID, qty: 1 }], customer, total: pre.deposit, method: 'upi' });
const pay = ({ razorpayOrderId }) => { const p = { id: 'pay_' + ++n, order_id: razorpayOrderId, status: 'captured', amount: pre.deposit, amount_refunded: 0, method: 'upi', description: 'Order GLY', created_at: Math.floor(Date.now() / 1000) }; payments.unshift(p); return p; };
const report = (o, p) => verifyPayment({ razorpay_order_id: o.razorpayOrderId, razorpay_payment_id: p.id, razorpay_signature: createHmac('sha256', SECRET).update(o.razorpayOrderId + '|' + p.id).digest('hex') });
const row = o => rows.find(r => r.razorpay_order_id === o.razorpayOrderId);
const reachable = o => { const r = row(o); assert.ok(r, 'the order is in the database'); assert.deepEqual([r.name, r.phone, r.email, r.address, r.city, r.state, r.pin], ['Asha Rao', '+919876543210', 'asha@example.com', '12, MG Road, Indiranagar', 'Bengaluru', 'Karnataka', '560001']); return r.status; };
const settle = () => new Promise(done => setImmediate(() => setImmediate(() => setTimeout(done, 20))));   // the count writes payments down after it has answered

test('whoever gets as far as the payment window is stored, and is pre-booked once they have paid', async () => {
  const o = await order();
  assert.equal(reachable(o), 'payment_started');
  await report(o, pay(o));
  assert.equal(reachable(o), 'pre_ordered');
  assert.equal(row(o).amount_paid, (pre.deposit / 100).toFixed(2));
});

test('someone who closes the page right after paying is found by the next visit', async () => {
  const o = await order(); pay(o);
  assert.equal(await countLeft(pre), pre.limit - 1);
  await settle();
  assert.equal(reachable(o), 'pre_ordered');
});

test('an order made while the database is down is added by the next visit, or by the daily check', async () => {
  broken = () => 503;
  const paid = await order(), unpaid = await order(); pay(paid);
  assert.equal(rows.length, 0);
  await countLeft(pre); await settle();
  assert.equal(rows.length, 0);
  broken = () => 0;
  await countLeft(pre); await settle();                       // it was looked at before, in vain, so it is looked at again
  assert.equal(reachable(paid), 'pre_ordered');
  await syncOrders();
  assert.equal(reachable(unpaid), 'payment_started');
});

test('one order that the database refuses does not hold up the others', async () => {
  const all = []; for (let i = 0; i < 5; i++) all.push(await order());
  all.forEach(pay);
  const bad = row(all[1]).id, real = globalThis.fetch; let blocked = false;
  broken = () => (blocked ? 400 : 0);
  globalThis.fetch = (url, opts = {}) => { blocked = opts.method === 'PATCH' && String(url).includes(encodeURIComponent(bad)); return real(url, opts); };
  try {
    await assert.rejects(syncOrders(), /could not be brought up to date/);    // it still says so
    assert.deepEqual(all.map(o => reachable(o)), ['pre_ordered', 'payment_started', 'pre_ordered', 'pre_ordered', 'pre_ordered']);
  } finally { globalThis.fetch = real; }
  broken = () => 0;
  await syncOrders();
  assert.equal(reachable(all[1]), 'pre_ordered');
});

test('a table that the orders do not need cannot stop the daily check', async () => {
  broken = (method, table) => (table === 'orders' && method === 'POST' ? 503 : 0);
  const o = await order(); pay(o);
  broken = (method, table) => (table === 'ratings' ? 404 : 0);
  await assert.rejects(syncOrders(), /ratings/);
  assert.equal(reachable(o), 'pre_ordered');
});

test('the balance, paid by a payment link, is not looked up at every visit', async () => {
  const o = await order(); await report(o, pay(o));
  const link = { id: 'order_link' + ++n, receipt: o.orderId, amount: 230000, notes: [] }; orders.push(link);
  payments.unshift({ id: 'pay_' + ++n, order_id: link.id, status: 'captured', amount: 230000, amount_refunded: 0, description: 'Balance', created_at: 1 });
  await countLeft(pre); await settle(); asked = [];
  await countLeft(pre); await settle();
  assert.deepEqual(asked.filter(p => p.startsWith('/orders/')), []);
  assert.equal(rows.length, 1);
});
