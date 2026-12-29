# GLYCE

[![Checks](https://github.com/iamaadityam/GLYCE-home/actions/workflows/checks.yml/badge.svg)](https://github.com/iamaadityam/GLYCE-home/actions/workflows/checks.yml)

The whole GLYCE website, at https://www.glyceperipherals.in/, in one repository:

| Page | Address | Files |
|---|---|---|
| Homepage, with the team section | `/` | `index.html`, `assets/` |
| Edge 2.0 in Liquid Noir | `/liquid-noir/` | `liquid-noir/`, with [its own guide](liquid-noir/README.md) |
| Your orders, for customers | `/account/` | `account/`, `assets/css/account.css`, `assets/js/account.js`, `assets/js/page.js` |
| The owner's page: orders, coupons, ratings | `/admin/` | `admin/`, `assets/css/admin.css`, `assets/js/admin.js`, `assets/js/page.js` |
| Transit damage replacement policy | `/replacement-policy/` | `replacement-policy/`, `assets/css/policy.css`, `assets/js/page.js` |
| Shipping policy | `/shipping-policy/` | `shipping-policy/`, `assets/css/policy.css`, `assets/js/page.js` |
| Returns and refunds | `/returns-and-refunds/` | `returns-and-refunds/`, `assets/css/policy.css`, `assets/js/page.js` |
| Terms of service | `/terms-of-service/` | `terms-of-service/`, `assets/css/policy.css`, `assets/js/page.js` |
| Privacy policy | `/privacy-policy/` | `privacy-policy/`, `assets/css/policy.css`, `assets/js/page.js` |

A plain static site with a small server side for orders and payments: no build step, no dependencies. Payments go through Razorpay ([its guide](liquid-noir/docs/PAYMENTS.md)). Pre-orders are kept in a Supabase database, and customers sign in with Google ([the guide to orders](docs/ORDERS.md): setting it up, and looking after orders every day).

## Structure

```
index.html              The homepage
team/index.html         Sends old links to /team/ on to the homepage's team section, /#team
replacement-policy/     The transit damage replacement policy
shipping-policy/        Where it delivers, when it dispatches and how long it takes
returns-and-refunds/    Cancelling, what is taken back and how refunds are paid
terms-of-service/       The terms for ordering and for using the site
privacy-policy/         What the shop collects, why, and who else handles it
liquid-noir/            The Liquid Noir product site: page, checkout, offline support, payments guide
account/index.html      Your orders: a customer's pre-order, its status, tracking and order history
admin/index.html        The owner's page: every order and its next step, coupons and ratings
api/                    The shop's server side: orders, payments, signing in (docs/ORDERS.md, liquid-noir/docs/PAYMENTS.md)
db/schema.sql           The database's tables, to be run once in Supabase
docs/ORDERS.md          The guide to the database, Google sign-in and looking after orders
tools/dev.mjs           Runs the whole site on this computer: node tools/dev.mjs, then http://localhost:8766
tests/                  Checks of the shop's rules, the server and the pages: npm test
package.json            Tells Node that the .js files are ES modules, and names the two commands: npm run dev and npm test
404.html                Not-found page for the whole site
favicon.svg
robots.txt
sitemap.xml             The pages that search engines should list
.nojekyll               Tells GitHub Pages to serve files as-is
assets/
  css/home.css          Styles for the homepage; the orders page uses them too
  css/account.css       What the orders page adds
  js/home.js            Smooth wheel scrolling, the GLYCE text-mask landing, glass tiles, section reveals
  js/account.js         The orders page: asks the server for the orders and shows them
  css/policy.css        What a policy page adds to home.css
  js/page.js            Wheel scrolling, scrollbar, header and tiles for the pages other than the homepage and Liquid Noir
  images/               The Liquid Noir print and mousepad, the landing film's first frame, icons, and the team photo in team/
  video/landing.mp4     The film behind the letters on the landing
  fonts/                Oxanium and Inter (SIL Open Font License), so nothing loads from Google
vercel.json             Adds the closing slash to addresses such as /account, connects the shop to api/, starts the daily check of orders, and says how long browsers may reuse files
```

## The landing

The landing is one solid canvas. `home.js` paints a film of the pad on it, a silent loop, with black everywhere outside
the letters of GLYCE. As you scroll, it scales the word about the thickest point inside the Y until the letters
cover the whole screen and only the film is left, then the line "Glide that never wears in" comes up over it. On tall
portrait screens the word runs up the screen so it stays large. With reduced motion turned on, the word stays still and
there is no scroll track.

The letters are drawn from their own outlines (Oxanium at weight 800, stored in `home.js`), so the landing doesn't wait
for the font. Add `?debug` to the address for a readout of what it is drawing.

The film is `assets/video/landing.mp4`. It starts downloading at once (the short script beside it in `index.html`) and plays as
the letters fade in. On a slow connection its first frame, `assets/images/landing.jpg`, shows until there is enough of it to
play without stopping. Where the film can't play by itself (data saving, a very slow connection, a phone in low-power mode until the first tap), the picture stays
and drifts slowly. With reduced motion it stays still. To change the film:

1. Use an MP4 with H.264 video (every browser plays it), 1920 × 1080 or close, without sound, and as small as looks good: the
   present one is 7 seconds and 1.6 MB. Save it with its index at the front ("fast start" or "web optimised" in most
   editors), so that it can start before all of it has arrived.
2. Save its first frame as `landing.jpg`, at the same size.
3. Give both files new names if the old ones have been live, and change the names in `index.html`, `home.js` and, for the picture,
   Liquid Noir's `main.js`: browsers may
   keep the old ones for a day.
4. If it doesn't run at 24 frames a second, change `FPS` in `home.js`. Only old browsers need it.

It fills the screen from the middle, so a phone held upright shows about the middle quarter of it.

## The glass tiles

The pixel transition from Liquid Noir, with the same tiles and timings. `home.js` uses it in three places:

- **Links to a section, and the logo**: the tiles cover the screen, the page jumps there, and they clear. The logo does this even
  when the page is at the top already.
- **Links to Liquid Noir and to the orders page**: the tiles cover this page, and the next one opens under the same tiles and clears
  them. The logo brings visitors back to the homepage the same way. `glassTrip` in `glass.js` does this for every page.
- **The team photo**, which comes in through the tiles when it scrolls into view.

Every page loads `liquid-noir/assets/js/glass.js`, which draws the tiles on one canvas, so their look and timing are changed there,
once. If the file changes, raise its `?v=` number in every page's `index.html` and `VERSION` in `liquid-noir/sw.js`, together. With
reduced motion turned on, there are no tiles and links work as usual.

## The scrollbar

The thin glass scrollbar from Liquid Noir, also in `glass.js`; its styles are `.sbar` in each page's stylesheet. Only devices
with a mouse get it. Phones and tablets keep their own, and so does a browser without JavaScript.

## Keeping it smooth

The first time a browser draws a kind of effect (a blur, a gradient, a rounded cut), everything on screen can stop for up to a
third of a second while the graphics card prepares. So as each page opens, or later while nothing is moving, `glassReady` in
`glass.js` shows it small samples of every effect to come, too faint to see. The homepage does it before the landing fades in:
a few frames, or up to a second on someone's first visit. When you add a new kind of effect to a page, add
a sample of it there.

## The order of the homepage

The page is told as a story, and the price comes last, because most visitors have never used a glass pad: what a glass mousepad is, what
happens to a cloth one and why glass (`.tale`), what makes GLYCE's different, and then the pad with its price. Liquid Noir keeps the price
off its first screen too, and links to the story just before the price. A test in `tests/pages.test.mjs` checks the order.

`.tale` stays on screen while its track (340svh, in `home.css`) scrolls by. `home.js` shows three pictures on one canvas: `cloth.jpg` and
`cloth-worn.jpg` (drawn, not photographed; 1060 × 960, with the pad 900 × 800 in the middle), and the product card's picture. The words are the four parts of the list in `index.html`; when each one
shows is set in `say()`. With reduced motion, or without scripts, the four parts stand side by side.

## The mousepad pictures

Every picture of the pad itself shows the print the way it is made, with the GLYCE EDGE 2.0 badge on the right edge:
`liquid-noir/assets/images/pad-top.jpg` from above and `pad-base.jpg` from below, both 9:8 like the pad (450 × 400 mm).
`liquid-noir.jpg`, and `top.jpg` in Liquid Noir, are the same print without the badge: the tiles, the scrollbar and the letters
are cut from those.

`assets/images/edge-2-pad.webp`, on the product card, in the story and on the orders pages, is the print with the pad's rounded
corners, glass edge and shadow already in it, on a see-through background. A new design needs a new picture, with the pad 310 of
the picture's 422 across. `edge-2-pad.jpg` is the same on the card's own grey, for browsers without WebP.

## The team photo

Pointing at a person in the photo, or at their card, lights up both and dims everyone else. The outlines of the three people
are the `.who` shapes in `index.html`, in shares of the photo's width and height. A new photo needs new outlines, new line
positions (`.pin`), and new positions for the light (`.dim` in `home.css`).

Where the three cards don't fit side by side (680 px and under), only the highlighted person's card shows. Pointing at,
tapping or tabbing to someone picks them, and they stay picked. It starts with the founder: `pick(3)` in `home.js`.

## The replacement policy

The full text is in `replacement-policy/index.html`. Liquid Noir has short versions of it: in the product details, in two questions, on
its care page, and on the payment step and the last step of the checkout. If a rule changes, change those too, and the date at the end
of the policy. The page uses `home.css` for everything it shares with the homepage.

## Shipping, returns and terms

The days in `shipping-policy/index.html` are the ones in `liquid-noir/assets/js/store/config.js`, and launch day and the ₹199 come from
`store/catalog.js`: change them together. Two of Liquid Noir's questions are short versions of the shipping and the returns page, and the
payment step links to the terms. The footers of all pages carry the same links. A new policy page also goes into `vercel.json`,
`sitemap.xml` and `tests/pages.test.mjs`.

## The privacy policy

`privacy-policy/index.html` describes what the code really does. Before the shop collects, keeps or shares anything new, or adds a cookie or
another service, change the policy and the date at its end. Google sign-in points to this page, so its address has to stay the same.

## When a page is shared

Chats and social networks show the picture named in `og:image`: `assets/images/share.jpg` for the homepage and the policy,
`liquid-noir/assets/images/share-badge.jpg` for Liquid Noir, both 1200 × 630. There is no price or date in them, but the second shows the pad's size.
Those networks keep a picture for days, so give a new one a new name.

## Product sites

Each product has its own folder, served under its name. Its paths are all relative, so nothing in it depends on where it
sits. For a new product, add a folder the same way, plus its closing-slash redirect and its cache settings in `vercel.json`.

The homepage links to `/liquid-noir/` in three places (header button, collection card, footer). The price on the
collection card is copied from the product site, so update it if that changes.

glyceperipherals.in used to serve Liquid Noir at its root, so `home.js` unregisters any offline worker left over at
the root of the domain; the one Liquid Noir registers now lives under `/liquid-noir/` and is kept.

## Run locally

```
node tools/dev.mjs
```

Then open http://localhost:8766. It runs the shop's server side too. Don't use a plain file server such as Python's in this
folder: it would hand `.env.local`, with your Razorpay, Supabase and Google keys, to anyone on the same network.

## Tests

```
npm test
```

They need Node 22 or newer, and git, in a clone of this repository: no packages, no keys, and nothing is sent anywhere (Razorpay is played by a stand-in).

- `tests/orders.test.mjs`: the server. What is charged, coupons, the limit on pre-orders, and that changed prices and forged payments are refused.
- `tests/rules.test.mjs`: money, delivery dates, delivery details, and the change to the normal price on launch day.
- `tests/pages.test.mjs`: that prices, launch day and version numbers are the same everywhere they are written, that the files the pages name
  are there, that every script can be read, and that no key of a kind that can be recognised is in the repository.

GitHub runs them on every push to `main` and on every pull request (`.github/workflows/checks.yml`). A failure there doesn't stop Vercel from publishing, so run them before you push.

## Deploy

Vercel publishes every push to `main` (framework preset "Other", no build command, output directory `.`).

Raise the version numbers with every change, or returning visitors can keep the old copy for a day or more
(`vercel.json` lets browsers reuse it without asking):

- **Homepage**: the `?v=` numbers on `home.css` and `home.js`, in `index.html`. The other pages load `home.css` too, so raise
  it in `account/index.html`, `admin/index.html`, and the policy pages as well.
- **Your orders, the owner's page and the policy**: the `?v=` numbers on their own styles and scripts, in their `index.html`. They share `page.js`.
- **Liquid Noir**: `VERSION` in `liquid-noir/sw.js` and every `?v=` number in `liquid-noir/index.html`, all the same, and the one on
  `glass.js` in the other pages.
