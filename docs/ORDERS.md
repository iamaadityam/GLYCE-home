# Orders

Everyone who pre-orders signs in with Google first, and their name, mobile number, email, address and order are kept in a database you can look things up in. They can follow their order at https://www.glyceperipherals.in/account/ ("Your orders"). You handle the orders at https://www.glyceperipherals.in/admin/.

- [Part 1: setting it up](#part-1-setting-it-up), once
- [Part 2: every day](#part-2-every-day)
- [Private data](#private-data)
- [Part 3: how it works](#part-3-how-it-works), for a developer

Until Part 1 is done, the shop takes orders as it always has: without signing in, and with the orders kept in Razorpay only ([PAYMENTS.md](../liquid-noir/docs/PAYMENTS.md)).

## Part 1: setting it up

You make two free accounts and pick a mail address to send from. That gives six values, which you put in Vercel.

> **Three of the six are secret**: the Supabase key, the Google client secret and the mail password. Each works like a password to your customers' details or your mail. Paste them into Vercel and, if you try things on your own computer, into `.env.local`. **Never put them in a chat (with an AI either), an email, a screenshot or a file in this repository.** Anyone can read this repository.

The buttons are named as Supabase, Google and Vercel named them in December 2026. They do move things around, so look nearby if one is missing.

### 1. The database (Supabase)

1. Sign up at [supabase.com](https://supabase.com) and make a new project on the **Free** plan.
2. For the region, pick **South Asia (Mumbai)** itself, not the general "APAC". It can't be changed later.
3. It asks for a database password. Let it make one and keep it in your password manager. The website doesn't use it.
4. When the project is ready, open **SQL Editor**. Open [db/schema.sql](../db/schema.sql) from this repository, copy all of it, paste it in, and press **Run**. If it asks whether you are sure, you are. It should end without an error. Running it again does no harm.
5. Open **Table Editor**. There are now five tables: `customers`, `orders`, `order_events`, `coupons` (with ADI200 in it) and `ratings`.
6. Press **Connect**, at the top of the project, and copy the project URL. It looks like `https://abcdefgh.supabase.co`. This is value 1, **SUPABASE_URL**.
7. Open **Settings → API Keys**, and there the tab **Publishable and secret API keys**. If you see a button **Create new API keys**, press it. Copy the *secret* key, which starts with `sb_secret_`. This is value 2, **SUPABASE_SECRET_KEY**. The publishable one isn't needed.

A free project is switched off when it has had almost no visitors for a week. The shop asks it for something every day to prevent that, though Supabase doesn't promise that this is enough. It sends you an email about a week before. If it does get switched off, nothing is lost: press **Resume project** in Supabase. Orders keep coming in meanwhile, and the shop adds them to the database afterwards. The free plan also keeps **no backups**, so [download your orders](#download-everything-as-a-spreadsheet) now and then.

### 2. Signing in (Google)

1. Go to [console.cloud.google.com](https://console.cloud.google.com), signed in with the Google account that should own this, and make a new project called GLYCE.
2. In the menu, open **Google Auth platform → Branding**, and press **Get Started**:
   - App name: `GLYCE`. User support email: yours. **Next**.
   - Audience: **External**. Not Personal: that lets in nobody but you, and can't be changed afterwards. **Next**.
   - Contact information: your email. **Next**. Tick the agreement, **Continue**, **Create**.
3. Still in **Branding**, add `glyceperipherals.in` under **Authorized domains**, and `https://www.glyceperipherals.in/` as the home page, and `https://www.glyceperipherals.in/privacy-policy/` as the privacy policy. Save. The terms of service are at `https://www.glyceperipherals.in/terms-of-service/`. Leave the logo out for now.
4. Open **Clients** and press **Create client**. Application type: **Web application**. Under **Authorized redirect URIs**, add these two, exactly as they are here, with nothing after them:
   ```
   https://www.glyceperipherals.in/api/auth/callback
   http://localhost:8766/api/auth/callback
   ```
   The second is for trying it on your own computer.
5. Press **Create**. Copy the client ID (value 3, **GOOGLE_CLIENT_ID**) and the client secret (value 4, **GOOGLE_CLIENT_SECRET**) straight away: **the secret is shown only this once**. If you lose it, open the client again and use **Add Secret**.
6. Open **Audience**. Under **Publishing status**, press **Publish app**, so that it says "In production".

Google can take from 5 minutes to a few hours to accept a new address. Until it has checked your branding, its sign-in page shows the website's address instead of the name GLYCE. That is normal.

### 3. The mail address

The shop sends each customer two emails: one when their order is confirmed, one when it has been delivered. They go out from an address you choose.

**With Gmail** (an ordinary account can send about 500 emails a day):

1. Sign in to the Google account that emails should come from, and turn on **2-Step Verification** at [myaccount.google.com/security](https://myaccount.google.com/security).
2. Open [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords), type `GLYCE shop` as the name and press **Create**. Google shows 16 letters, once. That is the password for the shop, not your own one. The spaces in it don't matter.

The address is value 5, **MAIL_ADDRESS**, and the 16 letters are value 6, **MAIL_PASSWORD**.

**With another provider**, such as an address on your own domain, use its SMTP settings: also set `MAIL_HOST` (for example `smtp.zoho.in`) and, if it isn't 465, `MAIL_PORT`. If you log in with something other than the address, that goes in `MAIL_USER`. If replies should go to another address, that goes in `MAIL_REPLY_TO`.

### 4. Put the values in Vercel

1. In Vercel, open the project, then **Environment Variables**.
2. Add these seven, one at a time. For each one, choose the Type **Secret** and only the environment **Production**, then **Save**.

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | `https://….supabase.co` |
   | `SUPABASE_SECRET_KEY` | `sb_secret_…` |
   | `GOOGLE_CLIENT_ID` | `….apps.googleusercontent.com` |
   | `GOOGLE_CLIENT_SECRET` | the client secret |
   | `MAIL_ADDRESS` | the address emails come from |
   | `MAIL_PASSWORD` | its app password |
   | `OWNER_EMAILS` | the Google address, or addresses with commas between them, that may open the owner's page |

3. **Deploy again**: open **Deployments**, then **Redeploy** in the menu beside the newest one. New values only count from the next deployment.

### 5. Check that it works

1. Open https://www.glyceperipherals.in/api/me. It should say `"login":true`. If it says `false`, one of the first four names or values is missing, or the site hasn't been deployed since.
2. Open https://www.glyceperipherals.in/admin/ and sign in with an address from `OWNER_EMAILS`. You should see your orders page, without orders yet.
3. Open https://www.glyceperipherals.in/api/cron/sync. After a few seconds it should say `{"ok":true}`. The pre-orders you had already taken are now on the owner's page.
4. Pre-order one yourself, with a real ₹199 and the code ADI200. It should show ₹2,100 still to pay, be at the top of "Your orders" and of the owner's page, and an email should arrive within a minute or so (look in spam too).
5. On the owner's page, press **Send payment link** for it, and look at the SMS and the email from Razorpay. You don't have to pay it. Then mark the order as delivered: the second email should arrive.
6. Refund the ₹199 in Razorpay, and set the order to Refunded.

If something fails, look under [When something looks wrong](#when-something-looks-wrong).

### Trying it on your own computer

Add the same lines to `.env.local`, under the Razorpay test keys (git ignores this file, so it stays on your computer):

```
SUPABASE_URL=https://....supabase.co
SUPABASE_SECRET_KEY=sb_secret_...
GOOGLE_CLIENT_ID=....apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=...
MAIL_ADDRESS=...
MAIL_PASSWORD=...
OWNER_EMAILS=...
```

Run `node tools/dev.mjs` and open http://localhost:8766/account/. These orders go into the same tables, with `test` ticked. Customers never see them on the live website, and nothing has to be sent for them. The emails are real, though: they go to the address you type in.

## Part 2: every day

Open **https://www.glyceperipherals.in/admin/** on your phone or computer and sign in. Everything there is what the customer sees next time they open their page. Bookmark it: no page links to it.

Each order has one button for its next step:

| The order is | You press | What happens |
|---|---|---|
| **Pre-booked**: the ₹199 is paid | **Send payment link** | Razorpay sends the customer a link for the rest, by SMS and email, and reminds them. They also get a button on their page. |
| **Link sent**: they have been asked for the balance | nothing | When they have paid, the order moves to "Ready to send" by itself. **Mark as paid** is for a payment that came some other way. |
| **Ready to send**: all of it is paid | **Mark as dispatched** | Type in the courier, the tracking number, the courier's tracking page and the day you expect it to arrive. The customer sees all of that, but gets no email about it. |
| **On the way** | **Mark as delivered** | The customer gets the "delivered" email, which also asks for a rating. |

- **Estimated delivery.** The shop fills in 3 to 7 days after dispatch: after 31 December for a pre-order, and after two days of packing for an order from then on. Change the dates of an order whenever you know better. To change the rule itself, see `delivery` in `liquid-noir/assets/js/store/config.js`.
- **Coupons.** Add a code, switch one off, limit how often it can be used or give it an end date. The limit counts paid orders, and one customer can have three unpaid ones open with such a code. A code takes its amount off a whole order, however many pads are in it. During pre-booking it comes off what is paid later, never off the ₹199.
- **Ratings.** Customers can rate once they have ordered, and change it later. Only you see them. To ask someone for one, send them `https://www.glyceperipherals.in/account/?rate=` with their order number after it.
- **Cancelling and refunds.** Give the money back in [Razorpay](https://dashboard.razorpay.com/) (**Transactions → Payments**, then **Refund**), and set the order to Cancelled or Refunded here. That also closes its payment link, so nobody can pay for it any more. A refund of everything the customer has paid in the checkout also changes the order to Refunded by itself, within a day, unless they have paid the balance too, or it has been dispatched, delivered or cancelled.
- **One pad of several is given up.** Refund its ₹199 in Razorpay. Then correct `quantity`, `items`, `total`, `amount_paid` and `balance` of the order in Supabase (see below), and send the payment link afterwards. If the link had gone out already, press the button again: the old one is closed and a new one is sent for the right amount.
- **Read the mail address you send from**, every day while orders are on their way. Both emails tell customers to reply if something is wrong, and that is how damage in transit gets reported: within 24 hours of delivery.
- **Mark an order as delivered on the day it arrives.** That is when the email with the 24 hours goes out.
- **A mistake.** The status of any paid order can be corrected by hand. Setting it back from "Paid in full" makes the balance due again. Emails that have gone out can't be taken back, and each goes out once at most.
- **Unfinished payments** lists everyone who got as far as the payment window but hasn’t paid, with their details. They take none of the 50 places. If you started one yourself to try the shop, tick `test` in its row in Supabase (**Table Editor → orders**), and it leaves this page.
- **Test orders**, made with a test key, are marked and never mixed with real ones.
- **Download as spreadsheet** gives you a file for Excel or Google Sheets. Do this every week while orders come in: it is also your backup. It holds people's names, numbers and addresses, so keep it somewhere private and delete the ones you no longer need. It has the orders of the tab you are in: **All paid orders** for every customer. To have the unfinished ones in the same file, search for `GLY-` first. An apostrophe before a long number is there on purpose: without it Excel would change the number.

### In the database itself

The page shows what is in Supabase, under **Table Editor**. You only need to go there to correct a customer's name, number or address: double-click it in `orders`, change it, and press Enter. `customers` lists everyone who has signed in, including people who haven't ordered. `order_events` is a diary of every status change, written by the database itself.

What you set by hand stays: the shop never changes a status, address or amount that you typed in. The exceptions are a paid payment link, which turns `balance_due` into `confirmed`, and a full refund in Razorpay.

### When something looks wrong

| What you see | What to do |
|---|---|
| An order is paid in Razorpay, but isn't on the owner's page, or is there as unfinished | The shop notices within minutes when people visit, and checks everything every morning. To check now, open https://www.glyceperipherals.in/api/cron/sync (it works at most about once an hour) |
| Someone doesn't see their order | They have probably signed in with another Google account. Find the order, and find that account under `customers`. Copy the account's `id` into the order's `customer_id` |
| The owner's page says it is for the shop's owner | You are signed in with an address that isn't in `OWNER_EMAILS`. Sign out there and use the right one, or add this one in Vercel and deploy again |
| No email arrives | Look in spam. On the owner's page an order says whether its emails have gone out. If not, look in Vercel's **Logs** for "did not go out". 535 is a wrong password, 534 means that Gmail wants an app password, and 550 that the customer's address doesn't exist. The shop tries again for three days |
| Nobody can sign in, and Google says `redirect_uri_mismatch` | The address in **Clients** differs from the one in Part 1, or Google hasn't taken it over yet. Wait a few hours |
| "Signing in didn't work", for everyone | Supabase may be switched off (press **Resume project**), or one of the values in Vercel is wrong |
| "Sign-in is closed", or the shop no longer asks anyone to sign in | One of the first four values is gone from Vercel. Orders are safe in Razorpay, and come into the table once the values are back |
| The database is down | Nothing stops: people can still pay. The missed orders are added at the next check |
| Something else | In Vercel, open **Logs**. The shop writes there what went wrong, without names or addresses |

Please don't:

- **delete a row in `orders`**. The next check brings it back from Razorpay as a new one, without your changes. Set it to Cancelled.
- delete a coupon that orders have used. Switch it off.
- rename or remove a column, a table or a status. The shop needs them all.

If a secret may have been seen by someone else, replace it. For Supabase, make a new secret key under **Settings → API Keys**, put it in Vercel, deploy again, then delete the old key. For Google, open the client, use **Add Secret**, put the new one in Vercel, deploy again, then **Disable** the old one. That signs everyone out once, and they can sign in again straight away. For the mail, delete the app password in the Google account and make a new one.

## Private data

You now keep names, mobile numbers, email addresses and home addresses, so a few people's logins matter a lot. The details can be seen by anyone who can sign in to your **Supabase** account, by anyone who can sign in to a Google account named in `OWNER_EMAILS`, by anyone who can open the project in **Vercel** (through its keys), and by anyone in your **Razorpay** account, which holds the same details with each order. The sent folder of the mail address holds them too. Turn on two-step sign-in for all of these and for the Google account that owns the sign-in, don't share one login between people, and remove someone's access when they stop working with you. On the website, each customer sees only their own orders, and the browser never talks to the database.

If someone asks you to remove their details, check that they write from the address they ordered with. Then empty the name, phone, email, address, city, state and PIN code in each of their rows in `orders` rather than deleting the rows, clear any private notes that name them, and delete them from `customers`. Delete the emails to and from them, and the spreadsheets they are in (download a new one afterwards). Razorpay keeps its own record of the order and the payment. The privacy policy promises all of this.

**The privacy policy** is at `https://www.glyceperipherals.in/privacy-policy/` (`privacy-policy/index.html`), with a link at the foot of every page for customers. It tells customers what is written here, so if you start to collect, keep or share anything else, change it first, with the date at its end. Google shows people the name GLYCE when they sign in only once it has checked your branding: for that, use **Verify Branding** in **Branding** when the policy is live.

## Part 3: how it works

```
api/                        The server side: Vercel functions, no packages
  _lib/shop.mjs             Orders, payments, and keeping the database in step with Razorpay
  _lib/db.mjs               The database: Supabase's REST API, and turning rows into what the page gets
  _lib/auth.mjs             Google sign-in and the cookies
  _lib/mail.mjs             The two emails, and sending them (SMTP)
  _lib/owner.mjs            What the owner's page can see and do
  auth/  me/  admin/  cron/ The addresses below
db/schema.sql               The tables, the triggers and who may touch them. Safe to run again
account/index.html          Your orders, with assets/css/account.css and assets/js/account.js
admin/index.html            The owner's page, with assets/css/admin.css and assets/js/admin.js.
                            It uses account.css too, and has its own copy of a few small helpers from account.js
```

1. **Signing in** is Google's ordinary server-side flow (code, state, nonce and PKCE), without Google's script. The customer is stored by Google's account id, and a signed cookie keeps them signed in for 60 days. The key it is signed with is made from `GOOGLE_CLIENT_SECRET`.
2. **An order** is saved in Razorpay first, then in the database as `payment_started`. Once the payment has been checked, the row becomes `pre_ordered` or `confirmed`. If the database is slow or down, the sale goes ahead without it.
3. **The sync** compares Razorpay's orders with the table, adds what is missing and marks what is paid or refunded. Vercel starts it once a day (`crons` in `vercel.json`). Counting the places left, and a customer opening their page, also pick up payments that nobody reported. It may run any number of times.
4. **Earlier orders** made without an account, with the email address that Google confirms, are attached to the customer when they sign in.
5. **The balance** is asked for with a Razorpay payment link that the owner's page makes. Its reference carries the order's number, and Razorpay takes each reference only once, so nobody can be asked twice. Whether it has been paid is looked up when the owner or the customer opens their page, every few minutes while people visit, and in the daily check.
6. **Emails** are sent straight to the mail provider. An order is marked before its email goes out, so it goes once however many requests come at once. One that fails is tried again after ten minutes at the earliest, for three days.
7. **The owner's page** is for people signed in with an address in `OWNER_EMAILS`, which is checked at every request.
8. The secret key is only on the server. Row level security is on without any policy, so Supabase's public key opens nothing.

The database holds rupees; the API and the browser count in paise. Each server only shows its own kind of order: a server with a Razorpay test key shows those with `test` ticked.

| Setting | Without it |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`, the older kind) | Nothing is stored and there is no sign-in. Ordering works |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Orders are stored without an account, and nobody has to sign in |
| `MAIL_ADDRESS`, `MAIL_PASSWORD` (optional: `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_REPLY_TO`) | No emails are sent |
| `OWNER_EMAILS` | The owner's page is closed to everyone |
| `CRON_SECRET` (optional, 16 characters or more) | Anyone can start the sync, at most about once an hour. With it, only Vercel can, and opening the address yourself no longer works |

All addresses give JSON that is never cached, and errors as `{ "error": "message for the shopper" }`. The ones for ordering and paying are in [PAYMENTS.md](../liquid-noir/docs/PAYMENTS.md).

- `GET /api/me` → `{ login, user, details }`: whether people can sign in here, who has (`{ name, email }` or `null`), and the delivery details of their latest order
- `GET /api/me/orders` → `{ user, orders }`, newest first. `401` with `signIn: true` when nobody is signed in, `503` when sign-in is off
- `GET /api/auth/google?next=/path` → to Google and back to that path, with `?signin=cancelled`, `failed` or `off` if it didn't work out
- `GET /api/auth/callback` → where Google sends people back to. It works at glyceperipherals.in, on Vercel's own addresses and on localhost; Google also has to know the address
- `POST /api/me/orders` with `{ id, stars, comment }` → `{ rating }`: the customer's rating of one of their orders. Rating again replaces it
- `GET /api/admin` → everything the owner's page shows. `401` with `signIn: true` when nobody is signed in, `403` for anyone who isn't an owner
- `POST /api/admin` with `{ action: "save", id, set }`, `{ action: "link", id }` or `{ action: "coupon", code, off, active, endsAt, maxUses, note }` → `{ order }` or `{ coupons }`
- `POST /api/auth/signout` → `{ ok: true }`
- `GET /api/cron/sync` → `{ ok: true }`
