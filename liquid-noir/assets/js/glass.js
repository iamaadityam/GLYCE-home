// The glass the homepage and Liquid Noir share: the tile transition, and the scrollbar. Both pages load this one file,
// and both still work, without tiles, if it never arrives.

// ---------- Glass tiles ----------
// Panes of dark glass over the print fade in, each a moment after another, until they cover something, and later fade out.
// One canvas shows them. The covering is painted once, whole, on a sheet kept aside; from then on a tile is a square of that
// sheet stamped onto the canvas, and only the tiles that are moving are stamped again. (As page elements, each tile was a
// layer with its own slice of the print and its own sheens to build, and a wall of them stalled slower computers.)
//   await glassTiles.cover(box, {cols, print, lite, sync, still})   the tiles come in over the box
//   glassTiles.lay(box, {cols, print, lite})                        the same, but all there at once
//   await glassTiles.clear(box, {sync, still})                      they leave
// cols: tiles across. print: a loaded image of the print. sync: keep time with the menu's panes, for the whole screen;
// otherwise every column fills in random order. still: no movement. lite: leave out the faint glow inside each tile.
window.glassTiles = (() => {
  const FADE = 180, GROW = 260;             // how long one tile takes to fade, and to grow to its full size, in ms
  // CSS's cubic-bezier(ax, ay, bx, by)
  const bez = (ax, ay, bx, by) => {
    const at = (a, b, t) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
    return x => {
      if (x <= 0) return 0; if (x >= 1) return 1;
      let lo = 0, hi = 1;
      for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (at(ax, bx, m) < x) lo = m; else hi = m; }
      return at(ay, by, (lo + hi) / 2);
    };
  };
  const fade = bez(.25, .1, .25, 1), grow = bez(.22, 1, .36, 1);
  // The whole screen's tiles keep time with the menu's stairs (styles.css: five panes, 500 ms each on
  // cubic-bezier(.76,0,.24,1), 55 ms apart). Covering, columns fill from the right, top to bottom, like the stairs opening;
  // clearing, they leave from the left, top first, like the stairs closing. A little jitter keeps it reading as pixels.
  const stairAt = bez(0, .76, 1, .24);      // that curve with its axes swapped: the time at which a pane has come this far
  const stair = (x, y, cols, rows, on) => {
    const pane = Math.min(4, Math.floor(x * 5 / cols));
    // half a fade early, so each tile is fully in as the pane's edge would pass it
    return Math.max(0, (on ? 4 - pane : pane) * 55 + stairAt((y + .5) / rows) * 500 - FADE / 2 + (Math.random() - .5) * 40);
  };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  // Gradients are painted small, by the processor, and only ever stamped onto the rest as pictures: the first time a
  // graphics chip is asked for one, it stops for a fifth of a second to prepare
  const SOFT = { willReadFrequently: true };
  const wash = (g, x0, y0, x1, y1, stops, w, h) => { const l = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([p, a]) => l.addColorStop(p, `rgba(255,255,255,${a})`)); g.fillStyle = l; g.fillRect(0, 0, w, h); };

  // One tile's glass, the same for every tile, s across: a glossy top, light in its top left corner, and bevelled edges
  const pane = (s, k, lite) => {
    const n = Math.ceil((s + .5) * k), c = canvas(n, n), g = c.getContext('2d', SOFT), e = s + .5; g.scale(k, k);
    wash(g, 0, 0, 42.43, 42.43, [[0, .08], [1, 0]], e + 1, e + 1);
    wash(g, 0, 0, 0, e, [[0, .045], [.34, .012], [.48, 0]], e + 1, e + 1);
    if (!lite) {
      // a 22px glow just inside the edges, as four plain fades: a real blur costs far more, for the same two shades of grey
      const glow = [[0, .01], [.25, .0062], [.5, .0032], [1, 0]];
      [[0, 0, 0, 22], [0, e, 0, e - 22], [0, 0, 22, 0], [e, 0, e - 22, 0]].forEach(l => wash(g, ...l, glow, e + 1, e + 1));
      g.fillStyle = 'rgba(255,255,255,.03)'; g.fillRect(0, 0, e, 1); g.fillRect(0, e - 1, e, 1); g.fillRect(0, 1, 1, e - 2); g.fillRect(e - 1, 1, 1, e - 2);
    }
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, e - 1, e, 1); g.fillRect(e - 1, 0, 1, e - 1);
    g.fillStyle = 'rgba(255,255,255,.34)'; g.fillRect(0, 0, e, 1); g.fillRect(0, 1, 1, e - 1);
    return c;
  };

  // Paints the sheet for this box and works out where its tiles are
  const make = (box, { cols, print, lite }) => {
    const w = box.clientWidth, h = box.clientHeight, view = canvas(1, 1), g = view.getContext && view.getContext('2d');
    if (box._glass) drop(box);
    if (!w || !h || !g) return null;
    const k = Math.min(window.devicePixelRatio || 1, 2), s = w / cols, rows = Math.ceil(h / s), S = Math.max(w, h);
    const W = view.width = Math.round(w * k), H = view.height = Math.round(h * k), sheet = canvas(W, H), p = sheet.getContext('2d', { alpha: false });
    const tiles = [], px = v => Math.round(v * s * k);
    p.fillStyle = '#050505'; p.fillRect(0, 0, W, H);
    for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) tiles.push({ x, y, X: px(x), Y: px(y), w: px(x + 1) - px(x), h: px(y + 1) - px(y), at: 0, done: false });
    if (print && print.naturalWidth) {
      // The print fills the box, and is very slightly magnified inside every tile, as glass refracts
      const ax = print.naturalWidth / S, ay = print.naturalHeight / S, m = s / 1.015, o = (s - m) / 2;
      tiles.forEach(t => p.drawImage(print, (t.x * s + (S - w) / 2 + o) * ax, (t.y * s + (S - h) / 2 + o) * ay, m * ax, m * ay, t.X, t.Y, t.w, t.h));
    }
    p.fillStyle = 'rgba(3,3,4,.72)'; p.fillRect(0, 0, W, H);
    // One soft sheen across all of them, at 118 degrees, painted at an eighth of the size
    const q = 8, a = 118 * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a), r = (W * dx + H * dy) / 2, sheen = canvas(Math.ceil(W / q), Math.ceil(H / q)), sg = sheen.getContext('2d', SOFT);
    sg.scale(sheen.width / W, sheen.height / H);
    wash(sg, W / 2 - dx * r, H / 2 - dy * r, W / 2 + dx * r, H / 2 + dy * r, [[0, .14], [.22, .03], [.4, 0], [.74, 0], [1, .07]], W, H);
    p.drawImage(sheen, 0, 0, W, H);
    const glass = pane(s, k, lite);
    tiles.forEach(t => p.drawImage(glass, 0, 0, t.w, t.h, t.X, t.Y, t.w, t.h));
    view.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px`;
    box.textContent = ''; box.append(view);
    return box._glass = { view, g, sheet, tiles, cols, rows, raf: 0, late: 0 };
  };
  const drop = box => {
    const b = box._glass; if (!b) return;
    cancelAnimationFrame(b.raf); clearTimeout(b.late);
    b.view.width = b.sheet.width = 0;        // hand the memory back now, not at the next clean-up
    b.view.remove(); box._glass = null;
  };

  const run = (box, on, still) => new Promise(done => {
    const b = box._glass, { g, sheet, tiles } = b, last = tiles.reduce((m, t) => Math.max(m, t.at), 0);
    let t0 = 0, told = false;
    const tell = () => { if (told) return; told = true; clearTimeout(b.late); if (!on) drop(box); done(); };
    const whole = () => { g.globalAlpha = 1; g.drawImage(sheet, 0, 0); };
    cancelAnimationFrame(b.raf); tiles.forEach(t => { t.done = false; });
    if (!on) whole();                        // any still growing are at full size from here
    if (still) { if (on) whole(); return tell(); }
    const frame = now => {
      if (!t0) t0 = now;
      for (const t of tiles) {
        const e = now - t0 - t.at;
        if (t.done || e <= 0) continue;
        const f = fade(e / FADE), z = .1 * grow(e / GROW), a = on ? f : 1 - f, d = on ? .1 - z : z;
        g.clearRect(t.X, t.Y, t.w, t.h);
        if (a > 0) { g.globalAlpha = a; g.drawImage(sheet, t.X, t.Y, t.w, t.h, t.X + t.w * d / 2, t.Y + t.h * d / 2, t.w * (1 - d), t.h * (1 - d)); }
        t.done = e >= (on ? GROW : FADE);
      }
      if (now - t0 >= last + FADE) tell();
      if (now - t0 < last + (on ? GROW : FADE)) b.raf = requestAnimationFrame(frame);
    };
    b.raf = requestAnimationFrame(frame);
    // A page in the background gets no frames: finish anyway
    b.late = setTimeout(() => { if (told) return; cancelAnimationFrame(b.raf); if (on) whole(); tell(); }, last + FADE + 1500);
  });

  const lay = (box, o) => { const b = make(box, o); if (b) b.g.drawImage(b.sheet, 0, 0); return !!b; };
  const cover = (box, o) => {
    const b = make(box, o); if (!b) return Promise.resolve();
    const step = Math.min(30, 420 / b.rows);
    for (let x = 0; x < b.cols; x++) {
      const col = b.tiles.filter(t => t.x === x);
      for (let i = col.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [col[i], col[j]] = [col[j], col[i]]; }
      col.forEach((t, i) => { t.at = o.sync ? stair(t.x, t.y, b.cols, b.rows, true) : i * step; });
    }
    return run(box, true, o.still);
  };
  const clear = (box, o = {}) => {
    const b = box._glass; if (!b) return Promise.resolve();
    if (o.sync) b.tiles.forEach(t => { t.at = stair(t.x, t.y, b.cols, b.rows, false); });
    return run(box, false, o.still);
  };
  return { cover, lay, clear };
})();

// ---------- Glass scrollbar ----------
// For the page (box null) or a scrolling box such as the checkout's steps. Sizes are measured only when something changes
// size; scrolling just moves two layers (the thumb, and the print inside it the opposite way), so it costs no layout or
// repaint. Drags are applied once per frame. Mouse devices only; the styles are .sbar in both pages' stylesheets.
// page: { jump(y) moves the page there at once; moved(place), if given, calls place(y) whenever the page has scrolled }
window.glassBar = (bar, box, page = {}) => {
  const fine = matchMedia('(hover:hover) and (pointer:fine)');
  const init = () => {
    if (!fine.matches || bar._on) return;
    bar._on = 1;
    const th = bar.querySelector('i'), pr = bar.querySelector('span'), html = document.documentElement;
    const pos = () => box ? box.scrollTop : scrollY, view = () => box ? box.clientHeight : innerHeight, full = () => box ? box.scrollHeight : html.scrollHeight;
    const jump = y => { if (box) box.scrollTop = y; else page.jump(y); };
    let H = 0, T = 0, M = 0, y = -1, raf = 0, mraf = 0;
    const place = p => {
      raf = 0;
      const f = M > 0 ? Math.min(1, Math.max(0, p / M)) : 0, ny = Math.round((H - T) * f * 2) / 2;
      if (ny === y) return;
      y = ny; th.style.transform = 'translate3d(0,' + y + 'px,0)'; pr.style.transform = 'translate3d(0,' + -y + 'px,0)';
    };
    const size = () => {
      mraf = 0;
      const p = pos(), sh = full(), vh = view(); H = bar.clientHeight; M = sh - vh; bar.classList.toggle('idle', M <= 1);
      const nt = Math.max(48, Math.round(H * vh / Math.max(sh, 1))); if (nt !== T) { T = nt; th.style.height = T + 'px'; } y = -1; place(p);
    };
    if (!box && page.moved) page.moved(place);
    else (box || window).addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => place(pos())); }, { passive: true });
    const qm = () => { if (!mraf) mraf = requestAnimationFrame(size); };
    addEventListener('resize', qm);
    if ('ResizeObserver' in window) { const ro = new ResizeObserver(qm); if (box) { ro.observe(box); [...box.children].forEach(c => ro.observe(c)); } else ro.observe(document.body); }
    size();
    let want = null, draf = 0;
    const to = v => { want = v; if (!draf) draf = requestAnimationFrame(() => { draf = 0; jump(want); }); };
    bar.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      const r = bar.getBoundingClientRect(); let s0 = pos();
      if (!th.contains(e.target)) { s0 = Math.min(M, Math.max(0, (e.clientY - r.top - T / 2) / (H - T) * M)); jump(s0); }
      const y0 = e.clientY; bar.classList.add('drag'); bar.setPointerCapture(e.pointerId);
      const mv = ev => to(s0 + (ev.clientY - y0) * M / (H - T));
      const up = () => { bar.classList.remove('drag'); bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); };
      bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
    });
  };
  init(); if (fine.addEventListener) fine.addEventListener('change', init);
};
