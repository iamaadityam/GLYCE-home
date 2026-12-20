// GLYCE homepage: smooth wheel scrolling, the GLYCE text-mask landing, and section reveals. No dependencies.
(() => {
'use strict';
const $ = s => document.querySelector(s);
const html = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// glyceperipherals.in used to serve the Liquid Noir site at its root, and returning visitors may still have its offline
// worker registered for the whole domain. That site now lives under /liquid-noir/ with its own worker, so retire the old one.
if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => {
  if (new URL(r.scope).pathname === '/') r.unregister();
})).catch(() => {});

// A refresh starts from the very top (the landing), not wherever the page was left, unless the address names a section
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
if (!location.hash) scrollTo(0, 0);

// Smooth scrolling for mouse wheels and trackpads, as on the product sites: each wheel step moves a target and the page
// eases toward it every frame. Touch keeps its native momentum; reduced motion keeps plain scrolling. Anything else that
// moves the page (scrollbar drag, keys, links) takes over at once.
const SMOOTH = !still && matchMedia('(pointer:fine)').matches;
if (SMOOTH) {
  let target = scrollY, cur = scrollY, raf = 0, last = 0;
  const max = () => html.scrollHeight - innerHeight;
  const jump = y => { html.style.scrollBehavior = 'auto'; scrollTo(0, y); html.style.scrollBehavior = ''; };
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

// ---------- Landing: GLYCE as a window onto the Liquid Noir print ----------
// The word is cut out of a black sheet, drawn on a canvas each frame. It is sized to the screen, and as the track scrolls
// it scales about the thickest point inside the Y, so the cut-out grows past the edges of the screen and the print fills
// it. (The sheet used to be an SVG mask, but browsers redraw a mask at that scale unreliably: parts of the sheet went
// missing or the letters stopped cutting through. A canvas is drawn whole, in one step, every frame.)
const intro = $('.intro'), stage = $('.stage'), sheet = $('.cut');
if (intro && sheet && sheet.getContext) {
  const art = $('.art'), shade = $('.shade'), reveal = $('.reveal');
  const g = sheet.getContext('2d');
  const fades = [...stage.querySelectorAll('.hud,.cue')];
  const ZOOM = .72;                   // share of the track spent zooming; the rest holds on the print with its line
  const RATE = SMOOTH ? .2 : .12;     // how fast the zoom catches up with the scroll (the page already glides on wheels)
  const FONT = s => `800 ${s}px Oxanium, Inter, sans-serif`;
  let W = 0, H = 0, O = [0, 0], S = 40, cur = null, target = 0, raf = 0, last = 0, ready = false;
  let fs = 100, by = 0, cx = 0, cy = 0, up = false, dpr = 1;   // the word's size and place, set in layout()
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  // Pacing table: how far the zoom has gone (U, a share of the way to S in log terms) against how far along the reveal
  // looks (V). Built in layout() for each screen, so equal scrolling brings an equal amount of change.
  let U = [0, 1], V = [0, 1];

  // Thickest point of the Y (centre of the largest circle that fits inside it), from a distance transform of the
  // glyph drawn on a canvas. Returned relative to the glyph's origin, scaled to font size fs.
  const heart = fs => {
    const R = 160, pad = 24, w = Math.ceil(R * 1.1) + pad * 2, h = Math.ceil(R * 1.3) + pad * 2, base = pad + Math.ceil(R * .95);
    const c = ctx.canvas; c.width = w; c.height = h;
    ctx.font = FONT(R); ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Y', pad, base);
    const px = ctx.getImageData(0, 0, w, h).data, D = new Float32Array(w * h), BIG = 1e6;
    for (let i = 0; i < w * h; i++) D[i] = px[i * 4 + 3] > 127 ? BIG : 0;
    const r2 = Math.SQRT2;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (D[i]) D[i] = Math.min(D[i], D[i - 1] + 1, D[i - w] + 1, D[i - w - 1] + r2, D[i - w + 1] + r2); }
    for (let y = h - 2; y > 0; y--) for (let x = w - 2; x > 0; x--) { const i = y * w + x; if (D[i]) D[i] = Math.min(D[i], D[i + 1] + 1, D[i + w] + 1, D[i + w + 1] + r2, D[i + w - 1] + r2); }
    let best = 0, bi = 0;
    for (let i = 0; i < w * h; i++) if (D[i] > best && D[i] < BIG) { best = D[i]; bi = i; }
    const k = fs / R;
    return { x: (bi % w - pad) * k, y: (Math.floor(bi / w) - base) * k, r: best * k };
  };

  const layout = () => {
    W = stage.clientWidth; H = stage.clientHeight;
    if (!W || !H) return;
    // Sharp on high-density screens, but no more than twice the pixels, to stay quick on phones
    dpr = Math.min(2, devicePixelRatio || 1);
    sheet.width = Math.round(W * dpr); sheet.height = Math.round(H * dpr);
    // On tall portrait screens the word runs up the screen, so it can be as big as on a desktop
    cx = W / 2; cy = H / 2; up = H > W * 1.2;
    const along = up ? H : W, across = up ? W : H;
    // Fit the word along the screen (leaving room for the header and the scroll cue when upright), never more than half as thick
    ctx.font = FONT(100);
    const m = ctx.measureText('GLYCE'), len = m.width || 360, capH = (m.actualBoundingBoxAscent || 70) / 100;
    fs = Math.min(100 * along * (up ? .76 : W < 700 ? .9 : .84) / len, across * .5 / capH);
    ctx.font = FONT(fs);
    const mm = ctx.measureText('GLYCE'), A = mm.actualBoundingBoxAscent || fs * .7, Dd = mm.actualBoundingBoxDescent || 0;
    by = cy + (A - Dd) / 2;   // ink centred
    // Where the Y starts: the word is centred on cx, and the Y follows "GL" (with any kerning between L and Y)
    const y0 = cx - mm.width / 2 + ctx.measureText('GLY').width - ctx.measureText('Y').width;
    g.font = FONT(fs); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'miter';
    const k = heart(fs), px = y0 + k.x - cx, py = by + k.y - cy;
    // The Y's heart in screen space (turned a quarter anticlockwise with the word when it runs upright)
    O = up ? [cx + py, cy - px] : [cx + px, cy + py];
    // Scale at which that circle covers the farthest corner of the screen, with a margin
    const far = Math.max(Math.hypot(O[0], O[1]), Math.hypot(W - O[0], O[1]), Math.hypot(O[0], H - O[1]), Math.hypot(W - O[0], H - O[1]));
    S = far / Math.max(2, k.r) * 1.1;
    pace(fs, by, cx, cy, up);
    lastZ = -1; render();
  };

  // How much the picture changes at each step of the zoom, measured on a small canvas: the share of the screen that turns
  // from black to print or back. A zoom that is even in log terms keeps the letters moving at a steady speed, but nearly
  // all the change comes in a burst, when the letters grow past the edges of the screen, and then little happens while the
  // zoom finishes. So the zoom is paced by a mix of the two, smoothed and kept within a band: the burst is spread out, the
  // quiet end is cut short, and the zoom never stops or lurches.
  const MIX = .6;                     // weight of the picture's change; the rest is the zoom itself
  const pace = (fs, by, cx, cy, up) => {
    const N = 64, k = Math.min(1, 160 / Math.max(W, H)), w = Math.max(8, Math.round(W * k)), h = Math.max(8, Math.round(H * k));
    const c = ctx.canvas; c.width = w; c.height = h;
    const lnS = Math.log(S), m = 1 / (N - 1), diff = [];
    let prev = null;
    for (let i = 0; i < N; i++) {
      const s = Math.exp(lnS * i * m);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'destination-out';
      // Same transform as the sheet: zoom about the Y's heart, and turned a quarter anticlockwise when the word runs upright
      ctx.setTransform(k * s, 0, 0, k * s, k * O[0] * (1 - s), k * O[1] * (1 - s));
      if (up) { ctx.translate(cx, cy); ctx.rotate(-Math.PI / 2); ctx.translate(-cx, -cy); }
      ctx.font = FONT(fs); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('GLYCE', cx, by);
      const a = ctx.getImageData(0, 0, w, h).data, open = new Uint8Array(w * h);
      for (let j = 0; j < w * h; j++) open[j] = a[j * 4 + 3] < 128;
      if (prev) { let n = 0; for (let j = 0; j < w * h; j++) n += open[j] !== prev[j]; diff.push(n); }
      prev = open;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.textAlign = 'start';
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
    let a = 0, b = V.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (V[m] <= v) a = m; else b = m; }
    return U[a] + (U[b] - U[a]) * (v - V[a]) / ((V[b] - V[a]) || 1);
  };

  const progress = () => { const r = intro.getBoundingClientRect(), span = r.height - innerHeight; return span > 0 ? clamp(-r.top / span) : 0; };

  // The sheet at zoom s: black, with the word cut through it and a white hairline (at opacity eo) tracing the letters, so
  // their shape reads where the print behind them is dark
  const draw = (s, eo) => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.translate(O[0], O[1]); g.scale(s, s); g.translate(-O[0], -O[1]);
    if (up) { g.translate(cx, cy); g.rotate(-Math.PI / 2); g.translate(-cx, -cy); }
    g.globalCompositeOperation = 'destination-out';
    g.fillText('GLYCE', cx, by);
    if (eo > 0) {
      g.globalCompositeOperation = 'source-over';
      g.strokeStyle = `rgba(255,255,255,${(.34 * eo).toFixed(3)})`; g.lineWidth = 1 / s;   // one pixel wide at any zoom
      g.strokeText('GLYCE', cx, by);
    }
  };

  let lastZ = -1;
  const render = () => {
    const p = cur || 0, z = clamp(p / ZOOM);
    // A gentle ease in and out: it eases off at both ends but never stops, so the first bit of scrolling already moves the word
    const e = z + (z * z * (3 - 2 * z) - z) * .5;
    if (z !== lastZ || !ready) {
      lastZ = z;
      // Exponential zoom, paced so the print appears at an even rate
      const s = Math.pow(S, zoomAt(e));
      // Fade the sheet away at the very end, so nothing is left even if a fallback font changed the letter shapes
      const so = 1 - clamp((z - .86) / .14);
      if (so > 0) draw(s, 1 - clamp(z * 2.5));
      sheet.style.opacity = so; sheet.style.visibility = so <= 0 ? 'hidden' : '';
      art.style.transform = `scale(${(1 + .1 * e).toFixed(4)})`;
      const f = 1 - clamp(z * 6);
      fades.forEach(el => { el.style.opacity = f; });
    }
    const rv = clamp((p - ZOOM - .03) / .14), re = 1 - Math.pow(1 - rv, 3);
    shade.style.opacity = (.45 * re).toFixed(3);
    reveal.style.opacity = re.toFixed(3);
    reveal.style.transform = `translate3d(0,${((1 - re) * 30).toFixed(1)}px,0)`;
  };

  const tick = now => {
    const dt = last ? Math.min(64, now - last) : 16.7; last = now;
    cur += (target - cur) * (1 - Math.pow(1 - RATE, dt / 16.7));
    if (Math.abs(target - cur) < .0003) cur = target;
    render();
    if (cur !== target) raf = requestAnimationFrame(tick); else { raf = 0; last = 0; }
  };
  const onScroll = () => {
    if (!ready) return;
    target = still ? 0 : progress();
    if (cur === null) { cur = target; render(); return; }
    if (!raf) raf = requestAnimationFrame(tick);
  };

  const start = () => {
    if (ready) return;
    layout(); ready = true; cur = null; onScroll();
    stage.classList.add('ready');
  };
  // Wait for the heavy Oxanium (it shapes the word), but never longer than 2.5 s
  const font = document.fonts && document.fonts.load ? document.fonts.load(FONT(100), 'GLYCE') : Promise.resolve();
  Promise.race([font, new Promise(r => setTimeout(r, 2500))]).then(start, start);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (ready) { layout(); onScroll(); } });

  addEventListener('scroll', onScroll, { passive: true });
  // Redraw for a new screen size straight away (before the next paint), so the sheet is never shown stretched or short
  let lw = 0, lh = 0;
  new ResizeObserver(() => {
    if (stage.clientWidth === lw && stage.clientHeight === lh) return;
    lw = stage.clientWidth; lh = stage.clientHeight;
    if (ready) { layout(); onScroll(); }
  }).observe(stage);
  // Pause the drifting print while the landing is off screen
  new IntersectionObserver(([en]) => stage.classList.toggle('off', !en.isIntersecting)).observe(intro);
}

// ---------- Header: solid once the landing has scrolled away ----------
const hdr = $('.hdr'), top = $('.intro');
if (hdr && top) {
  const solid = () => hdr.classList.toggle('solid', top.getBoundingClientRect().bottom < hdr.offsetHeight + 1);
  addEventListener('scroll', solid, { passive: true }); addEventListener('resize', solid); solid();
}

// ---------- Marquee: the same speed as the tickers on the product sites ----------
const run = $('.tape .run');
if (run && !still) {
  const PX = 58;                     // pixels a second, as the product sites' tickers move
  const speed = () => { const w = run.scrollWidth / 2; if (w) run.style.animationDuration = (w / PX).toFixed(1) + 's'; };
  speed();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(speed);
  let st = 0; addEventListener('resize', () => { clearTimeout(st); st = setTimeout(speed, 150); });
}

// ---------- Section reveals: the same system and timings as on the product sites ----------
// Headings rise out of a mask, with the lines around them; cards, columns and footer columns that arrive together come in
// one after another, a step apart; anything else fades up on its own.
const rvs = [...document.querySelectorAll('.rv')];
if (still || !('IntersectionObserver' in window)) rvs.forEach(el => el.classList.add('in'));
else {
  const D = (i, step) => (i * step / 1000).toFixed(3) + 's';
  const io = new IntersectionObserver(es => {
    const n = new Map();
    es.forEach(e => {
      if (!e.isIntersecting) return;
      const t = e.target, r = e.boundingClientRect;
      // Items of one group that arrive together come in one after another; one arriving alone, or one already passed
      // above the screen, comes in at once
      if (t._grp) { const on = r.bottom > 0 && r.top < innerHeight, i = n.get(t._grp) || 0; t.style.setProperty('--d', on ? D(i, t._step) : '0s'); if (on) n.set(t._grp, i + 1); }
      t._rv.forEach(el => el.classList.add('in')); io.unobserve(t);
    });
  // Everything above the screen counts as seen, so jumping past a section (a link, a reload mid-page) still reveals it;
  // the bottom margin waits until an item is a little way onto the screen
  }, { rootMargin: '100000px 0px -12% 0px' });
  const watch = (box, els) => { box._rv = els; els.forEach(el => { el._seen = true; }); io.observe(box); };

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
})();
