# GLYCE homepage

The brand site for GLYCE, at https://www.glyceperipherals.in/. Each product has its own site and Vercel project;
this one introduces the brand and serves them under its domain. Currently: Edge 2.0 in Liquid Noir at
https://www.glyceperipherals.in/liquid-noir/.

A plain static site: no build step, no dependencies.

## Structure

```
index.html              The homepage
team/index.html         The team page (shares the homepage's styles and script)
404.html                Not-found page (GitHub Pages, Netlify, Vercel, Cloudflare Pages all use it)
favicon.svg
robots.txt
.nojekyll               Tells GitHub Pages to serve files as-is
assets/
  css/home.css          All styles
  js/home.js            Smooth wheel scrolling, the GLYCE text-mask landing, section reveals
  images/               The Liquid Noir print (from the product site), icons, and the team photo in team/
  fonts/                Oxanium and Inter (SIL Open Font License), so nothing loads from Google
vercel.json             Serves the product sites under this domain (see below), and how long browsers may reuse files
```

## The landing

The landing is one solid canvas. `home.js` paints the Liquid Noir print on it, drifting slowly, with black everywhere
outside the letters of GLYCE. As you scroll, it scales the word about the thickest point inside the Y until the letters
cover the whole screen and only the print is left, then the line "Glide that never wears in" comes up over it. On tall
portrait screens the word runs up the screen so it stays large. With reduced motion turned on, the word stays still and
there is no scroll track.

The letters are drawn from their own outlines (Oxanium at weight 800, stored in `home.js`), so the landing doesn't wait
for the font. Add `?debug` to the address for a readout of what it is drawing.

## Product sites under this domain

This project owns the domain (glyceperipherals.in and www). Each product site stays its own Vercel project, and
`vercel.json` proxies a path on this domain to it:

- `/liquid-noir/` → https://glyce-six.vercel.app/ (the GLYCE repo). `/liquid-noir` without the slash redirects to it.

The product sites use relative paths only, so they work under a path. For a new product, deploy its site as its own
project, then add a redirect and a rewrite for its path here, the same way.

The homepage links to `/liquid-noir/` in three places (header button, collection card, footer). The price on the
collection card is copied from the product site, so update it if that changes.

glyceperipherals.in used to serve Liquid Noir at its root, so `home.js` unregisters any offline worker left over at
the root of the domain; the one Liquid Noir registers now lives under `/liquid-noir/` and is kept.

## Run locally

```
python -m http.server 8000
```

Then open http://localhost:8000.

## Deploy

When `home.css` or `home.js` changes, raise the `?v=` number on it in `index.html` and `team/index.html`. Without that,
returning visitors can keep the old copy for a day or more (`vercel.json` lets browsers reuse it without asking).

The site root is the repository root, so any static host works with no configuration:

- **GitHub Pages**: Settings → Pages → Deploy from branch → `main`, folder `/ (root)`.
- **Vercel**: Import the repo, framework preset "Other", no build command, output directory `.`.
- **Netlify / Cloudflare Pages**: no build command, publish directory `/` (or `.`).

Every path is relative, so the same files work at a domain root or under a subfolder.
