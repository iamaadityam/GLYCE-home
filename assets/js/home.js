// GLYCE homepage: smooth wheel scrolling, the GLYCE text-mask landing, glass tiles, and section reveals. No dependencies.
(page => {
  // Opened under another page's tiles, it starts once its own are on screen: starting takes a while, and the browser gives up on
  // the last page's picture meanwhile, which left the screen black
  const wall = document.querySelector('.wall');
  if (wall && wall._shown) wall._shown.then(() => requestAnimationFrame(() => setTimeout(page))); else page();
})(() => {
'use strict';
const $ = s => document.querySelector(s);
const html = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
// Move the page at once, past the stylesheet's smooth scrolling. The option does it without touching any styles; browsers
// too old for it have no smooth scrolling to get past.
const jump = 'scrollBehavior' in html.style ? y => scrollTo({ left: 0, top: y, behavior: 'instant' }) : y => scrollTo(0, y);

// glyceperipherals.in used to serve the Liquid Noir site at its root, and returning visitors may still have its offline
// worker registered for the whole domain. That site now lives under /liquid-noir/ with its own worker, so retire the old one.
if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => {
  if (new URL(r.scope).pathname === '/') r.unregister();
})).catch(() => {});

// A refresh starts from the very top (the landing), not wherever the page was left, unless the address names a section
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
if (!location.hash) scrollTo(0, 0);
// An address that names a section goes there at once: gliding, the page would rush past everything above it, perhaps as the tiles it was
// opened under are clearing
else { const s = document.getElementById(location.hash.slice(1)); if (s && s.id !== 'top') { html.style.scrollBehavior = 'auto'; s.scrollIntoView(); html.style.scrollBehavior = ''; } }

let busy = false;                    // while a link's tiles are over the screen
let taping = false;                  // while the tape of words runs past
let prepared = still || !window.glassReady;   // once the graphics card is ready for this page (at the end)
let dark = !prepared;                // until then, or until the visitor scrolls, the landing waits to fade in
let calm = prepared, overdue = false;   // and the landing's rehearsal is over too, or taking too long: until then, the line under Scroll holds still
const pause = ms => new Promise(r => setTimeout(r, ms));

// Smooth scrolling for mouse wheels and trackpads, as on the product sites: each wheel step moves a target and the page
// eases toward it every frame. Touch keeps its native momentum; reduced motion keeps plain scrolling. Anything else that
// moves the page (scrollbar drag, keys, links) takes over at once.
const SMOOTH = !still && matchMedia('(pointer:fine)').matches;
if (SMOOTH) {
  let target = scrollY, cur = scrollY, raf = 0, last = 0;
  const max = () => html.scrollHeight - innerHeight;
  const step = now => {
    const dt = last ? Math.min(64, now - last) : 16.7; last = now;
    cur += (target - cur) * (1 - Math.pow(1 - .085, dt / 16.7));
    if (Math.abs(target - cur) < .4) cur = target;
    jump(cur);
    if (cur !== target) raf = requestAnimationFrame(step); else { raf = 0; last = 0; }
  };
  addEventListener('wheel', e => {
    if (e.ctrlKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    const d = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? innerHeight : 1);
    if (!raf) cur = scrollY;
    target = clamp((raf ? target : scrollY) + d, 0, max());
    if (!raf) raf = requestAnimationFrame(step);
  }, { passive: false });
  addEventListener('scroll', () => { if (raf && Math.abs(scrollY - cur) > 3) { cancelAnimationFrame(raf); raf = 0; last = 0; cur = target = scrollY; } }, { passive: true });
}
// The glass scrollbar, as on Liquid Noir (glass.js; mouse devices only)
if (window.glassBar) glassBar($('#sbar'), null, { jump });
else html.classList.add('nobar');       // glass.js never came: the browser's own scrollbar

// ---------- Landing: GLYCE as a window onto a film of the pad ----------
// One solid canvas paints the whole picture: the film, then black everywhere except inside the letters. The word is sized
// to the screen, and as the track scrolls it scales about the thickest point inside the Y, so the letters grow past the
// edges of the screen and the film fills it. The letters are drawn from their own outlines, so nothing here waits for
// the font, measures text, reads the canvas back or needs see-through layers. (Earlier versions laid a black sheet with the
// word cut out of it over the picture. In one visitor's Brave the picture or the sheet went missing: black letters, or the
// picture everywhere before any scrolling. That is also why the film isn't shown by the page itself, under a mask.)
let settle = () => {};             // puts the landing straight to where the page is, without easing there
let landed = () => true;           // whether the landing has faded in and, unless it was scrolled past, finished its rehearsal
let filming = () => false;         // whether the film is playing on screen
const intro = $('.intro'), stage = $('.stage'), view = $('.view'), own = view && view.getContext && view.getContext('2d', { alpha: false });
let g = own;                       // what the landing is being painted on: the canvas on show, or the rehearsal's

if (intro && g) {
  const reveal = $('.reveal'), img = $('.art img'), fades = [...stage.querySelectorAll('.hud,.cue')];
  const ZOOM = .72;                   // share of the track spent zooming; the rest holds on the film with its line
  const RATE = SMOOTH ? .2 : .12;     // how fast the zoom catches up with the scroll (the page already glides on wheels)

  // G, L, Y, C and E in Oxanium 800, set as the font sets them (kerning included), in thousandths of the font size from the
  // middle of the word: [first point, then points; a pair of points is a curve: its control point and its end]
  const WORD = [
    [[-1443.5,175.5625],[-1443.5,-162.4375],[-1443.5,-338.4375,-1267.5,-338.4375],[-985.5,-338.4375],[-907.5,-278.4375],[-907.5,-181.4375],[-1258.5,-181.4375],[-1269.5,-181.4375,-1269.5,-170.4375],[-1269.5,183.5625],[-1269.5,194.5625,-1258.5,194.5625],[-1061.5,194.5625],[-1061.5,78.5625],[-1174.5,78.5625],[-1174.5,-78.4375],[-887.5,-78.4375],[-887.5,351.5625],[-1267.5,351.5625],[-1443.5,351.5625,-1443.5,175.5625]],
    [[-751.5,351.5625],[-751.5,-338.4375],[-577.5,-338.4375],[-577.5,194.5625],[-298.5,194.5625],[-298.5,351.5625]],
    [[-347.5,-306.4375],[-327.5,-338.4375],[-178.5,-338.4375],[-47.5,-73.4375],[83.5,-338.4375],[232.5,-338.4375],[252.5,-306.4375],[39.5,113.5625],[39.5,351.5625],[-134.5,351.5625],[-134.5,113.5625]],
    [[337.5,175.5625],[337.5,-162.4375],[337.5,-338.4375,513.5,-338.4375],[772.5,-338.4375],[850.5,-278.4375],[850.5,-181.4375],[522.5,-181.4375],[511.5,-181.4375,511.5,-170.4375],[511.5,183.5625],[511.5,194.5625,522.5,194.5625],[850.5,194.5625],[850.5,291.5625],[772.5,351.5625],[513.5,351.5625],[337.5,351.5625,337.5,175.5625]],
    [[978.5,351.5625],[978.5,-338.4375],[1461.5,-338.4375],[1461.5,-181.4375],[1152.5,-181.4375],[1152.5,-78.4375],[1431.5,-78.4375],[1431.5,78.5625],[1152.5,78.5625],[1152.5,194.5625],[1461.5,194.5625],[1461.5,351.5625]]
  ];
  // The Y's heart, the centre of the largest circle that fits inside it, and that circle's radius
  const HX = -52, HY = 39.0625, HR = 119.64;
  const paths = WORD.map(([p0, ...ps]) => {
    const p = new Path2D(); p.moveTo(...p0);
    ps.forEach(q => q.length === 4 ? p.quadraticCurveTo(...q) : p.lineTo(...q));
    p.closePath(); return p;
  });
  // The same outlines as plain corners, curves split into short straight lines, for the pacing and the bounds
  const polys = WORD.map(([p0, ...ps]) => {
    const out = [p0]; let [x, y] = p0;
    ps.forEach(q => {
      if (q.length === 2) out.push(q);
      else for (let i = 1; i <= 8; i++) { const t = i / 8, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; out.push([a * x + b * q[0] + c * q[2], a * y + b * q[1] + c * q[3]]); }
      [x, y] = q.slice(-2);
    });
    return out;
  });
  const span = ps => [Math.min(...ps.map(p => p[0])), Math.max(...ps.map(p => p[0]))];
  const bounds = polys.map(span);

  let W = 0, H = 0, dpr = 1, up = false;           // the screen, and whether the word runs up it
  let L = 0, A = 0, u = 1, hx = 0, hy = 0, S = 40;  // along and across the word, its scale, its heart, the full zoom
  let cur = null, target = 0, shown = true, raf = 0, last = 0, painted = 0, ready = false;
  // Pacing table: how far the zoom has gone (U, a share of the way to S in log terms) against how far along the reveal
  // looks (V). Built in layout() for each screen, so equal scrolling brings an equal amount of change.
  let U = [0, 1], V = [0, 1];

  const hdrEl = $('.hdr'), later = f => window.requestIdleCallback ? requestIdleCallback(f, { timeout: 1500 }) : setTimeout(f, 300);
  let layouts = 0, headH = 0;
  // What the last picture left behind: the letters' shape at its zoom, and whether the whole canvas needs painting again
  let hole = null, holeS = 0, seen = [], whole = true;
  const layout = () => {
    W = stage.clientWidth; H = stage.clientHeight;
    if (!W || !H) return;
    // Sharp on high-density screens, but no more than twice the pixels, to stay quick on phones
    dpr = Math.min(2, devicePixelRatio || 1);
    view.width = Math.round(W * dpr); view.height = Math.round(H * dpr);
    // On tall portrait screens the word runs up the screen, so it can be as big as on a desktop
    up = H > W * 1.2; L = up ? H : W; A = up ? W : H;
    // Fit the word along the screen (leaving room for the header and the scroll cue when upright), never more than half as thick
    u = Math.min(L * (up ? .76 : W < 700 ? .9 : .84) / 3.023, A * .5 / .69) / 1000;
    hx = HX * u; hy = HY * u;
    // Scale at which the circle round the heart covers the farthest corner of the screen, with a margin
    S = Math.hypot(L / 2 + Math.abs(hx), A / 2 + Math.abs(hy)) / (HR * u) * 1.1;
    hole = null; whole = true; headH = hdrEl ? hdrEl.offsetHeight : 0;
    // The table is only needed once the zoom starts, so it is worked out when the page is quiet, or at the first scroll
    paced = false; const id = ++layouts; later(() => { if (!paced && id === layouts) pace(); });
  };

  // How much the picture changes at each step of the zoom, worked out on a coarse grid: the share of the screen that turns
  // from black to film or back. A zoom that is even in log terms keeps the letters moving at a steady speed, but nearly
  // all the change comes in a burst, when the letters grow past the edges of the screen, and then little happens while the
  // zoom finishes. So the zoom is paced by a mix of the two, smoothed and kept within a band: the burst is spread out, the
  // quiet end is cut short, and the zoom never stops or lurches.
  const MIX = .6;                     // weight of the picture's change; the rest is the zoom itself
  const edges = polys.map(ps => {
    const f = [];
    for (let a = ps.length - 1, b = 0; b < ps.length; a = b++) if (ps[a][1] !== ps[b][1]) f.push(ps[a][0], ps[a][1], ps[b][0], ps[b][1]);
    return Float64Array.from(f);
  });
  const xs = new Float64Array(32);
  let paced = true;
  const pace = () => {
    paced = true;
    const N = 64, k = Math.min(1, 160 / Math.max(L, A)), w = Math.max(8, Math.round(L * k)), h = Math.max(8, Math.round(A * k));
    const lnS = Math.log(S), m = 1 / (N - 1), diff = [];
    let prev = new Uint8Array(w * h), open = new Uint8Array(w * h);
    for (let i = 0; i < N; i++) {
      const s = Math.exp(lnS * i * m);
      const col = x => clamp(Math.ceil((hx + (x * u - hx) * s + L / 2) * k - .5), 0, w);
      open.fill(0);
      for (let j = 0; j < h; j++) {
        const y = (hy + ((j + .5) / k - A / 2 - hy) / s) / u;
        for (const e of edges) {
          // Where this row crosses the letter's outline, kept in order from left to right
          let c = 0;
          for (let a = 0; a < e.length; a += 4) if ((e[a + 1] > y) !== (e[a + 3] > y)) {
            const x = e[a] + (y - e[a + 1]) * (e[a + 2] - e[a]) / (e[a + 3] - e[a + 1]);
            let b = c++; for (; b > 0 && xs[b - 1] > x; b--) xs[b] = xs[b - 1]; xs[b] = x;
          }
          for (let n = 0; n + 1 < c; n += 2) for (let x = col(xs[n]), to = col(xs[n + 1]); x < to; x++) open[j * w + x] = 1;
        }
      }
      if (i) { let n = 0; for (let j = 0; j < w * h; j++) n += open[j] ^ prev[j]; diff.push(n); }
      [prev, open] = [open, prev];
    }
    const total = diff.reduce((a, b) => a + b, 0);
    let d = diff.map(n => total > 0 ? MIX * n / total + (1 - MIX) * m : m);
    for (let pass = 0; pass < 12; pass++) d = d.map((v, i) => (d[Math.max(0, i - 1)] + 2 * v + d[Math.min(N - 2, i + 1)]) / 4);
    d = d.map(v => clamp(v, .7 * m, 1.5 * m));
    const sum = d.reduce((a, b) => a + b, 0);
    U = [0]; V = [0];
    d.forEach((v, i) => { U.push((i + 1) * m); V.push(V[i] + v / sum); });
    V[N - 1] = 1;
  };
  // Zoom share (0 to 1) for a reveal share v, read off the table
  const zoomAt = v => {
    if (v <= 0) return 0; if (v >= 1) return 1;
    if (!paced) pace();
    let a = 0, b = V.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (V[m] <= v) a = m; else b = m; }
    return U[a] + (U[b] - U[a]) * (v - V[a]) / ((V[b] - V[a]) || 1);
  };

  const progress = () => { const r = intro.getBoundingClientRect(), len = r.height - innerHeight; return len > 0 ? clamp(-r.top / len) : 0; };

  // The film: a silent loop of the pad, assets/video/landing.mp4, shown as it is. What the landing paints is a copy of its
  // latest frame, made once for each, so painting never has to wait for the film, not even as it starts over. The copy
  // begins as the film's first frame, a picture that loads first and fades in; the film takes over from it as soon as enough
  // of it is here, usually while the fade has hardly begun. Where a film can't play by itself (a phone saving power or data,
  // say), the picture stays, and drifts slowly instead.
  let print = null, px = null, fade = 0, drift = 0;
  let film = null, enough = false, rolling = false, fresh = false, asked = false, at = -1;
  const load = () => {
    if (print || !img || !img.complete || !img.naturalWidth) return;   // half loaded, it would be copied blank
    print = document.createElement('canvas'); px = print.getContext('2d', { alpha: false });
    print.width = img.naturalWidth; print.height = img.naturalHeight; px.drawImage(img, 0, 0);
    print.addEventListener('contextrestored', () => { px.drawImage(img, 0, 0); copy(); whole = fresh = true; wake(); });   // the graphics card dropped it
    film = $('.art video');          // (index.html takes it away for visitors who shouldn't get it)
    if (!film) return;
    // Enough of it is here once the browser expects it to play through without stopping, or won't fetch more unasked, as on iPhones.
    // If neither is said and nothing arrives for 3 seconds, it just tries.
    let quiet = 0;
    const go = () => { clearTimeout(quiet); enough = true; wake(); }, more = () => { clearTimeout(quiet); if (!enough) quiet = setTimeout(go, 3000); };
    ['canplaythrough', 'suspend'].forEach(k => film.addEventListener(k, go, { once: true })); ['loadstart', 'progress'].forEach(k => film.addEventListener(k, more));
    film.addEventListener('error', () => { film = null; rolling = false; wake(); }, { once: true });
    film.addEventListener('pause', () => { if (shown) setTimeout(wake, 250); });   // paused by the browser: tick() has it carry on
    if (sighted) sight();
    if (film.error) film = null; else if (film.readyState > 3 || film.networkState === 1) go(); else if (film.getAttribute('src')) more();
  };
  // index.html has started its download. Not with a link to a section, though: then the page starts at the top and moves on to the
  // section once it has loaded, and may never come back, so the film waits until the landing is on screen to stay.
  let settled = !location.hash || location.hash === '#top';
  let sighted = false;                 // (perhaps before the picture is here: load() asks again)
  const sight = () => { if (!shown) return; sighted = true; if (film && !film.getAttribute('src')) film.src = 'assets/video/landing.mp4'; };
  // (Between frames, as the film starts over, there may be nothing to draw: then the copy stays as it is)
  const copy = () => { if (!film || !rolling) return false; at = film.currentTime; px.drawImage(film, 0, 0, print.width, print.height); return fresh = true; };
  // Told of each new frame where the browser can say so; elsewhere tick() works out from the time when there is one
  const told = 'requestVideoFrameCallback' in HTMLVideoElement.prototype, FPS = 24, frame = t => Math.floor(t * FPS);
  const next = () => { if (film && rolling && !asked) { asked = true; film.requestVideoFrameCallback(() => { asked = false; if (copy()) wake(); next(); }); } };
  const roll = () => {
    const f = film, p = f.play();
    if (!rolling) { rolling = true; if (told) next(); }
    if (p && p.catch) p.catch(e => {
      // Refused (and not just interrupted by a pause): carry on with the picture, and ask again at the first tap
      if (e.name !== 'NotAllowedError' || film !== f) return;
      film = null; rolling = false; wake();
      const again = () => { ['touchend', 'click'].forEach(k => removeEventListener(k, again)); if (!f.error) { film = f; if (shown) roll(); } };
      ['touchend', 'click'].forEach(k => addEventListener(k, again));
    });
  };
  // Easing curves as in CSS
  const curve = (x1, y1, x2, y2) => t => {
    if (t <= 0) return 0; if (t >= 1) return 1;
    const at = (a, b, v) => ((1 - 3 * b + 3 * a) * v + 3 * b - 6 * a) * v * v + 3 * a * v;
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) { const v = (lo + hi) / 2; if (at(x1, x2, v) < t) lo = v; else hi = v; }
    return at(y1, y2, (lo + hi) / 2);
  };
  const EASE = curve(.25, .1, .25, 1), INOUT = curve(.42, 0, .58, 1);
  const FADE = 1.4, DRIFT = 28;       // seconds

  // The part of the canvas the word covers at zoom s, in canvas pixels: [left, top, width, height]
  const T = -338.4375, B = 351.5625;   // the letters' top and bottom
  const wordBox = s => {
    const a0 = hx + (bounds[0][0] * u - hx) * s, a1 = hx + (bounds[4][1] * u - hx) * s, b0 = hy + (T * u - hy) * s, b1 = hy + (B * u - hy) * s;
    const [l, t, r, b] = up ? [b0, -a1, b1, -a0] : [a0, b0, a1, b1];
    const X = clamp(Math.floor((W / 2 + l - 3) * dpr), 0, view.width), Y = clamp(Math.floor((H / 2 + t - 3) * dpr), 0, view.height);
    return [X, Y, clamp(Math.ceil((W / 2 + r + 3) * dpr), 0, view.width) - X, clamp(Math.ceil((H / 2 + b + 3) * dpr), 0, view.height) - Y];
  };

  // The whole picture at zoom s: the film grown by grow, black outside the letters at opacity black, a white hairline round
  // them at opacity edge (it shows their shape where the film behind is dark), and the film dimmed by dim.
  // While the black is solid, everything outside the word's box is black too, so only the box is painted; and when just the
  // film has moved on, the rest of the canvas is left as it is.
  const paint = (s, grow, black, edge, dim) => {
    const full = print && fade >= FADE, solid = black >= 1, box = solid ? wordBox(s) : [0, 0, view.width, view.height];
    const same = !whole && solid && full && s === holeS;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#000';
    // Once it has faded in, the film covers all of the box, so the black goes underneath only where it will show
    if (!same && (solid || !full)) g.fillRect(0, 0, view.width, view.height);
    whole = false;
    g.save();
    if (solid) { g.beginPath(); g.rect(...box); g.clip(); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (print && fade > 0) {
      const d = drift / DRIFT % 2, t = INOUT(d < 1 ? d : 2 - d);
      const iw = print.width, ih = print.height, fit = Math.max(W / iw, H / ih);
      // Dimming the film over black is the same as drawing it that much fainter
      if (full && dim > 0) g.fillRect(0, 0, W, H);
      g.globalAlpha = EASE(fade / FADE) * (1 - dim);
      g.translate(W / 2, H / 2); g.scale(grow, grow);
      if (t) { g.scale(1 + .08 * t, 1 + .08 * t); g.translate(.016 * t * W, .012 * t * H); g.rotate(.8 * t * Math.PI / 180); }
      g.imageSmoothingQuality = 'medium';
      g.drawImage(print, -iw * fit / 2, -ih * fit / 2, iw * fit, ih * fit);
    }
    // Past this zoom the letters cover the whole screen (S allows a margin over it), so there is no black left to draw
    if (black > 0 && s < S / 1.1) {
      // From here on in the word's own units, turned a quarter anticlockwise when it runs up the screen
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.translate(W / 2, H / 2);
      if (up) g.rotate(-Math.PI / 2);
      g.translate(hx * (1 - s), hy * (1 - s)); g.scale(s * u, s * u);
      if (!hole || s !== holeS) {
        // The screen's edges in those units, a little over; letters wholly outside them are skipped
        const x0 = (hx + (-L / 2 - 2 - hx) / s) / u, x1 = (hx + (L / 2 + 2 - hx) / s) / u;
        const y0 = (hy + (-A / 2 - 2 - hy) / s) / u, y1 = (hy + (A / 2 + 2 - hy) / s) / u;
        seen = paths.filter((p, i) => bounds[i][1] > x0 && bounds[i][0] < x1);
        hole = new Path2D(); hole.rect(x0, y0, x1 - x0, y1 - y0); seen.forEach(q => hole.addPath(q));
      }
      g.globalAlpha = black; g.fillStyle = '#000'; g.fill(hole, 'evenodd');
      if (edge > 0) { g.globalAlpha = 1; g.strokeStyle = `rgba(255,255,255,${(.34 * edge).toFixed(3)})`; g.lineWidth = 1 / (s * u); seen.forEach(q => g.stroke(q)); }
    }
    holeS = s;
    g.restore();
  };
  view.addEventListener('contextrestored', () => { whole = fresh = true; wake(); });

  // Add ?debug to the address for a readout of what the landing is drawing
  let dbg = null, took = 0;
  if (/[?&]debug\b/.test(location.search)) {
    dbg = document.createElement('pre');
    dbg.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;margin:0;padding:8px 10px;background:#000;color:#fff;font:11px/1.6 ui-monospace,Consolas,monospace;border:1px solid #555;pointer-events:none;white-space:pre';
    document.body.appendChild(dbg);
  }

  // Styles are written only when they change
  const was = {}, put = (k, v, f) => { if (was[k] !== v) { was[k] = v; f(v); } };
  const cueLine = $('.cue i');
  const bare = on => { if (hdrEl) put('bare', on, v => hdrEl.classList.toggle('bare', v)); };
  // What the landing looks like at a point p of the scroll
  const pose = p => {
    const z = clamp(p / ZOOM);
    // A gentle ease in and out: it eases off at both ends but never stops, so the first bit of scrolling already moves the word
    const e = z + (z * z * (3 - 2 * z) - z) * .5;
    // Exponential zoom, paced so the film appears at an even rate; the black fades away at the very end
    const s = Math.pow(S, zoomAt(e)), black = 1 - clamp((z - .86) / .14);
    const rv = clamp((p - ZOOM - .03) / .14), re = 1 - Math.pow(1 - rv, 3);
    return { z, s, black, re, draw: () => paint(s, 1 + .1 * e, black, 1 - clamp(z * 2.5), .45 * re) };
  };
  const render = () => {
    const p = cur || 0, { z, s, black, re, draw } = pose(p);
    const t0 = performance.now();
    draw(); fresh = false;
    took = took * .9 + (performance.now() - t0) * .1;
    const f = 1 - clamp(z * 6);
    put('f', f, v => fades.forEach(el => { el.style.opacity = v; }));
    if (cueLine) put('cue', f > 0 && calm, v => { cueLine.style.animationPlayState = v ? '' : 'paused'; });
    put('re', rehearsing ? .001 : re.toFixed(3), v => { reveal.style.opacity = v; });
    put('ry', (rehearsing ? nudge : (1 - re) * 30).toFixed(1), v => { reveal.style.transform = `translate3d(0,${v}px,0)`; });
    // Blurring solid black shows nothing, so the header button's blur rests until the word reaches it. With reduced motion
    // the landing scrolls away with the page instead of staying put, so the blur stays on.
    bare(!rehearsing && !still && black >= 1 && wordBox(s)[1] > (headH + 4) * dpr);
    if (dbg) dbg.textContent = `landing 3, solid canvas \u00b7 ${navigator.brave ? 'Brave' : 'browser'}\nscreen ${W}\u00d7${H} @${dpr} \u00b7 full zoom ${S.toFixed(2)} \u00b7 film ${rolling ? at.toFixed(2) + ' s' : film ? 'waiting' : print ? 'still picture' : 'not loaded'}\nscroll ${p.toFixed(3)} \u00b7 zoom ${s.toFixed(3)} \u00b7 black ${black.toFixed(2)} \u00b7 ${took.toFixed(1)} ms`;
  };

  // The first time a page draws a kind of effect, the graphics card has to prepare for it, and everything waits, for a tenth of
  // a second or more. So once the picture has faded in, the zoom plays through once on a second canvas, a frame a step, with the
  // closing line and the header button's blur, all too faint to see. The first scroll ends it.
  // It starts from the end, where most of what is new to the card comes in, and picks up where it left off when the page is next at
  // rest before that point.
  const STEPS = 50;
  let rehearsing = false, left = still ? -1 : STEPS, nudge = 0, spare = null, moved = -1e4;
  const rehearse = () => {
    rehearsing = true;
    if (!spare) { spare = view.cloneNode(false); spare.style.opacity = .001; }
    const c = spare, x = c.getContext('2d', { alpha: false }), from = target;
    if (c.width !== view.width || c.height !== view.height) { c.width = view.width; c.height = view.height; }
    view.after(c);
    let n = 0;
    const next = () => {
      if (busy || target !== from || left < 0 || c.width !== view.width || c.height !== view.height) {
        rehearsing = false; nudge = 0; c.remove(); if (left < 0) spare = null; whole = true; render(); return;
      }
      g = x; whole = true; pose(left-- / STEPS).draw(); g = own; whole = true;
      // The closing line is drawn where it will come to rest, so it is sharp there, then moved a little, as when it slides in
      if (++n === 8) { nudge = .4; render(); }
      requestAnimationFrame(next);
    };
    next(); render();
  };

  // One loop while the landing is on screen: every frame while the zoom is catching up with the scroll or the picture is
  // fading in; otherwise once for each frame of the film, or, without a film, about 30 times a second for the drift, which
  // moves a fraction of a pixel at a time. It sleeps in between.
  let timer = 0, zoomed = 0;
  const tick = now => {
    raf = 0;
    if (!ready || !shown) { last = zoomed = 0; bare(false); return; }
    const dt = last ? Math.min(100, now - last) : 16.7; last = now;
    let moving = cur !== target;
    if (moving) {
      cur += (target - cur) * (1 - Math.pow(1 - RATE, (zoomed ? Math.min(64, now - zoomed) : 16.7) / 16.7));
      if (Math.abs(target - cur) < .0003) cur = target;
      zoomed = moved = now;
    } else zoomed = 0;
    if (print && fade < FADE && !dark) { fade = still ? FADE : Math.min(FADE, fade + dt / 1000); moving = true; }
    const drifts = print && !film && !still;
    if (drifts) drift += dt / 1000;
    if (rolling && !told && frame(film.currentTime) !== frame(at)) copy();
    if (moving || fresh || (drifts && now - painted > 30)) { painted = now; render(); }
    if (left >= 0 && fade >= FADE && !rehearsing && !moving && !busy && print && target < ZOOM * .86 && now - moved > 1000) rehearse();
    if (!calm && (overdue || (prepared && landed()))) { calm = true; render(); }
    // The film starts, or carries on if the browser has paused it (after a switch to another app, say)
    if (film && enough && !dark && film.paused && film.getAttribute('src')) roll();
    if (moving || (rolling && !told)) raf = requestAnimationFrame(tick);
    else if (!still && !(rolling && told && calm)) timer = setTimeout(wake, Math.max(0, (drifts ? painted : now) + 26 - performance.now()));
    else last = 0;
  };
  const wake = () => { clearTimeout(timer); if (!raf) raf = requestAnimationFrame(tick); };
  const onScroll = () => {
    if (!ready) return;
    target = still ? 0 : progress(); if (target > 0) dark = false;
    if (cur === null) { cur = target; render(); }
    wake();
  };

  layout(); load(); ready = true; onScroll();
  if (img && !print) img.addEventListener('load', () => { load(); wake(); }, { once: true });

  settle = () => { cur = null; onScroll(); };
  landed = () => !shown || (fade >= FADE && !rehearsing && (left < 0 || target > 0));
  filming = () => shown && rolling;
  addEventListener('scroll', onScroll, { passive: true });
  // Redraw for a new screen size straight away (before the next paint), so the picture is never shown stretched or short
  let lw = W, lh = H;
  const resized = () => {
    if (stage.clientWidth === lw && stage.clientHeight === lh) return;
    lw = stage.clientWidth; lh = stage.clientHeight;
    layout(); cur = null; onScroll();
  };
  if ('ResizeObserver' in window) new ResizeObserver(resized).observe(stage); else addEventListener('resize', resized);
  // Nothing is drawn while the landing is off screen, and the film waits
  if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => {
    shown = en.isIntersecting; if (shown) { if (settled) sight(); else setTimeout(sight, 3000); onScroll(); } else settled = true;
    if (!shown && film) film.pause();
  }).observe(intro); else sight();
  // Back to this tab, or back to this page
  addEventListener('pageshow', () => wake()); document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
}

// ---------- Header: solid once the landing has scrolled away ----------
const hdr = $('.hdr'), top = $('.intro');
if (hdr && top) {
  let was = null, queued = false;
  const solid = () => { queued = false; const v = top.getBoundingClientRect().bottom < hdr.offsetHeight + 1; if (v !== was) hdr.classList.toggle('solid', was = v); };
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(solid); } };
  addEventListener('scroll', later, { passive: true }); addEventListener('resize', later); solid();
}

// ---------- Marquee: the same speed as the tickers on the product sites ----------
const run = $('.tape .run');
let retape = () => {};               // the words have changed, and with them the length
if (run && !still) {
  const PX = 58;                     // pixels a second, as the product sites' tickers move
  const speed = () => { const w = run.scrollWidth / 2; if (w) run.style.animationDuration = (w / PX).toFixed(1) + 's'; };
  speed(); retape = speed;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(speed);
  let st = 0; addEventListener('resize', () => { clearTimeout(st); st = setTimeout(speed, 150); });
  // It only runs while it can be seen
  if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => { taping = en.isIntersecting; run.style.animationPlayState = taping ? '' : 'paused'; }, { rootMargin: '200px 0px' }).observe(run.parentElement);
}

// ---------- Pre-booking, or normal sale ----------
// index.html goes by this device's clock. The shop's own answer (as in checkout.js) corrects it, because that clock may be wrong or the
// page open since yesterday. It is asked once the page has gone quiet, at midnight on launch day, and when the page is looked at again.
if (window.fetch && window.glyceLaunch) {
  const html = document.documentElement, due = () => Date.now() >= glyceLaunch;
  let asked = 0;
  const ask = async fresh => {
    const before = asked; asked = Date.now();
    let left;                          // a number while pre-booking, null on normal sale, undefined if the shop can't say
    try { const res = await fetch('/api/prebook' + (fresh ? '?at=' + asked : '')); if (res.ok) left = (await res.json()).left; } catch (e) { /* offline */ }
    // Answers are kept for 20 seconds, so right after midnight one can be from before it
    if (left !== undefined && !fresh && (left === null) !== due()) return ask(true);
    const live = left === null || (left === undefined ? (before < glyceLaunch && due()) || html.classList.contains('live') : false);
    if (live !== html.classList.contains('live')) { html.classList.toggle('live', live); retape(); }
  };
  addEventListener('load', () => setTimeout(() => window.requestIdleCallback ? requestIdleCallback(() => ask(), { timeout: 5000 }) : ask(), 2500), { once: true });
  const again = () => { if (asked && !document.hidden && Date.now() - asked > 6e4) ask(); };
  document.addEventListener('visibilitychange', again); addEventListener('pageshow', again);
  const wait = glyceLaunch - Date.now();
  if (wait > 0 && wait < 2147483647) setTimeout(() => ask(true), wait + 1000);
}

// ---------- Glass tiles: the pixel transition from the Liquid Noir site (liquid-noir/assets/js/glass.js) ----------
const lite = matchMedia('(pointer:coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
const glassTiles = window.glassTiles || { cover: async () => {}, clear: async () => {} };
const print = new Image();           // the print, for the tiles; the scrollbar and the names use the same file
print.src = 'assets/images/liquid-noir.jpg';
Promise.race([print.decode ? print.decode().catch(() => {}) : 0, pause(3000)]);
const cover = async (box, cols, sync) => {
  // (still downloading, on a slow connection? A moment, then plain dark glass)
  if (print.decode) await Promise.race([print.decode().catch(() => {}), pause(400)]);
  return glassTiles.cover(box, { cols, sync, print, lite });
};

// Links to a section, or to the top (the logo, even when the page is there already): the tiles cover the screen, the page changes
// under them, and they clear. Liquid Noir opens under the same tiles and clears them itself, and so does this page when a logo
// elsewhere opens it (glassTrip in glass.js; index.html puts them up).
let arrive = async () => {}, arrived = () => {};   // the tiles this page was opened under: up, and to be cleared
if (!still && window.glassTiles) {
  const wall = $('.wall');
  const cols = () => innerWidth < 700 || lite ? 10 : 15;
  const clear = async () => { await glassTiles.clear(wall, { sync: true }); wall.style.pointerEvents = ''; busy = false; };
  const frames = n => new Promise(r => { const f = () => { if (n-- > 0) requestAnimationFrame(f); else r(); }; f(); });
  if (wall._shown) {
    clearTimeout(wall._late); busy = true;
    arrive = () => wall._shown; arrived = () => frames(2).then(clear);
  }
  document.addEventListener('click', async e => {
    const a = e.target.closest && e.target.closest('a[href^="#"]:not(.skip),a[href="/liquid-noir/"],a[href="/account/"]');
    if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const to = a.hash && $(a.hash);
    if (a.hash && !to) return;
    e.preventDefault();
    if (busy) return;
    busy = true; wall.style.pointerEvents = 'auto';
    const n = cols();
    if (!to) return glassTrip.leave(a.href, { cols: n, lite, pics: a.pathname === '/account/' ? [] : ['assets/images/pad-top.jpg', 'assets/images/top.jpg'], cover: () => cover(wall, n, true), back: () => frames(2).then(clear) });
    to.querySelectorAll('img[loading=lazy]').forEach(i => { i.loading = 'eager'; });   // on their way before the tiles are off them
    await cover(wall, n, true);
    // As following the link does (address, keyboard focus), but at once. The top needs no name in the address.
    html.style.scrollBehavior = 'auto';
    if (to !== top || location.hash) { if (location.hash !== a.hash) location.hash = a.hash; }
    else { to.tabIndex = -1; to.style.outline = 'none'; to.focus({ preventScroll: true }); to.addEventListener('blur', () => to.removeAttribute('tabindex'), { once: true }); }
    to.scrollIntoView(); settle();
    html.style.scrollBehavior = '';
    frames(4).then(clear);             // once what is under them has been drawn, and a picture there has put its own tiles up
  });
}

// ---------- Why glass: a cloth pad and a glass one, five hundred days each ----------
// The section stays on screen while its track scrolls by. The days count up and the cloth pad wears where the mouse goes, it turns
// to glass tile by tile, and the days count up again. One solid canvas shows it all: two or three pictures and a mouse, painted only
// while the page is moving through the section.
const tale = $('.tale'), tv = tale && tale.querySelector('canvas'), tg = tv && tv.getContext && tv.getContext('2d', { alpha: false });
if (tg && !still) {
  const beats = [...tale.querySelectorAll('.beats li')], kind = tale.querySelector('.tkind'), day = tale.querySelector('.tday');
  // The canvas in millimetres: the pad is 450 by 400, with 40 around it for the fringe
  const MW = 530, MH = 480, M = 40, PW = 450, PH = 400, TAU = Math.PI * 2;
  const seg = (p, a, b) => clamp((p - a) / (b - a)), soft = t => t * t * (3 - 2 * t);
  const box = (x, l, t, w, h, r) => { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); };

  // The pads are pictures: the cloth one new and worn out, each filling the canvas, and the glass one from the product's card further
  // down, which shows the pad 310 of its 422 units across. (Drawing the cloth here, with its weave, stains and fringe, held the page up
  // for up to half a second the first time, just as the landing scrolled away.) at: the part of the picture the canvas shows.
  const pads = ['cloth.jpg', 'cloth-worn.jpg', 'edge-2-pad.webp'].map(file => ({ file, img: null, at: [0, 0, 1, 1] }));
  const [fresh, worn, glass] = pads;
  // Until a picture is here, or if it never comes, a plain dark pad stands in: with the print, if it is to be the glass one
  const standIn = n => {
    tg.save(); tg.setTransform(tv.width / MW, 0, 0, tv.width / MW, 0, 0); box(tg, M, M, PW, PH, 12); tg.clip(); tg.fillStyle = n === glass ? '#0a0a0a' : '#1f1f20'; tg.fillRect(M, M, PW, PH);
    if (n === glass && print.complete && print.naturalWidth) tg.drawImage(print, M, M, PW, PH);
    tg.restore();
  };
  // A pad, or just the part of it in x0, y0 to x1, y1, in canvas pixels
  const lay = (n, x0 = 0, y0 = 0, x1 = tv.width, y1 = tv.height) => {
    if (!n.img) { tg.save(); tg.beginPath(); tg.rect(x0, y0, x1 - x0, y1 - y0); tg.clip(); standIn(n); tg.restore(); return; }
    const [l, t, w, h] = n.at, iw = n.img.width, ih = n.img.height, sx = w * iw / tv.width, sy = h * ih / tv.height;
    tg.drawImage(n.img, l * iw + x0 * sx, t * ih + y0 * sy, (x1 - x0) * sx, (y1 - y0) * sy, x0, y0, x1 - x0, y1 - y0);
  };

  // Where the mouse is after a share a of the days: loops round the middle, as in play
  const spot = a => [M + PW / 2 + 118 * Math.sin(a * TAU * 1.5 + .5), M + PH / 2 - 4 + 74 * Math.sin(a * TAU * 2.5 + 1.1)];
  const mouse = (a, light) => {
    // Its trail, from oldest to newest; on the print it lies in a dark groove, or it would be lost among the lines
    const trail = (colour, width, strong) => {
      tg.strokeStyle = colour; tg.lineWidth = width;
      for (let i = 26; i > 0; i--) {
        const b = a - i * .009, c = b + .009; if (c <= 0) continue;
        const [x0, y0] = spot(Math.max(0, b)), [x1, y1] = spot(c);
        tg.globalAlpha = (1 - i / 27) * strong; tg.beginPath(); tg.moveTo(x0, y0); tg.lineTo(x1, y1); tg.stroke();
      }
    };
    tg.lineCap = 'butt'; if (light) trail('#000', 13, .95); trail('#fff', light ? 3 : 1.8, light ? 1 : .5);
    tg.globalAlpha = 1;
    const [x, y] = spot(a), hair = 1.4 * MW / (tv.clientWidth || MW);
    tg.save(); tg.translate(x, y); tg.rotate(-.12);
    tg.beginPath(); tg.moveTo(0, -56); tg.bezierCurveTo(24, -56, 31, -40, 30, -14); tg.bezierCurveTo(29, 4, 34, 18, 32, 34); tg.bezierCurveTo(30, 52, 16, 60, 0, 60);
    tg.bezierCurveTo(-16, 60, -30, 52, -32, 34); tg.bezierCurveTo(-34, 18, -29, 4, -30, -14); tg.bezierCurveTo(-31, -40, -24, -56, 0, -56); tg.closePath();
    tg.fillStyle = '#050505'; tg.fill(); tg.lineWidth = hair; tg.strokeStyle = '#f4f4f2'; tg.stroke();
    tg.beginPath(); tg.moveTo(0, -56); tg.lineTo(0, -44); tg.moveTo(0, -24); tg.lineTo(0, -8); tg.moveTo(-30, -8); tg.quadraticCurveTo(0, 0, 30, -8); tg.strokeStyle = 'rgba(244,244,242,.5)'; tg.stroke();
    box(tg, -3.6, -44, 7.2, 20, 3.6); tg.strokeStyle = '#f4f4f2'; tg.stroke();
    tg.restore();
  };

  // The tiles the glass comes in with, from the lower left to the upper right, each a little early or late, the same way every time
  const NX = 10, NY = 9, tiles = [], FLIP = [.45, .63];
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) tiles.push([i, j, (i + NY - 1 - j) / (NX + NY - 2) * .55 + (i * 37 + j * 71 + i * j * 13) % 17 / 100]);
  const paint = p => {
    const w = tv.width, h = tv.height, first = soft(seg(p, .06, .42)), flip = seg(p, ...FLIP), second = soft(seg(p, .67, .95)), light = flip >= 1;
    tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalAlpha = 1; tg.fillStyle = '#000'; tg.fillRect(0, 0, w, h);
    if (light) lay(glass);
    else {
      if (first < 1) lay(fresh);
      if (first > 0) { tg.globalAlpha = first; lay(worn); tg.globalAlpha = 1; }
      if (flip > 0) tiles.forEach(([i, j, late]) => {
        const t = clamp((flip - late) / .28); if (!t) return;
        const e = 1 - Math.pow(1 - t, 3), l = i * w / NX, u = j * h / NY, a = w / NX * e / 2, b = h / NY * e / 2, x = l + w / NX / 2, y = u + h / NY / 2;
        const x0 = Math.round(x - a), y0 = Math.round(y - b), x1 = Math.round(x + a), y1 = Math.round(y + b);
        if (x1 <= x0 || y1 <= y0) return;
        tg.fillStyle = '#000'; tg.fillRect(x0, y0, x1 - x0, y1 - y0); lay(glass, x0, y0, x1, y1);
      });
    }
    tg.setTransform(w / MW, 0, 0, w / MW, 0, 0); mouse(flip < .5 ? first : second, light);
    const n = String(1 + Math.round(499 * (flip < .5 ? first : second))).padStart(3, '0'), what = flip < .5 ? 'Cloth' : 'Glass';
    if (day.textContent !== n) day.textContent = n;
    if (kind.textContent !== what) kind.textContent = what;
  };

  let near = false, cur = null, target = 0, raf = 0, last = 0, on = -1;
  const say = (p, seen) => {
    const n = !seen ? -1 : p < .2 ? 0 : p < .5 ? 1 : p < .73 ? 2 : 3; if (n === on) return; on = n;
    beats.forEach((el, i) => { el.classList.toggle('on', i === n); el.classList.toggle('gone', i < n); });
  };
  const tick = now => {
    raf = 0; if (!near) { last = 0; return; }
    const dt = last ? Math.min(64, now - last) : 16.7; last = now;
    cur = cur === null ? target : cur + (target - cur) * (1 - Math.pow(1 - (SMOOTH ? .2 : .12), dt / 16.7));
    if (Math.abs(target - cur) < .0004) cur = target;
    paint(cur); if (cur !== target) soon(); else last = 0;
  };
  function soon() { if (!raf && near) raf = requestAnimationFrame(tick); }
  const look = () => {
    if (!near) return;
    const r = tale.getBoundingClientRect(), len = r.height - innerHeight, p = len > 0 ? clamp(-r.top / len) : 0;
    say(p, r.top < innerHeight * .55); if (p !== target || cur === null) { target = p; soon(); }
  };
  // As sharp as the screen, and painted again at once, before the page is next drawn: a new size empties the canvas
  const size = () => {
    const w = Math.round(tv.clientWidth * Math.min(lite ? 1.5 : 2, devicePixelRatio || 1)); if (!w || w === tv.width) return;
    tv.width = w; tv.height = Math.round(w * MH / MW); look(); cur = target; if (near) paint(cur);
  };
  // The pictures are fetched and unpacked at the first scroll, or once the page has been open for a while, and never later than when the
  // section is a screen away
  let asked = false;
  const unpack = async src => {
    // As a bitmap it is unpacked away from the page, once; an image could be unpacked again as it is painted, with the page waiting
    if (window.createImageBitmap && window.fetch) try { const res = await fetch(src); if (res.ok) return await createImageBitmap(await res.blob()); } catch (e) { /* an older browser: as an image, then */ }
    const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = src; }); return img;
  };
  const ahead = () => {
    if (asked) return; asked = true;
    pads.forEach(async n => {
      let img; try { img = await unpack('assets/images/' + n.file); } catch (e) { return; }   // the stand-in stays
      if (n === glass) { const u = 310 / PW, h = 422 * img.height / img.width; n.at = [(56.4 - M * u) / 422, (80.9 - M * u) / h, MW * u / 422, MH * u / h]; }
      n.img = img; soon();
    });
  };
  if (!(navigator.connection || {}).saveData) { addEventListener('scroll', ahead, { passive: true, once: true }); setTimeout(ahead, 6000); }
  addEventListener('scroll', look, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(size).observe(tv); else { size(); addEventListener('resize', size); }
  // A link here lands on the right picture at once, instead of easing to it
  const before = settle; settle = () => { before(); near = true; cur = null; ahead(); look(); };
  const come = () => { ahead(); size(); cur = null; look(); };
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) come(); }, { rootMargin: '100% 0px' }).observe(tale);
  else { near = true; come(); }
  tv.addEventListener('contextrestored', soon);
}

// The team photo comes in through the tiles: they fill its place as it arrives, wait until it is well in view (or a moment has
// passed) and its picture has loaded, and clear off it. Called by the reveals below.
const picture = (box, img) => {
  const host = document.createElement('div'); host.className = 'px'; host.setAttribute('aria-hidden', 'true');
  img.after(host); box.classList.add('tiled');
  return async () => {
    img.loading = 'eager';             // now, even if the page is scrolled past it at once
    if (box.getBoundingClientRect().bottom > 0) {
      await cover(host, lite ? 8 : 12);
      await Promise.all([new Promise(go => {
        const io = new IntersectionObserver(es => { if (es.some(e => e.intersectionRatio >= .4)) go(); }, { threshold: [.4, .5] });
        io.observe(box); setTimeout(() => { io.disconnect(); go(); }, 900);
      }), (async () => {
        // The last tiles have grown to full size by then. What is under them is drawn now, so it is ready when they leave.
        await pause(80);
        try { await img.decode(); } catch (e) { /* no picture, or an old browser: carry on */ }
        box.classList.add('under');
      })()]);
    }
    box.classList.remove('tiled', 'under');
    await glassTiles.clear(host); host.remove();
  };
};

// ---------- Team: where the three cards don't fit side by side, only the highlighted person's shows ----------
// Point at someone in the photo, tap them, or reach them with Tab. They stay highlighted until someone else is picked.
const crew = $('.crew');
if (crew) {
  const people = [...crew.querySelectorAll('.who i')], cards = [...crew.querySelectorAll('.member')], narrow = matchMedia('(max-width:680px)');
  const pick = n => {
    if (+crew.dataset.on === n) return;
    if (crew.dataset.on) crew.classList.add('swap');
    crew.dataset.on = n;
    people.forEach((el, i) => { if (el.hasAttribute('role')) el.setAttribute('aria-pressed', i + 1 === n); });
  };
  people.forEach((el, i) => {
    // A finger that lands on the photo to scroll the page isn't picking anyone; a tap is
    el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') pick(i + 1); });
    el.addEventListener('click', () => pick(i + 1)); el.addEventListener('focus', () => pick(i + 1));
  });
  cards.forEach((el, i) => el.addEventListener('focusin', () => pick(i + 1)));
  // Buttons only where they do something
  const fit = () => people.forEach((el, i) => {
    if (!narrow.matches) return ['role', 'tabindex', 'aria-label', 'aria-pressed'].forEach(k => el.removeAttribute(k));
    el.setAttribute('role', 'button'); el.tabIndex = 0;
    el.setAttribute('aria-label', [...cards[i].querySelector('.name').childNodes].map(n => n.textContent.trim()).filter(Boolean).join(' ')); el.setAttribute('aria-pressed', +crew.dataset.on === i + 1);
  });
  pick(3);                           // the founder, to start with
  // The rings round the others' dots only pulse while they can be seen
  if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => crew.classList.toggle('away', !en.isIntersecting)).observe($('.shot'));
  fit(); if (narrow.addEventListener) narrow.addEventListener('change', fit); else narrow.addListener(fit);
}

// ---------- Section reveals: the same system and timings as on the product sites ----------
// Headings rise out of a mask, with the lines around them; cards, columns and footer columns that arrive together come in
// one after another, a step apart; anything else fades up on its own.
const rvs = [...document.querySelectorAll('.rv')];
if (still || !('IntersectionObserver' in window)) rvs.forEach(el => el.classList.add('in'));
else {
  const D = (i, step) => (i * step / 1000).toFixed(3) + 's';
  const shot = $('.shot'), unveil = shot && picture(shot, shot.querySelector('img'));
  const left = new Set(), show = es => {
    const n = new Map();
    es.forEach(e => {
      if (!e.isIntersecting) return;
      const t = e.target, r = e.boundingClientRect;
      // Items of one group that arrive together come in one after another; one arriving alone, or one already passed
      // above the screen, comes in at once
      if (t._grp) { const on = r.bottom > 0 && r.top < innerHeight, i = n.get(t._grp) || 0; t.style.setProperty('--d', on ? D(i, t._step) : '0s'); if (on) n.set(t._grp, i + 1); }
      t._rv.forEach(el => { el.classList.add('in'); if (unveil && el === shot) unveil(); }); io.unobserve(t); left.delete(t);
    });
  };
  // Everything above the screen counts as seen, so jumping past a section (a link, a reload mid-page) still reveals it;
  // the bottom margin waits until an item is a little way onto the screen
  const io = new IntersectionObserver(show, { rootMargin: '100000px 0px -12% 0px' });
  // On a tall screen the page ends before the last items get that far up, so they come in once the end of the page is reached
  const foot = $('footer'), end = new IntersectionObserver(es => {
    if (!es.some(e => e.isIntersecting && e.intersectionRatio > .99)) return;
    end.disconnect(); show([...left].map(t => ({ target: t, isIntersecting: true, boundingClientRect: t.getBoundingClientRect() })));
  }, { rootMargin: '100000px 0px 8px 0px', threshold: [.99, 1] });
  if (foot) end.observe(foot);
  const watch = (box, els) => { box._rv = els; els.forEach(el => { el._seen = true; }); left.add(box); io.observe(box); };

  // Headings, with the eyebrow above them and the line that follows
  document.querySelectorAll('h1.rv,h2.rv').forEach(h => {
    h.classList.replace('rv', 'rv-h');
    h.innerHTML = '<span class="rv-hi">' + h.innerHTML + '</span>';
    const block = h.closest('.head,.wrap') || h.parentElement;
    const els = [h, ...[...block.querySelectorAll('.rv')].filter(el => !el._seen && !el.closest('.grid,.cols,.team,.foot'))];
    els.forEach(el => { if (el !== h && h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) el.style.setProperty('--d', '.12s'); });
    watch(h, els);
  });
  // [container, stagger in ms]
  [['.grid', 60], ['.team', 60], ['.cols', 55], ['.foot .wrap', 70]].forEach(([box, step]) => document.querySelectorAll(box).forEach(b => {
    [...b.children].filter(el => el.classList.contains('rv')).forEach(el => { el._grp = b; el._step = step; watch(el, [el]); });
  }));
  // The line at the foot of the page sits too low to ever pass the bottom margin, so it follows the footer's columns
  const legal = $('.legal.rv'), fc = $('.foot .wrap>.rv');
  if (legal && fc && fc._rv) { legal._seen = true; legal.style.setProperty('--d', '.28s'); fc._rv.push(legal); }
  rvs.filter(el => !el._seen).forEach(el => watch(el, [el]));
}

// Get the graphics card ready for what is further down (glass.js): all at once and before the landing fades in, as each new effect
// would otherwise stop the film for a moment, or the sections as they arrive. It takes a few frames, or about a second on a first
// visit, while the film is still downloading. If the visitor is already scrolling or clicking by then, the landing doesn't wait, and
// the effects are prepared one at a time once the film is out of sight. So is Liquid Noir's opening, which the tiles uncover.
// Liquid Noir gets the rest ready itself.
if (window.glassReady && !still) {
  const resting = () => busy || taping || !landed() || filming();
  let whole = false, on = false;
  const release = () => { if (!on) { on = true; arrived(); } };   // the tiles the page was opened under, whatever happens
  arrive().then(() => {
    const home = glassReady(['home'], { print: $('.art img') || print, wait: 4, busy: resting, now: quiet => { whole = quiet && dark; if (!whole) { dark = false; release(); } return whole; } })
      .catch(() => {}).then(() => { prepared = true; dark = false; release(); });
    // The picture may be slow to come: the tiles don't wait for it
    pause(1500).then(() => { if (!whole) release(); });
    return home;
  }).then(() => glassReady(['reveal'], { print, busy: resting })).catch(() => {});
}
setTimeout(() => {
  overdue = true;
  // By now the film is here, and the product's picture can follow, so that it is there however quickly the visitor gets to it
  const pad = $('.prod img'); if (pad && !(navigator.connection || {}).saveData) pad.loading = 'eager';
}, 6000);
});
