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
    createOrder: '/orders',          // POST: price the order and save it in Razorpay
    verifyPayment: '/payments/verify', // POST: check that a payment is real
    placeCodOrder: '/orders/cod',    // POST: save a cash on delivery order
    prebook: '/prebook',             // GET: how many pre-orders are left
    me: '/me',                       // GET: whether people sign in here, and who is signed in
    signOut: '/auth/signout',        // POST: sign out
  },
};
