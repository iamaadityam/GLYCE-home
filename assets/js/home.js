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
// The word is cut out of a black sheet, drawn on a canvas each frame (by the processor on computers; see mode below). It is sized to the screen, and as the track scrolls
// it scales about the thickest point inside the Y, so the cut-out grows past the edges of the screen and the print fills
// it. (The sheet used to be an SVG mask, but browsers redraw a mask at that scale unreliably: parts of the sheet went
// missing or the letters stopped cutting through. A canvas is drawn whole, in one step, every frame.)
const intro = $('.intro'), stage = $('.stage');
let sheet = $('.cut');
if (intro && sheet && sheet.getContext) {
  const art = $('.art'), shade = $('.shade'), reveal = $('.reveal');
  // How the sheet is drawn: by the graphics card (gpu), by the processor (cpu), or not at all (none). Letters this big
  // are hard on graphics cards: in Brave on a Windows computer the card drew their outline but never cut them out, with
  // flickering, and the screen stayed black. So the card's work is checked once on a spare canvas (cuts() below; reading
  // back the sheet itself would make the browser move it off the card for good), and the processor takes over if the
  // check fails or the card drops the canvas. Brave on computers starts on the processor, as that is where it failed.
  // The processor draws at one canvas pixel per screen point, which keeps it at full frame rate.
  // ?cut=gpu, ?cut=cpu or ?cut=none in the address forces one, for testing.
  let g = null, mode = 'gpu', drawMs = 0, checked = false;
  const toCpu = () => {
    if (g) { const c = document.createElement('canvas'); c.className = 'cut'; c.setAttribute('aria-hidden', 'true'); sheet.replaceWith(c); sheet = c; }
    g = sheet.getContext('2d', { willReadFrequently: true }); mode = 'cpu'; checked = false;
  };
  const FORCE = (location.search.match(/[?&]cut=(gpu|cpu|none)\b/) || [])[1];
  if (FORCE === 'cpu' || (!FORCE && navigator.brave && matchMedia('(pointer:fine)').matches)) toCpu();
  else {
    g = sheet.getContext('2d'); if (FORCE === 'none') mode = 'none';
    sheet.addEventListener('contextlost', () => { if (mode === 'gpu') { toCpu(); if (ready) { layout(); onScroll(); } } });
  }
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
  // Add ?debug to the address for a readout of what the landing measured and is drawing
  let dbg = null, dbgInfo = '';
  if (/[?&]debug\b/.test(location.search)) {
    dbg = document.createElement('pre');
    dbg.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;margin:0;padding:8px 10px;background:rgba(0,0,0,.85);color:#fff;font:11px/1.6 ui-monospace,Consolas,monospace;border:1px solid rgba(255,255,255,.3);pointer-events:none;white-space:pre';
    document.body.appendChild(dbg);
  }

  // Canvas reads (getImageData) are how the landing finds the middle of the Y and paces the zoom. Browsers with
  // fingerprinting protection scramble them, and then the zoom aimed at a random spot: often the black between the letters,
  // so the screen went black. So the reads are tested first, and if they come back scrambled the landing uses the same
  // values measured in advance for Oxanium: the Y's middle (in ems of the font size) and the pacing for a range of
  // screen shapes (height / width), from wide monitors to tall phones.
  const HEART = { x: .3125, y: -.3125, r: .11964 };
  const PACE = [   // [height / width, reveal share at zoom shares 1/16 ... 15/16]
    [0.3, [.0727,.1606,.2523,.344,.4293,.5052,.5742,.631,.6781,.7239,.7698,.8156,.8615,.9082,.9542]],
    [0.4, [.0855,.1765,.268,.3593,.4412,.5126,.5753,.6286,.6754,.7212,.7669,.8126,.8603,.9086,.9543]],
    [0.5, [.0781,.1616,.2487,.3388,.4265,.5032,.5677,.6239,.6729,.7185,.7642,.8106,.8601,.9087,.9543]],
    [0.6, [.0738,.1529,.2354,.3208,.4063,.4885,.5584,.6173,.6682,.7142,.7604,.8091,.8597,.9082,.9541]],
    [0.7, [.0706,.1466,.2252,.3058,.3877,.4699,.5447,.6074,.6597,.7078,.7568,.8082,.8598,.9081,.9541]],
    [0.8, [.0681,.1412,.2177,.2956,.3743,.4545,.5305,.5978,.6527,.7032,.7548,.8078,.8601,.9082,.9541]],
    [0.9, [.0656,.1358,.21,.2861,.3625,.4395,.5151,.5863,.6453,.6988,.7525,.8069,.8599,.9084,.9542]],
    [1, [.0636,.1317,.2033,.277,.3512,.4262,.5006,.5743,.6381,.695,.7501,.8056,.8596,.9085,.9542]],
    [1.1, [.0644,.1316,.2014,.2724,.3447,.417,.4897,.5642,.6324,.6923,.7485,.8048,.8596,.9087,.9543]],
    [1.2, [.0619,.1279,.1962,.2657,.3366,.4079,.4792,.5535,.6257,.6885,.7459,.8034,.8593,.9089,.9544]],
    [1.21, [.0623,.1315,.2056,.2829,.3614,.4409,.5186,.5897,.6487,.7007,.753,.8064,.8592,.9082,.9541]],
    [1.4, [.0648,.137,.2143,.295,.3766,.4586,.537,.6036,.6586,.7072,.7563,.8076,.8594,.9081,.954]],
    [1.6, [.0667,.1419,.222,.305,.3898,.4738,.5497,.6119,.6655,.7124,.759,.8081,.8591,.908,.954]],
    [1.8, [.0698,.148,.2311,.3171,.4043,.4879,.5594,.6188,.6708,.7168,.7627,.8096,.8594,.9083,.9541]],
    [2, [.0712,.1514,.2367,.3261,.4156,.4968,.5649,.6227,.6734,.7191,.7648,.8109,.8598,.9086,.9543]],
    [2.2, [.0741,.1571,.2456,.3368,.4252,.5026,.569,.6254,.6752,.7208,.7664,.8121,.8601,.9088,.9544]],
    [2.5, [.0773,.1654,.2567,.348,.4344,.5079,.5733,.6288,.6767,.7224,.768,.8137,.8606,.9087,.9544]]
  ];
  // Oxanium 800's own measurements, in ems of the font size: the word's width, its cap height (as the browser rounds it
  // at 100 px, and exactly), and where the Y starts, from the word's centre. Text measurements can be altered by the same
  // protection, so while Oxanium is loaded the layout uses these and asks the browser nothing.
  const OX = { w: 3.023, cap100: .69, cap: .703125, y0: -.3645 };
  const hasOx = () => { try { for (const f of document.fonts) if (/oxanium/i.test(f.family) && f.status === 'loaded') return true; } catch (e) {} return false; };
  let ox = false, unsure = false;
  const ok = v => typeof v === 'number' && isFinite(v);

  let readable = null;
  const canRead = () => {
    if (readable !== null) return readable;
    try {
      // Left half black, right half clear: an honest read gives back exactly that
      const c = ctx.canvas; c.width = 16; c.height = 8;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, 16, 8); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 8, 8);
      const d = ctx.getImageData(0, 0, 16, 8).data;
      readable = true;
      for (let i = 0; i < 128; i++) if ((i % 16 < 8) !== (d[i * 4 + 3] > 127)) { readable = false; break; }
    } catch (e) { readable = false; }
    return readable;
  };

  // Thickest point of the Y (centre of the largest circle that fits inside it), from a distance transform of the
  // glyph drawn on a canvas. Returned relative to the glyph's origin, scaled to font size fs.
  const heart = fs => {
    const known = { x: HEART.x * fs, y: HEART.y * fs, r: HEART.r * fs };
    if (!canRead()) return known;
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
    // A fallback font can leave a thin Y; never aim at anything narrower than a fifth of the known one
    return best * k > known.r * .2 ? { x: (bi % w - pad) * k, y: (Math.floor(bi / w) - base) * k, r: best * k } : known;
  };

  const layout = () => {
    W = stage.clientWidth; H = stage.clientHeight;
    if (!W || !H) return;
    // Sharp on high-density screens, but no more than twice the pixels, to stay quick on phones
    dpr = mode === 'cpu' ? 1 : Math.min(2, devicePixelRatio || 1);
    sheet.width = Math.round(W * dpr); sheet.height = Math.round(H * dpr);
    // On tall portrait screens the word runs up the screen, so it can be as big as on a desktop
    cx = W / 2; cy = H / 2; up = H > W * 1.2;
    const along = up ? H : W, across = up ? W : H;
    // Fit the word along the screen (leaving room for the header and the scroll cue when upright), never more than half as thick
    ox = hasOx();
    let len = OX.w * 100, capH = OX.cap100;
    if (!ox) { ctx.font = FONT(100); const m = ctx.measureText('GLYCE'); if (ok(m.width) && m.width > 0) len = m.width; if (ok(m.actualBoundingBoxAscent) && m.actualBoundingBoxAscent > 0) capH = m.actualBoundingBoxAscent / 100; }
    fs = Math.min(100 * along * (up ? .76 : W < 700 ? .9 : .84) / len, across * .5 / capH);
    if (!ok(fs) || fs <= 0) fs = Math.min(along / 4, across / 2);
    // The ink is centred, and the Y starts where it follows "GL" (with any kerning between L and Y) in the centred word
    let A = OX.cap * fs, Dd = 0, y0 = cx + OX.y0 * fs;
    if (!ox) {
      ctx.font = FONT(fs);
      const mm = ctx.measureText('GLYCE'), a = mm.actualBoundingBoxAscent, d = mm.actualBoundingBoxDescent;
      const y = cx - mm.width / 2 + ctx.measureText('GLY').width - ctx.measureText('Y').width;
      if (ok(a) && a > 0) { A = a; Dd = ok(d) ? d : 0; }
      if (ok(y)) y0 = y;
    }
    by = cy + (A - Dd) / 2;
    g.font = FONT(fs); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'miter';
    // With Oxanium the Y's heart is known; with a fallback font it is measured, if the canvas can be read honestly. If it
    // can't, nothing says where the heart is, so the sheet fades out over the zoom instead of at its end (see render)
    unsure = !ox && !canRead();
    const k = ox ? { x: HEART.x * fs, y: HEART.y * fs, r: HEART.r * fs } : heart(fs), px = y0 + k.x - cx, py = by + k.y - cy;
    // The Y's heart in screen space (turned a quarter anticlockwise with the word when it runs upright)
    O = up ? [cx + py, cy - px] : [cx + px, cy + py];
    // Scale at which that circle covers the farthest corner of the screen, with a margin
    const far = Math.max(Math.hypot(O[0], O[1]), Math.hypot(W - O[0], O[1]), Math.hypot(O[0], H - O[1]), Math.hypot(W - O[0], H - O[1]));
    S = far / Math.max(2, k.r) * 1.1;
    if (!ok(S) || S < 1.5) S = 40;
    pace(fs, by, cx, cy, up);
    // Check that the letters really cut through (see the top). If they don't, the processor draws the sheet instead; if
    // even that fails, the sheet is left out and the print shows plainly. (Only where the canvas can be read honestly.)
    if (mode !== 'none' && !FORCE && !checked && canRead()) {
      let good = true;
      try { good = cuts(); } catch (e) {}
      checked = true;
      if (!good) { if (mode === 'gpu') { toCpu(); layout(); return; } mode = 'none'; }
    }
    if (dbg) dbgInfo = `${navigator.brave ? 'Brave' : 'browser'} \u00b7 canvas reads ${canRead() ? 'ok' : 'scrambled'} \u00b7 font ${ox ? 'Oxanium' : 'fallback'} \u00b7 cut ${mode}\n` +
      `screen ${W}\u00d7${H} @${dpr} \u00b7 size ${fs.toFixed(1)} \u00b7 heart ${O.map(v => v.toFixed(0))} \u00b7 zoom ${S.toFixed(1)}`;
    lastZ = -1; render();
  };

  // How much the picture changes at each step of the zoom, measured on a small canvas: the share of the screen that turns
  // from black to print or back. A zoom that is even in log terms keeps the letters moving at a steady speed, but nearly
  // all the change comes in a burst, when the letters grow past the edges of the screen, and then little happens while the
  // zoom finishes. So the zoom is paced by a mix of the two, smoothed and kept within a band: the burst is spread out, the
  // quiet end is cut short, and the zoom never stops or lurches.
  const MIX = .6;                     // weight of the picture's change; the rest is the zoom itself
  const pace = (fs, by, cx, cy, up) => {
    if (!canRead()) {
      // The pacing measured in advance for the nearest screen shapes, on the same side of the upright switch
      const a = H / W, rows = PACE.filter(r => (r[0] > 1.2) === up);
      let i = 0; while (i < rows.length - 2 && rows[i + 1][0] < a) i++;
      const [a0, v0] = rows[i], [a1, v1] = rows[Math.min(i + 1, rows.length - 1)], t = a1 > a0 ? clamp((a - a0) / (a1 - a0)) : 0;
      U = [0]; V = [0];
      v0.forEach((v, j) => { U.push((j + 1) / 16); V.push(v + (v1[j] - v) * t); });
      U.push(1); V.push(1);
      return;
    }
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
  const draw = (s, eo, c = g) => {
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    c.translate(O[0], O[1]); c.scale(s, s); c.translate(-O[0], -O[1]);
    if (up) { c.translate(cx, cy); c.rotate(-Math.PI / 2); c.translate(-cx, -cy); }
    c.globalCompositeOperation = 'destination-out';
    c.fillText('GLYCE', cx, by);
    if (eo > 0) {
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = `rgba(255,255,255,${(.34 * eo).toFixed(3)})`; c.lineWidth = 1 / s;   // one pixel wide at any zoom
      c.strokeText('GLYCE', cx, by);
    }
  };

  // The sheet drawn at three zooms must be clear in the middle of the Y, and at its plain size black in a corner. On the
  // card it is drawn on a spare canvas of the same size, set up like the sheet's
  const cuts = () => {
    let c = g, spare = null;
    if (mode === 'gpu') {
      spare = document.createElement('canvas'); spare.width = sheet.width; spare.height = sheet.height;
      c = spare.getContext('2d'); c.font = g.font; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'miter';
    }
    const at = (x, y) => { const d = c.getImageData(Math.round(x * dpr) - 1, Math.round(y * dpr) - 1, 3, 3).data; let a = 0; for (let i = 3; i < 36; i += 4) a += d[i]; return a / 9; };
    let good = true;
    for (const s of [1, Math.sqrt(S), S]) { draw(s, 0, c); if (at(O[0], O[1]) > 128) { good = false; break; } }
    if (good) { draw(1, 0, c); good = at(3, 3) > 128; }
    if (spare) spare.width = spare.height = 0;
    return good;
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
      // Fade the sheet away at the very end, so nothing is left even if a fallback font changed the letter shapes (and
      // over most of the zoom when the Y's heart could not be found, so the screen can never go black)
      const so = mode === 'none' ? 0 : unsure ? 1 - clamp((z - .3) / .55) : 1 - clamp((z - .86) / .14);
      if (dbg) { const im = art.querySelector('img'); dbg.textContent = `${dbgInfo}\nscroll ${p.toFixed(3)} \u00b7 zoom ${s.toFixed(2)} \u00b7 sheet ${so.toFixed(2)} (${drawMs.toFixed(1)} ms) \u00b7 print ${im && im.naturalWidth ? im.naturalWidth + 'px' : 'not loaded'}, ${getComputedStyle(art).opacity}`; }
      if (so > 0) { const t0 = performance.now(); draw(s, 1 - clamp(z * 2.5)); drawMs = drawMs * .9 + (performance.now() - t0) * .1; }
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
