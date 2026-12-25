// Products the storefront can sell. Prices are in paise (₹2,299 = 229900), the unit Razorpay uses.
// compareAt is the original price, shown struck through next to the price the customer pays.
// prebook means the product isn't out yet: the shopper pays the deposit now, and the rest of the price later, by a payment
// link sent before the pad is dispatched. Take prebook out to sell it normally (docs/PAYMENTS.md, "When it launches").
// The page shows these prices, and the server (api/_lib/shop.mjs) charges them from its own copy of this file, so there is
// one place to change a price and nobody can change the amount from the browser.

export const PRODUCTS = {
  'edge-2-liquid-noir': {
    id: 'edge-2-liquid-noir',
    name: 'Glyce Edge 2.0',
    variant: 'Liquid Noir',
    spec: 'Nano-etched · 450 × 400 mm',
    price: 229900,
    compareAt: 500000,
    prebook: {
      deposit: 19900,                        // for each pad
      limit: 50,                             // pads, counting only those paid for
      opens: '2026-12-25T00:00:00+05:30',    // payments before this are not counted
      closes: '2026-12-30T00:00:00+05:30',   // launch day: no pre-orders from then on
      launch: '30 December',
    },
    image: 'assets/images/top.jpg',
  },
};

export const product = id => PRODUCTS[id] || null;
// What one costs at the checkout: the deposit while it can only be pre-booked, otherwise the price
export const dueNow = p => (p.prebook ? p.prebook.deposit : p.price);
