# GLYCE

The whole GLYCE website, at https://www.glyceperipherals.in/, in one repository:

| Page | Address | Files |
|---|---|---|
| Homepage, with the team section | `/` | `index.html`, `assets/` |
| Edge 2.0 in Liquid Noir | `/liquid-noir/` | `liquid-noir/`, with [its own guide](liquid-noir/README.md) |

A plain static site: no build step, no dependencies.

## Structure

```
index.html              The homepage
team/index.html         Sends old links to /team/ on to the homepage's team section, /#team
liquid-noir/            The Liquid Noir product site: page, checkout, offline support, payments guide
404.html                Not-found page for the whole site
favicon.svg
robots.txt
.nojekyll               Tells GitHub Pages to serve files as-is
assets/
  css/home.css          Styles for the homepage
  js/home.js            Smooth wheel scrolling, the GLYCE text-mask landing, glass tiles, section reveals
  images/               The Liquid Noir print, icons, and the team photo in team/
  fonts/                Oxanium and Inter (SIL Open Font License), so nothing loads from Google
vercel.json             Adds the closing slash to /team and /liquid-noir, and says how long browsers may reuse files
```

## The landing

The landing is one solid canvas. `home.js` paints the Liquid Noir print on it, drifting slowly, with black everywhere
outside the letters of GLYCE. As you scroll, it scales the word about the thickest point inside the Y until the letters
cover the whole screen and only the print is left, then the line "Glide that never wears in" comes up over it. On tall
portrait screens the word runs up the screen so it stays large. With reduced motion turned on, the word stays still and
there is no scroll track.

The letters are drawn from their own outlines (Oxanium at weight 800, stored in `home.js`), so the landing doesn't wait
for the font. Add `?debug` to the address for a readout of what it is drawing.

## The glass tiles

The pixel transition from Liquid Noir, with the same tiles and timings. `home.js` uses it in three places:

- **Links to a section**: the tiles cover the screen, the page jumps to the section, and they clear.
- **Links to `/liquid-noir/`**: the tiles cover the screen, then `home.js` leaves a note in the browser's session storage
  and opens the page. `liquid-noir/index.html` reads the note, starts under the same tiles, and its `main.js` clears them.
- **The product picture and the team photo**, which come in through the tiles when they scroll into view.

If the look or timing of the tiles changes, change it in both places: `.px` in `home.css` with `tiles()` in `home.js`, and
`.glassfx` in `liquid-noir/assets/css/styles.css` with `pixels()` in its `main.js`. With reduced motion turned on, there are
no tiles and links work as usual.

## The team photo

Pointing at a person in the photo, or at their card, lights up both and dims everyone else. The outlines of the three people
are the `.who` shapes in `index.html`, in shares of the photo's width and height. A new photo needs new outlines, new line
positions (`.pin`), and new positions for the light (`.dim` in `home.css`).

Where the three cards don't fit side by side (680 px and under), only the highlighted person's card shows. Pointing at,
tapping or tabbing to someone picks them, and they stay picked. It starts with the founder: `pick(3)` in `home.js`.

## Product sites

Each product has its own folder, served under its name. Its paths are all relative, so nothing in it depends on where it
sits. For a new product, add a folder the same way, plus its closing-slash redirect and its cache settings in `vercel.json`.

The homepage links to `/liquid-noir/` in three places (header button, collection card, footer). The price on the
collection card is copied from the product site, so update it if that changes.

glyceperipherals.in used to serve Liquid Noir at its root, so `home.js` unregisters any offline worker left over at
the root of the domain; the one Liquid Noir registers now lives under `/liquid-noir/` and is kept.

## Run locally

```
python -m http.server 8000
```

Then open http://localhost:8000. The links to the other pages work there too.

## Deploy

Vercel publishes every push to `main` (framework preset "Other", no build command, output directory `.`).

Raise the version numbers with every change, or returning visitors can keep the old copy for a day or more
(`vercel.json` lets browsers reuse it without asking):

- **Homepage**: the `?v=` numbers on `home.css` and `home.js`, in `index.html`.
- **Liquid Noir**: `VERSION` in `liquid-noir/sw.js` and the three `?v=` numbers in `liquid-noir/index.html`, all the same.
