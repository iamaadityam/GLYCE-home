// Products the storefront can sell. Prices are in paise (₹2,499 = 249900), the unit Razorpay uses.
// compareAt is the original price, shown struck through next to the price the customer pays.
// prebook means the product isn't out yet: the shopper pays the deposit now, and the rest of the price later, by a payment
// link sent before the pad is dispatched. When it closes, the product goes on normal sale by itself (docs/PAYMENTS.md, "When it launches").
// soldOut: true takes the product off sale until it is taken out again.
// The page shows these prices, and the server (api/_lib/shop.mjs) charges them from its own copy of this file, so there is
// one place to change a price and nobody can change the amount from the browser.

export const PRODUCTS = {
  'edge-2-liquid-noir': {
    id: 'edge-2-liquid-noir',
    name: 'Glyce Edge 2.0',
    variant: 'Liquid Noir',
    spec: 'Nano-etched · 450 × 400 mm',
    price: 249900,
    compareAt: 500000,
    prebook: {
      deposit: 19900,                        // for each pad
      limit: 50,                             // pads, counting only those paid for
      opens: '2026-12-25T00:00:00+05:30',    // payments before this are not counted
      closes: '2026-12-31T00:00:00+05:30',   // launch day: from then on it costs its full price, paid at once
      launch: '31 December',
    },
    image: 'assets/images/pad-top.jpg',
  },
};

export const product = id => PRODUCTS[id] || null;

// The pre-booking of a product while it is on, or null once the product is on normal sale. That goes by the clock, until the page has
// heard from the server which of the two it is (heardSale): a shopper's own clock may be wrong.
let heard = null;
export const heardSale = prebooking => { heard = prebooking; };
export const prebookOf = p => (p.prebook && (heard ?? Date.now() < Date.parse(p.prebook.closes)) ? p.prebook : null);
// What one costs at the checkout: the deposit while it can only be pre-booked, otherwise the price
export const dueNow = p => (prebookOf(p) || { deposit: p.price }).deposit;
