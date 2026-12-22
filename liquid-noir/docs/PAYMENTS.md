# Payments: adding Razorpay

The storefront is ready for Razorpay. The browser side is written (`assets/js/store/payments/razorpay.js`). What's missing is a small backend and two config values. Until then the checkout runs in **preview** mode: it validates the form and shows a confirmation, but nothing is charged and no order is sent.

## How the code is laid out

```
assets/js/
  main.js                  Page effects: menu, transitions, gallery, scroll animations
  checkout.js              Buy now checkout sheet (UI only)
  store/
    config.js              Store settings: payment provider, Razorpay key id, API addresses
    catalog.js             The product on sale and its display price (in paise)
    cart.js                The order being bought: product id and quantity, saved in localStorage
    money.js               Formats paise as ₹
    api.js                 Calls to your backend
    payments/
      index.js             pay(): picks the provider from config.js
      preview.js           Preview mode: no server, no money
      razorpay.js          Razorpay Checkout: create order → pay → verify
      cod.js               Cash on delivery: records the order on the server
```

`checkout.js` only ever calls `pay({ items, customer, method })` and handles four outcomes: paid, placed (cash on delivery), cancelled, or an error message. Switching from preview to Razorpay doesn't touch the UI.

## Why a backend is needed

Razorpay needs two things done with your **secret key**, which must never reach the browser:

1. **Create an order** for the exact amount before the payment window opens.
2. **Verify the signature** Razorpay returns after payment, to prove the payment is real.

The site itself is only static files, so the backend has to be added: Vercel functions in this repository, Cloudflare Workers, or any small server. Vercel runs functions from an `api/` folder at the top of the repository, at `/api/...`, while the page calls `/liquid-noir/api/...`; join the two by adding `"rewrites": [{ "source": "/liquid-noir/api/(.*)", "destination": "/api/$1" }]` to `vercel.json`. If it's on another domain, set `api.base` in `config.js` to its full URL and allow the site's origin in CORS.

## Going live

1. In the Razorpay dashboard, create API keys. Start with **test mode** keys (`rzp_test_...`).
2. Build the three endpoints below. Keep the key secret in the server's environment variables.
3. In `assets/js/store/config.js` set:
   - `payments.provider` to `'razorpay'`
   - `payments.razorpay.keyId` to your key id (the public one, never the secret)
   - `api.base` to wherever the endpoints live
4. Pay with Razorpay's test UPI ids and cards, and check each order is marked paid on the server.
5. Set up a webhook (below), then swap in live keys.

## Endpoints the site calls

All are `POST` with a JSON body, and reply with JSON. On failure, reply with a non-2xx status and `{ "error": "message for the shopper" }`; the checkout shows that message.

### `POST {api.base}/orders`

Creates the order and a matching Razorpay order.

Request:

```json
{
  "items": [{ "id": "edge-2-liquid-noir", "qty": 1 }],
  "customer": { "name": "…", "phone": "9876543210", "email": "", "address": "…", "city": "…", "state": "Karnataka", "pin": "560001" },
  "method": "upi"
}
```

The server must:

- **Price the order from its own catalog.** Ignore any price from the browser and look up each `id`. Reject unknown ids, and quantities outside 1–10.
- Add the delivery charge from its own settings (the storefront shows `deliveryFee` from config.js; keep the two the same). `email` may be empty; the phone number is 10 digits without +91.
- Save the order as `pending` with your own order id.
- Create a Razorpay order for the total in paise, with your order id as the `receipt`.

Response:

```json
{ "orderId": "GLY-1042", "razorpayOrderId": "order_Nx…", "amount": 209900, "currency": "INR" }
```

### `POST {api.base}/payments/verify`

Request:

```json
{
  "orderId": "GLY-1042",
  "razorpay_order_id": "order_Nx…",
  "razorpay_payment_id": "pay_Nx…",
  "razorpay_signature": "…"
}
```

The server must:

- Compute `HMAC_SHA256(razorpay_order_id + "|" + razorpay_payment_id, key_secret)` as a hex string and compare it with `razorpay_signature`.
- Check that `razorpay_order_id` belongs to `orderId`.
- If both hold, mark the order `paid`. If not, reply `400`.

Response:

```json
{ "orderId": "GLY-1042", "status": "paid" }
```

### `POST {api.base}/orders/cod`

Same request as `/orders`, without `method`. Price it the same way, save it as `placed`, and reply:

```json
{ "orderId": "GLY-1043", "status": "placed" }
```

## Webhook

The shopper can close the tab after paying but before `/payments/verify` runs. Add a Razorpay webhook for `payment.captured` (and `payment.failed`) pointing at your server, check its `X-Razorpay-Signature` with your webhook secret, and mark the order paid from there too. Then no paid order is lost.

## Checklist

- [ ] Secret key only in server environment variables, never in `assets/`
- [ ] Server prices every order from its own catalog
- [ ] Signature checked before an order counts as paid
- [ ] Webhook set up for `payment.captured`
- [ ] Tested end to end with test keys before switching to live keys
- [ ] Shipping, returns, privacy and terms pages published (Razorpay asks for these when activating the account; the footer already lists them)
