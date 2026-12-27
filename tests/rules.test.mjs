// The shop's rules, which the page and the server share: money, delivery dates, delivery details and when the pre-booking ends
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { dueNow, heardSale, prebookOf, product } from '../liquid-noir/assets/js/store/catalog.js';
import { cleanCustomer, problemWith } from '../liquid-noir/assets/js/store/customer.js';
import { dayRange, expected } from '../liquid-noir/assets/js/store/delivery.js';
import { formatMoney } from '../liquid-noir/assets/js/store/money.js';

const pad = product('edge-2-liquid-noir'), launch = Date.parse(pad.prebook.closes);
const at = (time, work) => { mock.timers.enable({ apis: ['Date'], now: time }); try { return work(); } finally { mock.timers.reset(); } };

test('money is written the Indian way, with paise only when there are some', () => {
  assert.equal(formatMoney(249900), '₹2,499');
  assert.equal(formatMoney(12345600), '₹1,23,456');
  assert.equal(formatMoney(19950), '₹199.50');
});

test('until launch day the deposit is due, and from midnight in India the full price', () => {
  assert.equal(at(launch - 1, () => dueNow(pad)), pad.prebook.deposit);
  assert.equal(at(launch, () => dueNow(pad)), pad.price);
});

test('what the server says beats the clock of the shopper', () => {
  try {
    heardSale(false);
    assert.equal(at(launch - 1, () => prebookOf(pad)), null);
    heardSale(true);
    assert.equal(at(launch + 1, () => prebookOf(pad)), pad.prebook);
  } finally { heardSale(null); }
});

test('a pre-order is counted from launch day, any other order from the day it is made', () => {
  assert.deepEqual(expected(launch - 5 * 864e5, pad.prebook), expected(launch, pad.prebook));
  const early = expected(Date.parse('2027-03-01T12:00:00+05:30')), late = expected(Date.parse('2027-03-02T12:00:00+05:30'));
  assert.ok(early.from < late.from && early.from <= early.to);
});

test('the day changes at midnight in India, not in London', () => {
  const before = expected(Date.parse('2027-03-01T23:59:00+05:30')), after = expected(Date.parse('2027-03-02T00:01:00+05:30'));
  assert.notEqual(before.from, after.from);
});

test('delivery dates read naturally', () => {
  assert.equal(dayRange({ from: '2027-01-02', to: '2027-01-06' }), '2 to 6 January');
  assert.equal(dayRange({ from: '2026-12-30', to: '2027-01-03' }), '30 December to 3 January');
  assert.equal(dayRange({ from: '2027-01-04', to: '2027-01-04' }), '4 January');
  assert.equal(dayRange(null), '');
});

const good = { name: 'Asha Rao', phone: '98765 43210', email: 'asha@example.com', address: '12, MG Road, Indiranagar', city: 'Bengaluru', pin: '560001', state: 'Karnataka' };

test('delivery details are tidied, however the mobile number was typed', () => {
  for (const phone of ['9876543210', '+91 98765 43210', '098765-43210', '91 9876543210']) assert.equal(cleanCustomer({ ...good, phone }).phone, '9876543210');
  assert.equal(cleanCustomer({ ...good, name: '  Asha \n Rao ' }).name, 'Asha Rao');
  assert.equal(problemWith(cleanCustomer(good)), '');
});

test('details that no parcel could be sent with are refused', () => {
  for (const wrong of [{ name: '' }, { phone: '12345' }, { phone: '1234567890' }, { email: 'asha@' }, { address: '12' }, { city: '' }, { pin: '056001' }, { pin: '5600' }, { state: '' }]) {
    assert.notEqual(problemWith(cleanCustomer({ ...good, ...wrong })), '', JSON.stringify(wrong));
  }
  assert.notEqual(problemWith(cleanCustomer(null)), '');
});
