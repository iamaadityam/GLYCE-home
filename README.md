# GLYCE homepage

The brand site for GLYCE. Each product has its own site; this one introduces the brand and links to them.
Currently: Edge 2.0 in Liquid Noir at https://glyceperipherals.in/.

A plain static site: no build step, no dependencies.

## Structure

```
index.html              The page
404.html                Not-found page (GitHub Pages, Netlify, Vercel, Cloudflare Pages all use it)
favicon.svg
robots.txt
.nojekyll               Tells GitHub Pages to serve files as-is
assets/
  css/home.css          All styles
  js/home.js            Smooth wheel scrolling, the GLYCE text-mask landing, section reveals
  images/               The Liquid Noir print (from the product site) and icons
```

## The landing

GLYCE is cut out of a black sheet (an SVG mask) over the Liquid Noir print, which drifts slowly behind it. As you
scroll, `home.js` scales the word about the thickest point inside the Y until the cut-out covers the whole screen and
only the print is left, then the line "Glide that never wears in" comes up over it. On tall portrait screens the word
runs up the screen so it stays large. With reduced motion turned on, the word stays still and there is no scroll track.

The word is set in Oxanium at weight 800, loaded from Google Fonts; the page waits up to 2.5 s for it before showing
the landing.

## Links to product sites

The Liquid Noir site's address is in three links in `index.html` (header button, collection card, footer). Change
all three together. The price on the collection card is copied from the product site, so update it if that changes.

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
