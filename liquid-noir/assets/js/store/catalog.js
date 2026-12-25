// Products the storefront can sell. Prices are in paise (₹2,499 = 249900), the unit Razorpay uses.
// compareAt is the original price, shown struck through next to the price the customer pays.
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
    image: 'assets/images/top.jpg',
  },
};

export const product = id => PRODUCTS[id] || null;
