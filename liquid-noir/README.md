# Liquid Noir

The product site for the Glyce Edge 2.0 nano-etched glass mousepad in Liquid Noir, at
https://www.glyceperipherals.in/liquid-noir/. The GLYCE logo links back to the homepage, under the glass tiles. How to run and publish the whole
site is in the [main guide](../README.md).

## Structure

```
index.html            Main page
404.html              The not-found page the service worker shows when offline
favicon.svg
manifest.webmanifest  App name, colours and icons for installing the site as an app
sw.js                 Service worker: offline support (see "Installable app" below)
assets/
  css/styles.css      All styles
  js/main.js          Page effects: menu, transitions, gallery, scroll animations
  js/glass.js         The glass tiles and the glass scrollbar, shared with the homepage
  js/checkout.js      Pre-book checkout sheet (UI only)
  js/store/           Config, product, order, API client and payment providers
  images/             Product photos
  fonts/              Oxanium and Inter (SIL Open Font License), so nothing loads from Google
  icons/              App and home-screen icons, made from images/top.jpg
docs/PAYMENTS.md      Payments: turning on Razorpay, where orders arrive, how it works
```

## Installable app (PWA)

The site installs as an app ("Install" in Chrome and Edge, "Add to Home Screen" on iPhone and Android) and opens offline after the first visit. `sw.js` keeps the page, its styles and scripts, the product images and the fonts; the page itself is always fetched fresh when online, and it names the exact version of the styles and scripts it needs. Payments and any API calls are never cached.

- **On every deploy, bump `VERSION` in `sw.js`, every `?v=` number in `index.html`, and the one on `glass.js` in the homepage's `index.html` and in `replacement-policy/index.html`, to the same value.** The new worker then stores fresh copies, takes over at once and clears the old ones. Without the bump, returning visitors can keep the old styles and scripts for a day or more (`vercel.json` lets browsers reuse them without asking).
- If you add a file the page loads at start (a new script module, say), add it to `PRECACHE` in `sw.js` as well.
- Every path is relative, except the logo's link to the homepage. Keep it that way: a path starting with `/` points at the homepage.
- While editing locally, tick "Update on reload" in DevTools → Application → Service workers, or changes to images can take a second reload to show.

## Notes

The pad is on pre-order: the checkout takes a ₹199 deposit by UPI or card through Razorpay, for 50 pads at most. Its server side is the `api/` folder at the top of the repository, and the keys are set on the host. How to turn it on, where orders arrive, what to do with pre-orders and what to change at launch: [docs/PAYMENTS.md](docs/PAYMENTS.md).

The scripts are ES modules, so open the site through a local server (see the [main guide](../README.md)), not by double-clicking `index.html`.
