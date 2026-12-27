# Payments

UPI and cards are taken through Razorpay. The pad is on pre-order until it launches on 30 December 2026: shoppers pay ₹199 now and the other ₹2,300 before dispatch. From then on they pay ₹2,499 at once. **Every order is kept in Razorpay**, with the delivery details on it. Once the database and Google sign-in are set up ([ORDERS.md](../../docs/ORDERS.md)), every order is in the database too, shoppers sign in before they order, and they can follow their order at `/account/`.

## Where to find orders

Day to day, on the owner's page, https://www.glyceperipherals.in/admin/: see [ORDERS.md](../../docs/ORDERS.md). What follows is Razorpay's own list, which is there with or without the database.

In the Razorpay dashboard, under **Transactions → Orders**. Open an order to see its notes: what was bought, the name, phone, email and full address.

| Receipt | Status | What it means |
|---|---|---|
| `GLY-PRE-261225-K7QF` | `paid` | A pre-order. The ₹199 is paid; the `balance` note says how much is still to be collected. |
| `GLY-261225-K7QF` | `paid` | Paid online in full. Pack it. |
| `GLY-COD-261225-M3TR` | `created` | Cash on delivery (off during pre-booking). Pack it and collect the cash. Razorpay never shows these as paid. |
| `GLY-PRE-…` or `GLY-261225-…` | `created` or `attempted` | The shopper opened the payment window but didn't pay. Ignore it. |

The shopper sees the same order number on their confirmation.

## Pre-orders

The settings are in `prebook` in `liquid-noir/assets/js/store/catalog.js`: the deposit, the limit, and when pre-booking opens and closes.

**Collecting the rest.** Every shopper has been told that a payment link is coming to their mobile number. The owner's page makes it: press **Send payment link** on the order. Razorpay sends it by SMS and email, and the order moves to "Ready to send" once it has been paid. (Without the database there is no owner's page: then make a link in the Razorpay dashboard under **Payment Links**, for the amount in the order's `balance` note.) Dispatch the pad once the balance is paid.

**The limit of 50.** It counts pads, not people: someone who books two uses two. Only paid deposits count, so abandoned payments take no place, and refunding ₹199 gives one pad's place back, also when it was part of a larger order. The server counts them from Razorpay's list of payments each time an order is started, as every payment from the checkout that is a multiple of ₹199, so don't use this Razorpay account to charge ₹199 for anything else. If several people are paying for the last place at the same time, all their payments go through: keep a spare pad or two, or refund the extra ones.

When all 50 are taken, the Pre-book buttons change to "Sold out" by themselves, until the launch.

### When it launches

At midnight, as 30 December begins, the shop goes on normal sale **by itself**: ₹2,499 paid at once, "Buy now" instead of "Pre-book", and nothing more about ₹199 or the launch, on every page and in the checkout. The time is `closes` in `prebook`. To launch on another day, change `closes` and `launch` there, then search `index.html`, `liquid-noir/index.html` and `liquid-noir/assets/js/main.js` for `2026-12-30` and "30 December": the two pages also hold the day, so that they open with the right words. Those words are in the pages twice, marked `if-pre` and `if-live`.

- **Normal sale has no limit.** The shop doesn't count stock. If you run out, take the products off sale: put `soldOut: true` next to the price in `catalog.js`. The buttons then say "Sold out", and the server takes no orders.
- **What search engines read** is the block marked `application/ld+json` at the top of `liquid-noir/index.html`. The page itself changes `PreOrder` to `InStock` on launch day, but some search engines only read the file as it is. So change the word there too: to `SoldOut` if all pre-orders are taken before the launch, to `InStock` once it has launched, and to `OutOfStock` while `soldOut` is on.
- Cash on delivery is off. To offer it, put `'cod'` back in `payments.methods` in `config.js`.
- Send the payment links for the pre-orders as usual: they don't depend on the site. The pre-orders already taken stay as they are.

## Coupons

A code takes a flat amount off a whole order, however many pads are in it: `ADI200` takes ₹200 off. During pre-booking it comes off the balance, so the ₹199 is always ₹199. The server decides; the page only shows what it says. Codes are kept in the database, and added and switched off on the owner's page. ADI200 also works without the database, and while it is down (`ALWAYS` in `api/_lib/shop.mjs`). This repository is public, so anyone who looks can find that code here.

## Turning it on

This is Razorpay only. The database and Google sign-in are in [ORDERS.md](../../docs/ORDERS.md).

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
- [ ] Shipping, returns and refunds, privacy, and terms pages published (the transit damage replacement policy is, at `/replacement-policy/`), and contact details that work (the footer lists them; Razorpay may ask for them)
- [ ] The Vercel project is on a plan that allows selling: the free Hobby plan is for personal, non-commercial use
- [ ] One real order placed, checked and refunded

## How it works

```
api/                              The server side: Vercel functions
  _lib/shop.mjs                   Prices orders, talks to Razorpay, checks payments
  _lib/db.mjs  _lib/auth.mjs      The database and Google sign-in (docs/ORDERS.md)
  _lib/mail.mjs  _lib/owner.mjs   The emails and the owner's page (docs/ORDERS.md)
  auth/  me/  admin/  cron/       Their addresses (docs/ORDERS.md)
  orders/index.mjs                POST /api/orders           an order
  orders/quote.mjs                POST /api/orders/quote     what a coupon takes off
  prebook.mjs                     GET  /api/prebook          how many pre-orders are left
  payments/verify.mjs             POST /api/payments/verify  is this payment real?
liquid-noir/assets/js/
  checkout.js                     The checkout (what the shopper sees)
  store/
    config.js                     Settings: payment provider, methods on offer, delivery charge
    catalog.js                    The product, its price and the pre-booking
    delivery.js                   When an order can be expected
    customer.js                   Rules for the delivery details
    cart.js  money.js  api.js     The order being made, ₹ formatting, calls to api/
    payments/                     razorpay.js, cod.js, preview.js, and index.js, which picks one
```

`config.js`, `catalog.js` and `customer.js` are used by the page **and** the server, so a price, a delivery charge or a rule is changed in one place.

1. The page sends the product, quantity, delivery details and the total it is showing. The server works out the price itself, and refuses the order if the page's total is out of date.
2. The server saves the order in Razorpay, delivery details included, and then in the database, and Razorpay's window opens on it. After a failed payment the window stays open for another try.
3. Razorpay gives the page a signature for the payment. The server checks it with the secret before the shopper is told the order is paid, and marks it as paid in the database.

If the shopper closes the page right after paying, nothing is lost: the order was saved before they paid, and Razorpay marks it `paid` itself. The database hears of it when the places left are next counted, when the shopper opens their orders page, or from the daily check. That is also why no webhook is needed. If the database is down, orders and payments go ahead without it, and the daily check adds them. Payments are taken automatically once the bank approves them; an approval that arrives more than half an hour late is refunded.

To go back to a checkout that charges nothing and sends nothing, set `payments.provider` to `'preview'` in `config.js`. To stop offering a method, take it out of `payments.methods` (and out of the page's text). The server refuses cash on delivery orders while it is out.

## The addresses for ordering and paying

The others, for signing in and for the customer's own page, are in [ORDERS.md](../../docs/ORDERS.md). All take and return JSON. A failure has a status of 400 or more and `{ "error": "message for the shopper" }`. The page calls them under `/liquid-noir/api/`, and `vercel.json` passes them on to `/api/`.

- `POST /api/orders` with `{ items: [{ id, qty }], customer: { name, phone, email, address, city, state, pin }, total, method, code }`, where the total is what is paid now, in paise, and the code is a coupon, if there is one → `{ orderId, razorpayOrderId, amount, currency, keyId, test, off, expected: { from, to } }`. Once sign-in is set up, `401` with `signIn: true` if nobody is signed in. `409` with `coupon: true` if the code is no good any more. With the method `cod`, it is a cash on delivery order
- `POST /api/orders/quote` with `{ items, code }` → `{ code, off }`: what the coupon takes off this order, in paise. `400` with `coupon: true` if it is no good
- `GET /api/prebook` → `{ left }`, the number of pre-orders left, or `null` when the pad is on normal sale. It can be up to about 40 seconds behind; an order is always checked against a fresh count
- `POST /api/payments/verify` with `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }` → `{ orderId, status: "paid", paidBy, test }`
