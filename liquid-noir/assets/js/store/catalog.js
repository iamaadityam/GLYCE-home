// Products the storefront can sell. Prices are in paise (₹2,099 = 209900), the unit Razorpay uses.
// compareAt is the original price, shown struck through next to the price the customer pays.
// These prices are for display only: the server must price every order from its own copy of the catalog,
// so nobody can change the amount from the browser.

export const PRODUCTS = {
  'edge-2-liquid-noir': {
    id: 'edge-2-liquid-noir',
    name: 'Glyce Edge 2.0',
    variant: 'Liquid Noir',
    spec: 'Frosted · 450 × 400 mm',
    price: 209900,
    compareAt: 279900,
    image: 'assets/images/top.jpg',
  },
};

export const product = id => PRODUCTS[id] || null;
