# Payments

UPI and cards are taken through Razorpay. Cash on delivery orders are recorded in the same place. There is no database: **every order is kept in Razorpay**, with the delivery details on it.

## Where to find orders

In the Razorpay dashboard, under **Transactions → Orders**. Open an order to see its notes: what was bought, the name, phone, email and full address.

| Receipt | Status | What it means |
|---|---|---|
| `GLY-261225-K7QF` | `paid` | Paid online. Pack it. |
| `GLY-COD-261225-M3TR` | `created` | Cash on delivery. Pack it and collect the cash. Razorpay never shows these as paid. |
| `GLY-261225-…` | `created` or `attempted` | The shopper opened the payment window but didn't pay. Ignore it. |

The shopper sees the same order number on their confirmation.

## Turning it on

There are two keys. The **key id** is public. The **key secret** is a password for your money: it goes in the two places below and nowhere else, never into a file in this repository, a chat or an email.

### 1. Try it on this computer

1. In the Razorpay dashboard, switch to **Test Mode**, then make a key under **Account & Settings → API Keys**.
2. Paste both parts into `.env.local` at the top of the repository (git ignores this file):
   ```
   RAZORPAY_KEY_ID=rzp_test_...
   RAZORPAY_KEY_SECRET=...
   ```
3. Run `node tools/dev.mjs` and open http://localhost:8766/liquid-noir/
4. Choose **Debit or credit card** and pay with one of Razorpay's [test cards](https://razorpay.com/docs/payments/payments/test-card-details/), such as `4100 2800 0000 1007` with any CVV and any future date. A demo bank page opens in a small window: press **Success** or **Failure**. No money moves.

Test UPI with a live key. UPI is now a QR code on computers and opens the shopper's UPI app on phones ([typing a UPI ID is being retired](https://razorpay.com/docs/payments/payment-methods/upi/faqs)), and a real UPI app can't pay a test order. In test mode Razorpay's window may leave UPI out on phones.

### 2. Put it on the website

1. Finish Razorpay's account activation (KYC), then make a key in **Live Mode**.
2. In Vercel, open the project, then **Settings → Environment Variables**, and add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`: the live key for **Production**, the test key for **Preview**.
3. Deploy again. Keys are only picked up by a new deployment.
4. Buy one yourself, once by UPI and once by card, check that both show as `paid` in the dashboard, and refund them there.

While the server has a test key, the confirmation says "This was a test", so a test key left on the live site by mistake can't pass for a real sale. With no key at all, ordering is refused with a message.

### Before the first real sale

- [ ] Razorpay account activated, live keys in Vercel
- [ ] Shipping, returns and refunds, privacy, and terms pages published, and contact details that work (the footer lists them; Razorpay may ask for them)
- [ ] The Vercel project is on a plan that allows selling: the free Hobby plan is for personal, non-commercial use
- [ ] One real order placed, checked and refunded

## How it works

```
api/                              The server side: Vercel functions
  _lib/shop.mjs                   Prices orders, talks to Razorpay, checks payments
  orders/index.mjs                POST /api/orders           an online order
  orders/cod.mjs                  POST /api/orders/cod       a cash on delivery order
  payments/verify.mjs             POST /api/payments/verify  is this payment real?
liquid-noir/assets/js/
  checkout.js                     The Buy now checkout (what the shopper sees)
  store/
    config.js                     Settings: payment provider, methods on offer, delivery charge
    catalog.js                    The product and its price
    customer.js                   Rules for the delivery details
    cart.js  money.js  api.js     The order being made, ₹ formatting, calls to api/
    payments/                     razorpay.js, cod.js, preview.js, and index.js, which picks one
```

`config.js`, `catalog.js` and `customer.js` are used by the page **and** the server, so a price, a delivery charge or a rule is changed in one place.

1. The page sends the product, quantity, delivery details and the total it is showing. The server works out the price itself, and refuses the order if the page's total is out of date.
2. The server saves the order in Razorpay, delivery details included, and Razorpay's window opens on it. After a failed payment the window stays open for another try.
3. Razorpay gives the page a signature for the payment. The server checks it with the secret before the shopper is told the order is paid.

If the shopper closes the page right after paying, nothing is lost: the order was saved before they paid, and Razorpay marks it `paid` itself. That is also why no webhook is needed. Payments are taken automatically once the bank approves them; an approval that arrives more than half an hour late is refunded.

To go back to a checkout that charges nothing and sends nothing, set `payments.provider` to `'preview'` in `config.js`. To stop offering a method, take it out of `payments.methods` (and out of the page's text, which mentions cash on delivery in several places).

## The three addresses

All take and return JSON. A failure has a status of 400 or more and `{ "error": "message for the shopper" }`. The page calls them under `/liquid-noir/api/`, and `vercel.json` passes them on to `/api/`.

- `POST /api/orders` with `{ items: [{ id, qty }], customer: { name, phone, email, address, city, state, pin }, total }`, the total in paise → `{ orderId, razorpayOrderId, amount, currency, keyId, test }`
- `POST /api/orders/cod` with the same → `{ orderId, status: "placed", test }`
- `POST /api/payments/verify` with `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }` → `{ orderId, status: "paid", paidBy, test }`
