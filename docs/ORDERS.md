# Orders

Everyone who pre-orders signs in with Google first, and their name, mobile number, email, address and order are kept in a database you can look things up in. They can follow their order at https://www.glyceperipherals.in/account/ ("Your orders").

- [Part 1: setting it up](#part-1-setting-it-up), once
- [Part 2: every day](#part-2-every-day)
- [Private data](#private-data)
- [Part 3: how it works](#part-3-how-it-works), for a developer

Until Part 1 is done, the shop takes orders as it always has: without signing in, and with the orders kept in Razorpay only ([PAYMENTS.md](../liquid-noir/docs/PAYMENTS.md)).

## Part 1: setting it up

You make two free accounts, copy four values out of them, and put those in Vercel.

> **Two of the four are secret**, the Supabase key and the Google client secret. Each works like a password to your customers' details. Paste them into Vercel and, if you try things on your own computer, into `.env.local`. **Never put them in a chat (with an AI either), an email, a screenshot or a file in this repository.** Anyone can read this repository.

The buttons are named as Supabase, Google and Vercel named them in December 2026. They do move things around, so look nearby if one is missing.

### 1. The database (Supabase)

1. Sign up at [supabase.com](https://supabase.com) and make a new project on the **Free** plan.
2. For the region, pick **South Asia (Mumbai)** itself, not the general "APAC". It can't be changed later.
3. It asks for a database password. Let it make one and keep it in your password manager. The website doesn't use it.
4. When the project is ready, open **SQL Editor**. Open [db/schema.sql](../db/schema.sql) from this repository, copy all of it, paste it in, and press **Run**. If it asks whether you are sure, you are. It should end without an error. Running it again does no harm.
5. Open **Table Editor**. There are now three tables: `customers`, `orders` and `order_events`.
6. Press **Connect**, at the top of the project, and copy the project URL. It looks like `https://abcdefgh.supabase.co`. This is value 1, **SUPABASE_URL**.
7. Open **Settings → API Keys**, and there the tab **Publishable and secret API keys**. If you see a button **Create new API keys**, press it. Copy the *secret* key, which starts with `sb_secret_`. This is value 2, **SUPABASE_SECRET_KEY**. The publishable one isn't needed.

A free project is switched off when it has had almost no visitors for a week. The shop asks it for something every day to prevent that, though Supabase doesn't promise that this is enough. It sends you an email about a week before. If it does get switched off, nothing is lost: press **Resume project** in Supabase. Orders keep coming in meanwhile, and the shop adds them to the database afterwards. The free plan also keeps **no backups**, so [download your orders](#download-everything-as-a-spreadsheet) now and then.

### 2. Signing in (Google)

1. Go to [console.cloud.google.com](https://console.cloud.google.com), signed in with the Google account that should own this, and make a new project called GLYCE.
2. In the menu, open **Google Auth platform → Branding**, and press **Get Started**:
   - App name: `GLYCE`. User support email: yours. **Next**.
   - Audience: **External**. Not Personal: that lets in nobody but you, and can't be changed afterwards. **Next**.
   - Contact information: your email. **Next**. Tick the agreement, **Continue**, **Create**.
3. Still in **Branding**, add `glyceperipherals.in` under **Authorized domains**, and `https://www.glyceperipherals.in/` as the home page. Save. The form also asks for a privacy policy and terms of service. The site has neither yet, so leave those empty and come back when it does ([Private data](#private-data)). Leave the logo out until then too.
4. Open **Clients** and press **Create client**. Application type: **Web application**. Under **Authorized redirect URIs**, add these two, exactly as they are here, with nothing after them:
   ```
   https://www.glyceperipherals.in/api/auth/callback
   http://localhost:8766/api/auth/callback
   ```
   The second is for trying it on your own computer.
5. Press **Create**. Copy the client ID (value 3, **GOOGLE_CLIENT_ID**) and the client secret (value 4, **GOOGLE_CLIENT_SECRET**) straight away: **the secret is shown only this once**. If you lose it, open the client again and use **Add Secret**.
6. Open **Audience**. Under **Publishing status**, press **Publish app**, so that it says "In production". If Google won't publish without a privacy policy, carry on: people should be able to sign in all the same, because the shop only asks for their name and email address.

Google can take from 5 minutes to a few hours to accept a new address. Until it has checked your branding, its sign-in page shows the website's address instead of the name GLYCE. That is normal.

### 3. Put the four values in Vercel

1. In Vercel, open the project, then **Environment Variables**.
2. Add these four, one at a time. For each one, choose the Type **Secret** and only the environment **Production**, then **Save**.

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | `https://….supabase.co` |
   | `SUPABASE_SECRET_KEY` | `sb_secret_…` |
   | `GOOGLE_CLIENT_ID` | `….apps.googleusercontent.com` |
   | `GOOGLE_CLIENT_SECRET` | the client secret |

3. **Deploy again**: open **Deployments**, then **Redeploy** in the menu beside the newest one. New values only count from the next deployment.

### 4. Check that it works

1. Open https://www.glyceperipherals.in/api/me. It should say `"login":true`. If it says `false`, one of the four names or values is missing, or the site hasn't been deployed since.
2. Open https://www.glyceperipherals.in/account/ and sign in. You should see "Nothing here yet", and yourself in the `customers` table.
3. Open https://www.glyceperipherals.in/api/cron/sync. After a few seconds it should say `{"ok":true}`. The pre-orders you had already taken are now in the `orders` table.
4. Pre-order one yourself, with a real ₹199. It should be at the top of "Your orders", and in the `orders` table with the status `pre_ordered`. Then refund it in Razorpay. By the next day its status is `refunded`.

If step 2 or 3 fails, look under [When something looks wrong](#when-something-looks-wrong).

### Trying it on your own computer

Add the same four lines to `.env.local`, under the Razorpay test keys (git ignores this file, so it stays on your computer):

```
SUPABASE_URL=https://....supabase.co
SUPABASE_SECRET_KEY=sb_secret_...
GOOGLE_CLIENT_ID=....apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=...
```

Run `node tools/dev.mjs` and open http://localhost:8766/account/. These orders go into the same tables, with `test` ticked. Customers never see them on the website, and nothing has to be sent for them.

## Part 2: every day

Everything is in Supabase, under **Table Editor → `orders`**: one row for each order. Double-click something to change it, or open the whole row with the small arrow at its left, change what you like and press **Save**. The customer sees it the next time they open their page.

### Find someone

- **Newest first:** press **Sort** and choose `created_at`, descending.
- **One person:** press **Filter**, choose the column (`name`, `phone`, `email` or `id`), then the choice marked `ilike`, and type part of it between two percent signs: `%98765%`. Mobile numbers are stored as `+919876543210`, email addresses in small letters.
- **Everything to be sent:** filter `status` equals `confirmed`.
- `test` ticked means a trial order. Ignore it.

`customers` lists everyone who has signed in, including people who haven't ordered. `order_events` is a diary of every status change, written by the database itself.

### What each status means

`status` is a list to pick from.

| Status | Who sets it | What the customer sees |
|---|---|---|
| `payment_started` | The shop. The payment window was opened, but nothing has been paid. Ignore it. | Nothing |
| `pre_ordered` | The shop, once the ₹199 is paid | "You're pre-booked", what is still to pay, "Dispatched by 30 December" |
| `balance_due` | You, when the link for the rest is ready | "Balance due", the amount, and a button "Pay the balance" |
| `confirmed` | You, when the rest is paid. The shop sets it itself if someone pays the whole price at once, or orders with cash on delivery | "Paid in full" ("Order placed" for cash on delivery) |
| `dispatched` | You, when it has gone | "On its way", with the courier, the tracking number and a button "Track parcel" |
| `delivered` | You, when it has arrived | "Delivered" |
| `cancelled` | You | "Cancelled", with the date |
| `refunded` | The shop, within a day of a full refund in Razorpay. After `dispatched`, `delivered` or `cancelled`, you | "Refunded", with the date |

**What you set by hand stays.** The shop never changes a status, address or amount that you typed in, with one exception: a full refund in Razorpay turns `pre_ordered`, `balance_due` and `confirmed` into `refunded`. If you picked the wrong status, just pick the right one.

### Collect the balance

For each order with the status `pre_ordered`:

1. In Razorpay, open **Payment Links** and make a link for the amount under `balance` (₹2,100 for one pad), with the customer's name, mobile number and email, and the order number as the reference.
2. In Supabase, paste the link into `balance_link`. It has to start with `https://`.
3. Set `status` to `balance_due`. The customer now has the button on their page as well as Razorpay's message.
4. When Razorpay shows the link as paid, set `status` to `confirmed`. **The shop doesn't notice this by itself.** For your own books, also set `amount_paid` to the full price and `balance` to 0. The customer sees "Paid in full" either way.

### Send it

1. Type the courier's name into `courier` and the number into `tracking_number`.
2. Paste the courier's tracking page into `tracking_url`. It has to start with `https://`, or the customer gets no button. You can leave it empty.
3. Then set `status` to `dispatched`, and later to `delivered`.

`private_notes` is for you. Customers never see it.

### Download everything as a spreadsheet

In the Table Editor's list of tables, open the menu beside `orders` (**More options**), then **Export data → Export table as CSV**. Excel and Google Sheets both open the file. Do this every week while orders come in: it is also your backup.

The file holds people's names, numbers and addresses, so keep it somewhere private and delete the ones you no longer need.

### When something looks wrong

| What you see | What to do |
|---|---|
| An order is paid in Razorpay, but isn't in the table or still says `payment_started` | The shop checks every morning. To check now, open https://www.glyceperipherals.in/api/cron/sync (it works at most about once an hour) |
| Someone doesn't see their order | They have probably signed in with another Google account. Find the order, and find that account under `customers`. Copy the account's `id` into the order's `customer_id` |
| Nobody can sign in, and Google says `redirect_uri_mismatch` | The address in **Clients** differs from the one in Part 1, or Google hasn't taken it over yet. Wait a few hours |
| "Signing in didn't work", for everyone | Supabase may be switched off (press **Resume project**), or one of the values in Vercel is wrong |
| "Sign-in is closed", or the shop no longer asks anyone to sign in | One of the four values is gone from Vercel. Orders are safe in Razorpay, and come into the table once the values are back |
| The database is down | Nothing stops: people can still pay. The missed orders are added at the next check |
| Something else | In Vercel, open **Logs**. The shop writes there what went wrong, without names or addresses |

Please don't:

- **delete a row in `orders`**. The next check brings it back from Razorpay as a new one, without your changes. Set it to `cancelled`.
- rename or remove a column, a table or a status. The shop needs them all.

If a secret may have been seen by someone else, replace it. For Supabase, make a new secret key under **Settings → API Keys**, put it in Vercel, deploy again, then delete the old key. For Google, open the client, use **Add Secret**, put the new one in Vercel, deploy again, then **Disable** the old one. That signs everyone out once, and they can sign in again straight away.

## Private data

You now keep names, mobile numbers, email addresses and home addresses, so a few people's logins matter a lot. The details can be seen by anyone who can sign in to your **Supabase** account, by anyone who can open the project in **Vercel** (through its keys), and by anyone in your **Razorpay** account, which holds the same details with each order. Turn on two-step sign-in for all three and for the Google account that owns the sign-in, don't share one login between people, and remove someone's access when they stop working with you. On the website, each customer sees only their own orders, and the browser never talks to the database.

If someone asks you to remove their details, empty the name, phone, email and address in their row rather than deleting it, and delete them from `customers`. Razorpay keeps its own record of the payment.

**The site still needs a privacy policy page.** It has none. It should say what you collect, why, who sees it and how to have it removed, and it has to be on this website, with a link on the homepage. Google's branding form asks for its address as well. Once it is there, add it in **Branding**, along with terms of service, and use **Verify Branding**, so that Google shows people the name GLYCE when they sign in.

## Part 3: how it works

```
api/                        The server side: Vercel functions, no packages
  _lib/shop.mjs             Orders, payments, and keeping the database in step with Razorpay
  _lib/db.mjs               The database: Supabase's REST API, and turning rows into what the page gets
  _lib/auth.mjs             Google sign-in and the cookies
  auth/  me/  cron/         The addresses below
db/schema.sql               The tables, the triggers and who may touch them. Safe to run again
account/index.html          Your orders, with assets/css/account.css and assets/js/account.js
```

1. **Signing in** is Google's ordinary server-side flow (code, state, nonce and PKCE), without Google's script. The customer is stored by Google's account id, and a signed cookie keeps them signed in for 60 days. The key it is signed with is made from `GOOGLE_CLIENT_SECRET`.
2. **An order** is saved in Razorpay first, then in the database as `payment_started`. Once the payment has been checked, the row becomes `pre_ordered` or `confirmed`. If the database is slow or down, the sale goes ahead without it.
3. **The sync** compares Razorpay's orders with the table, adds what is missing and marks what is paid or refunded. Vercel starts it once a day (`crons` in `vercel.json`). Counting the places left, and a customer opening their page, also pick up payments that nobody reported. It may run any number of times.
4. **Earlier orders** made without an account, with the email address that Google confirms, are attached to the customer when they sign in.
5. The secret key is only on the server. Row level security is on without any policy, so Supabase's public key opens nothing.

The database holds rupees; the API and the browser count in paise. Each server only shows its own kind of order: a server with a Razorpay test key shows those with `test` ticked.

| Setting | Without it |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`, the older kind) | Nothing is stored and there is no sign-in. Ordering works |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Orders are stored without an account, and nobody has to sign in |
| `CRON_SECRET` (optional, 16 characters or more) | Anyone can start the sync, at most about once an hour. With it, only Vercel can, and opening the address yourself no longer works |

All addresses give JSON that is never cached, and errors as `{ "error": "message for the shopper" }`. The ones for ordering and paying are in [PAYMENTS.md](../liquid-noir/docs/PAYMENTS.md).

- `GET /api/me` → `{ login, user, details }`: whether people can sign in here, who has (`{ name, email }` or `null`), and the delivery details of their latest order
- `GET /api/me/orders` → `{ user, orders }`, newest first. `401` with `signIn: true` when nobody is signed in, `503` when sign-in is off
- `GET /api/auth/google?next=/path` → to Google and back to that path, with `?signin=cancelled`, `failed` or `off` if it didn't work out
- `GET /api/auth/callback` → where Google sends people back to. It works at glyceperipherals.in, on Vercel's own addresses and on localhost; Google also has to know the address
- `POST /api/auth/signout` → `{ ok: true }`
- `GET /api/cron/sync` → `{ ok: true }`
