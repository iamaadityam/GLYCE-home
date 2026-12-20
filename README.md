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
  images/               The Liquid Noir print (from the product site) and icons
vercel.json             Serves the product sites under this domain (see below)
```

## The landing

GLYCE is cut out of a black sheet (drawn on a canvas each frame) over the Liquid Noir print, which drifts slowly behind it. As you
scroll, `home.js` scales the word about the thickest point inside the Y until the cut-out covers the whole screen and
only the print is left, then the line "Glide that never wears in" comes up over it. On tall portrait screens the word
runs up the screen so it stays large. With reduced motion turned on, the word stays still and there is no scroll track.

The word is set in Oxanium at weight 800, loaded from Google Fonts; the page waits up to 2.5 s for it before showing
the landing.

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

The site root is the repository root, so any static host works with no configuration:

- **GitHub Pages**: Settings → Pages → Deploy from branch → `main`, folder `/ (root)`.
- **Vercel**: Import the repo, framework preset "Other", no build command, output directory `.`.
- **Netlify / Cloudflare Pages**: no build command, publish directory `/` (or `.`).

Every path is relative, so the same files work at a domain root or under a subfolder.
