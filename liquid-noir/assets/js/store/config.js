// Store settings. This is the one file to edit when payments go live: see docs/PAYMENTS.md.
// Everything here is public (it ships to the browser). Never put a secret key in this folder.

export const STORE = {
  name: 'GLYCE',
  currency: 'INR',
  locale: 'en-IN',
  maxQty: 10,

  // Delivery charge per order, in paise. 0 shows as "Free". Your server must add the same amount when it prices an order.
  deliveryFee: 0,

  payments: {
    // 'preview': nothing is charged and no order is sent. The checkout only shows what would happen.
    // 'razorpay': UPI and cards go through Razorpay Checkout; orders are created and verified by your server.
    provider: 'preview',

    // Which payment methods the checkout offers, in order. Ids match the radio values in index.html.
    methods: ['upi', 'card', 'cod'],

    razorpay: {
      keyId: '',                 // Public key id from the Razorpay dashboard: rzp_test_... while testing, rzp_live_... when live.
      checkoutScript: 'https://checkout.razorpay.com/v1/checkout.js',
      themeColor: '#000000',
    },
  },

  // Your backend. Razorpay needs a server: it creates the order with your secret key and checks the
  // payment signature. 'api' (no leading slash) is relative to the page, so it stays inside this site when it's served
  // under a path such as glyceperipherals.in/liquid-noir/. Or use a full URL such as 'https://api.example.com'.
  api: {
    base: 'api',
    createOrder: '/orders',          // POST: price the cart and create a Razorpay order
    verifyPayment: '/payments/verify', // POST: check the Razorpay signature and mark the order paid
    placeCodOrder: '/orders/cod',    // POST: record a cash on delivery order
  },
};
