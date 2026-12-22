# GLYCE

Single-product site for the Glyce Edge 2.0 frosted glass mousepad in Liquid Noir, at https://www.glyceperipherals.in/liquid-noir/.
Each GLYCE product gets its own site like this one. The GLYCE homepage (the GLYCE-home repo) owns the domain and
serves this site under `/liquid-noir/` by proxying to this project's own address, https://glyce-six.vercel.app/.
The GLYCE logo links back to the homepage.
A plain static site: no build step, no dependencies.

## Structure

```
index.html            Main page
404.html              Not-found page (used by GitHub Pages, Netlify, Vercel, Cloudflare Pages)
favicon.svg
robots.txt
manifest.webmanifest  App name, colours and icons for installing the site as an app
sw.js                 Service worker: offline support (see "Installable app" below)
.nojekyll             Tells GitHub Pages to serve files as-is
assets/
  css/styles.css      All styles
  js/main.js          Page effects: menu, transitions, gallery, scroll animations
  js/checkout.js      Buy now checkout sheet (UI only)
  js/store/           Config, product, order, API client and payment providers
  images/             Product photos
  fonts/              Oxanium and Inter (SIL Open Font License), so nothing loads from Google
  icons/              App and home-screen icons, made from images/top.jpg
vercel.json           How long browsers may reuse files
docs/PAYMENTS.md      How to turn on Razorpay
```

## Run locally

```
python -m http.server 8000
```

Then open http://localhost:8000.

## Deploy

The site root is the repository root, so any static host works with no configuration:

- **GitHub Pages**: Settings → Pages → Deploy from branch → `main`, folder `/ (root)`.
- **Vercel**: Import the repo, framework preset "Other", no build command, output directory `.`.
- **Netlify / Cloudflare Pages**: no build command, publish directory `/` (or `.`).

## Installable app (PWA)

The site installs as an app ("Install" in Chrome and Edge, "Add to Home Screen" on iPhone and Android) and opens offline after the first visit. `sw.js` keeps the page, its styles and scripts, the product images and the fonts; the page itself is always fetched fresh when online, and it names the exact version of the styles and scripts it needs. Payments and any API calls are never cached.

- **On every deploy, bump `VERSION` in `sw.js` and the three `?v=` numbers in `index.html` to the same value.** The new worker then stores fresh copies, takes over at once and clears the old ones. Without the bump, returning visitors can keep the old styles and scripts for a day or more (`vercel.json` lets browsers reuse them without asking).
- If you add a file the page loads at start (a new script module, say), add it to `PRECACHE` in `sw.js` as well.
- Every path is relative, so the same files work at a domain root (glyce-six.vercel.app) and under a path (`/liquid-noir/` on glyceperipherals.in). Keep it that way: a path starting with `/` would point at the homepage.
- While editing locally, tick "Update on reload" in DevTools → Application → Service workers, or changes to images can take a second reload to show.

## Notes

Checkout runs in preview mode: it validates the form and shows a confirmation, but sends nothing and takes no payment. The payment code is split out so Razorpay can be switched on with a small backend and a config change; see [docs/PAYMENTS.md](docs/PAYMENTS.md).

The scripts are ES modules, so open the site through a local server (above), not by double-clicking `index.html`.
