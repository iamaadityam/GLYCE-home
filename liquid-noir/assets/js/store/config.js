// Store settings, used by the page and by the server (api/_lib/shop.mjs). See docs/PAYMENTS.md.
// Everything here is public (it ships to the browser). Never put a secret key in this folder: Razorpay's keys are
// environment variables on the host.

export const STORE = {
  name: 'GLYCE',
  currency: 'INR',
  locale: 'en-IN',
  maxQty: 10,

  // Delivery charge per order, in paise. 0 shows as "Free". The server adds it to every order.
  deliveryFee: 0,

  // When an order can be expected, in days (delivery.js): sent within packing days of the order (a pre-order: on launch day), then
  // on its way for the shortest to the longest of transit. Only a guess for the shopper: the owner can set the real date for each order.
  delivery: { packing: 2, transit: [3, 7] },

  payments: {
    // 'preview': nothing is charged and no order is sent. The checkout only shows what would happen.
    // 'razorpay': UPI and cards go through Razorpay Checkout; the server creates and checks every order.
    provider: 'razorpay',

    // Which payment methods the checkout offers, in order: 'upi', 'card' and 'cod' (cash on delivery). The server refuses
    // cash on delivery orders while 'cod' isn't here. A deposit has to be paid online, so it is out during pre-booking.
    methods: ['upi', 'card'],

    razorpay: {
      checkoutScript: 'https://checkout.razorpay.com/v1/checkout.js',
      themeColor: '#000000',
    },
  },

  // The shop's server: the functions in the api/ folder at the top of the repository. 'api' (no leading slash) is relative
  // to the page, so the page calls /liquid-noir/api/..., which vercel.json sends on to /api/...
  api: {
    base: 'api',
    createOrder: '/orders',          // POST: price the order and save it in Razorpay (cash on delivery too)
    verifyPayment: '/payments/verify', // POST: check that a payment is real
    quote: '/orders/quote',          // POST: is this coupon code good, and what does it take off
    prebook: '/prebook',             // GET: how many pre-orders are left
    me: '/me',                       // GET: whether people sign in here, and who is signed in
    myOrders: '/me/orders',          // POST: rate an order
    signOut: '/auth/signout',        // POST: sign out
  },
};
