# GLYCE

The whole GLYCE website, at https://www.glyceperipherals.in/, in one repository:

| Page | Address | Files |
|---|---|---|
| Homepage, with the team section | `/` | `index.html`, `assets/` |
| Edge 2.0 in Liquid Noir | `/liquid-noir/` | `liquid-noir/`, with [its own guide](liquid-noir/README.md) |
| Transit damage replacement policy | `/replacement-policy/` | `replacement-policy/`, `assets/css/policy.css`, `assets/js/page.js` |

A plain static site with a small server side for payments: no build step, no dependencies.

## Structure

```
index.html              The homepage
team/index.html         Sends old links to /team/ on to the homepage's team section, /#team
replacement-policy/     The transit damage replacement policy
liquid-noir/            The Liquid Noir product site: page, checkout, offline support, payments guide
api/                    The shop's server side: orders and payments through Razorpay (liquid-noir/docs/PAYMENTS.md)
tools/dev.mjs           Runs the whole site on this computer: node tools/dev.mjs, then http://localhost:8766
package.json            Only tells Node that the .js files are ES modules
404.html                Not-found page for the whole site
favicon.svg
robots.txt
.nojekyll               Tells GitHub Pages to serve files as-is
assets/
  css/home.css          Styles for the homepage
  js/home.js            Smooth wheel scrolling, the GLYCE text-mask landing, glass tiles, section reveals
  css/policy.css        What a policy page adds to home.css
  js/page.js            Wheel scrolling, scrollbar, header and tiles for plain pages such as the policy
  images/               The Liquid Noir print and mousepad, the landing film's first frame, icons, and the team photo in team/
  video/landing.mp4     The film behind the letters on the landing
  fonts/                Oxanium and Inter (SIL Open Font License), so nothing loads from Google
vercel.json             Adds the closing slash to /team, /liquid-noir and /replacement-policy, connects the shop to api/, and says how long browsers may reuse files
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
- **Links to `/liquid-noir/`**: the tiles cover the screen, then `home.js` leaves a note in the browser's session storage
  and opens the page. `liquid-noir/index.html` reads the note, starts under the same tiles, and its `main.js` clears them.
  Liquid Noir's logo opens the homepage the same way round (`glassTrip` in `glass.js`).
- **The team photo**, which comes in through the tiles when it scrolls into view.

Both pages load `liquid-noir/assets/js/glass.js`, which draws the tiles on one canvas, so their look and timing are changed
there, once. If the file changes, raise its `?v=` number in both `index.html` files and in `replacement-policy/index.html`, and
`VERSION` in `liquid-noir/sw.js`, together. With reduced motion turned on, there are no tiles and links work as usual.

## The scrollbar

The thin glass scrollbar from Liquid Noir, also in `glass.js`; its styles are `.sbar` in each page's stylesheet. Only devices
with a mouse get it. Phones and tablets keep their own, and so does a browser without JavaScript.

## Keeping it smooth

The first time a browser draws a kind of effect (a blur, a gradient, a rounded cut), everything on screen can stop for up to a
third of a second while the graphics card prepares. So as each page opens, or later while nothing is moving, `glassReady` in
`glass.js` shows it small samples of every effect to come, too faint to see. The homepage does it before the landing fades in:
a few frames, or up to a second on someone's first visit. When you add a new kind of effect to a page, add
a sample of it there.

## The mousepad picture

`assets/images/liquid-noir-pad.webp`, on the product card, is the print with the pad's rounded corners, glass edge and shadow
already in it, on a see-through background. A new design needs a new picture, with the pad 310 of the picture's 422 across.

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
folder: it would hand `.env.local`, with your Razorpay test keys, to anyone on the same network.

## Deploy

Vercel publishes every push to `main` (framework preset "Other", no build command, output directory `.`).

Raise the version numbers with every change, or returning visitors can keep the old copy for a day or more
(`vercel.json` lets browsers reuse it without asking):

- **Homepage**: the `?v=` numbers on `home.css` and `home.js`, in `index.html`. `replacement-policy/index.html` loads `home.css` too, so
  raise it there as well, and the numbers on `policy.css` and `page.js` when those change.
- **Liquid Noir**: `VERSION` in `liquid-noir/sw.js` and every `?v=` number in `liquid-noir/index.html`, all the same.
