// The glass the homepage and Liquid Noir share: the tile transition, getting the graphics card ready, and the scrollbar.
// Both pages load this one file, and both still work, without tiles, if it never arrives.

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
    let ms = 0, prev = 0, told = false;
    const tell = () => { if (told) return; told = true; clearTimeout(b.late); if (!on) drop(box); done(); };
    const whole = () => { g.globalAlpha = 1; g.drawImage(sheet, 0, 0); };
    cancelAnimationFrame(b.raf); clearTimeout(b.late); tiles.forEach(t => { t.done = false; });
    if (!on) whole();                        // any still growing are at full size from here
    if (still) { if (on) whole(); return tell(); }
    // The tiles' own clock: a frame that comes late holds them up for a moment, rather than having them skip ahead
    const frame = now => {
      ms += prev ? Math.min(64, now - prev) : 0; prev = now;
      for (const t of tiles) {
        const e = ms - t.at;
        if (t.done || e <= 0) continue;
        const f = fade(e / FADE), z = .1 * grow(e / GROW), a = on ? f : 1 - f, d = on ? .1 - z : z;
        g.clearRect(t.X, t.Y, t.w, t.h);
        if (a > 0) { g.globalAlpha = a; g.drawImage(sheet, t.X, t.Y, t.w, t.h, t.X + t.w * d / 2, t.Y + t.h * d / 2, t.w * (1 - d), t.h * (1 - d)); }
        t.done = e >= (on ? GROW : FADE);
      }
      if (ms >= last + FADE) tell();
      if (ms < last + (on ? GROW : FADE)) b.raf = requestAnimationFrame(frame);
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

// ---------- From page to page under the tiles ----------
// The homepage and Liquid Noir open each other under the tiles, and so do the plain pages' links to them. The page being left covers
// itself and leaves a note saying so; the other one starts under the same tiles, and clears them once it is ready.
//   glassTrip.leave(url, {cols, lite, pics, cover, back})   leaves this page for that one. cover() brings the tiles in and resolves
//       once they are; back() takes them off again: the other page never opened, or the visitor came back to this one. pics: pictures
//       the other page starts with, from its own address
//   glassTrip.open(box, print)   at the top of a page's <body>: if it was opened that way, puts the tiles up in the box at once. The box
//       gets _shown, which resolves once they are up, and _late, a timer that takes them off if no script ever comes to do so (stop it)
window.glassTrip = (() => {
  const NOTE = 'glyce.tiles';
  let trip = null, late = 0;
  const stay = () => {
    if (!trip) return;
    const { back } = trip; trip = null; clearTimeout(late);
    try { sessionStorage.removeItem(NOTE); } catch (e) { /* there is none, then */ }
    back();
  };
  // Back again, to the page as it was left; or the other page was given up before it came, by Back or by Escape
  addEventListener('pageshow', e => { if (e.persisted) stay(); });
  addEventListener('popstate', stay);
  addEventListener('keydown', e => { if (e.key === 'Escape') stay(); });
  // An installed app opens the other page in the browser, and stays as it is: seen again, and still here a moment later
  document.addEventListener('visibilitychange', () => { const t = trip; if (t && !document.hidden) setTimeout(() => { if (trip === t) stay(); }, 2000); });
  // The other page, what it needs to open and the pictures of its start load as the tiles come in, so that they needn't stay long
  const ahead = async (url, pics) => {
    const get = u => { const l = document.createElement('link'); l.rel = 'prefetch'; l.href = new URL(u, url).href; document.head.append(l); };
    pics.forEach(get);
    try { for (const m of (await (await fetch(url)).text()).matchAll(/(?:href|src)="(\/?(?:liquid-noir\/)?assets\/(?:css|js)\/[^"]+)"/g)) get(m[1]); } catch (e) { /* they load when it opens, then */ }
  };
  return {
    async leave(url, { cols, lite, pics, cover, back }) {
      const mine = trip = { back };
      ahead(url, pics); await cover();
      if (trip !== mine) return;             // given up, and the tiles are leaving already
      try { sessionStorage.setItem(NOTE, JSON.stringify([Date.now(), cols, lite])); } catch (e) { /* it opens without the tiles */ }
      late = setTimeout(stay, 10000);        // still here by then: it never came
      location.href = url;
    },
    open(box, src) {
      let note = null; try { note = JSON.parse(sessionStorage.getItem(NOTE)); sessionStorage.removeItem(NOTE); } catch (e) { /* opened another way */ }
      if (!note || !(Date.now() - note[0] < 2e4) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      // Browsers keep the last page on screen until this one has something to show, for about half a second. So nothing shows, not even
      // the background, until the tiles' print can be drawn (a moment, as the last page has loaded it already); otherwise the screen
      // would go dark on the way over.
      const print = new Image(), { body, documentElement: html } = document;
      print.src = src; box.style.pointerEvents = 'auto'; body.style.visibility = 'hidden'; html.style.background = body.style.background = 'none'; html.classList.add('waiting');
      box._shown = Promise.race([print.decode ? print.decode().catch(() => {}) : 0, new Promise(r => setTimeout(r, 400))]).then(() => {
        try { glassTiles.lay(box, { cols: note[1], lite: note[2], print: print.complete ? print : null }); } catch (e) { /* no canvas here: the page as it is */ }
        body.style.visibility = html.style.background = body.style.background = ''; html.classList.remove('waiting');
      });
      box._late = setTimeout(() => { glassTiles.clear(box); box.style.pointerEvents = ''; }, 8000);
    }
  };
})();

// ---------- Getting ready ----------
// The first time a page shows a kind of effect (a gradient, a blur, a tilted picture, a rounded cut, and most mixes of them),
// the graphics card has to prepare for it, and everything on screen stops meanwhile: from 20 ms to a third of a second each
// time. It happens on a first visit, and again after a browser or driver update. Left alone, those stops land in the middle of
// the menu opening or the next section arriving. So each page shows itself samples of what is coming, a few pixels across and
// too faint to see, while nothing on it is moving; prepared together, they also take far less time than one by one.
//   await glassReady(['reveal', 'menu'], { print, busy })   resolves once all of these sets have been shown
// print: a loaded image of the print, if the sets have pictures in them. busy(): true while something on the page is moving. With it, the samples come one at a time,
// each short, and only while nothing is moving and the visitor has let the page be for a moment. Without it, a whole set comes
// together, for as many frames as wait says (10): the quickest way, but one longer stop, for when a page has just opened. The sets are
// below. When a page gains a new kind of effect, add a sample of it to one of them. now(quiet), if given with busy, is asked just before
// the first samples go up and decides: true for all together, false for one at a time; quiet says that the visitor isn't doing anything.
window.glassReady = (() => {
  const w = a => `rgba(255,255,255,${a})`, OWN = 'will-change:transform;', TILT = 'transform:rotate(3deg) translate(.3px,.4px);', R = 'border-radius:3px;', E = 'border-radius:4px/2px;', CUT = 'overflow:hidden;' + R, BIG = 'object-fit:none;transform:scale(2.4);';
  // Gradients of a few colours and of many are prepared separately, as are flat boxes, evenly rounded ones and unevenly rounded ones
  // (E: any radius in per cent, on anything that isn't square), and whatever is inside a rounded cut
  const few = `linear-gradient(120deg,${w(.5)},${w(.1)} 40%,transparent)`, many = `linear-gradient(120deg,${w(.5)},${w(.3)} 20%,${w(.1)} 40%,${w(.2)} 60%,${w(.1)} 80%,transparent)`;
  const round = `radial-gradient(circle,${w(.3)},transparent)`;
  // A small picture that isn't a photograph: those are kept, and drawn, another way
  const dot = () => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 9; g.fillStyle = w(.1); g.fillRect(2, 2, 4, 4); return c.toDataURL(); };
  const sets = pic => {
    const box = (css, inner = '') => `<i style="display:block;position:relative;float:left;margin:1px;width:22px;height:20px;${css}">${inner}</i>`, cut = inner => box(CUT, inner);
    const img = (css = '') => `<img src="${pic}" alt="" decoding="sync" style="display:block;width:20px;height:20px;max-width:none;object-fit:cover;${css}">`;
    const bg = (g, css = '') => box(`background:${g};${css}`), shadow = (s, css = R) => box(`${css}box-shadow:${s}`);
    // A drawing with curves in it has the whole layer it is on drawn the smoother, slower way, which is prepared for separately
    const curves = '<svg width="20" height="20" viewBox="0 0 68 68" style="float:left"><path d="M1.5 1.5l65 65M66.5 1.5l-65 65" stroke="#fff" stroke-width="3"/></svg><svg width="20" height="20" style="float:left"><path d="M2 2C9 1 9 18 18 18S4 9 2 2" fill="#fff"/></svg>';
    const line = `<b style="position:absolute;left:0;top:9px;width:20px;height:2px;background:#fff;box-shadow:0 0 16px 3px ${w(.7)},0 0 60px 12px ${w(.2)}"></b>`;
    const grey = 'filter:grayscale(1) contrast(1.15) brightness(.9);';
    // Things painted: one layer each
    const sheet = inner => `<div style="float:left;width:300px;min-height:48px;overflow:hidden;${OWN}">${inner}</div>`;
    // Layers put together on the screen: --u is a size that fills a layer's tile exactly, which is handled apart from one that doesn't
    const lay = (css, inner = '', u = 0) => `<div style="position:absolute;left:0;top:0;width:${u ? 'var(--u)' : '30px'};height:${u ? 'var(--u)' : '20px'};${css}">${inner}</div>`;
    const at = (css, inner) => `<div style="position:relative;float:left;width:32px;height:44px;${css}">${inner}</div>`;
    const own = (css, inner = 'Ab', u) => lay(OWN + css, inner, u);
    const turned = at('', own(TILT)) + at('', own(TILT, 'Ab', 1)) + at('', own(TILT + 'opacity:.5;')) + at('', own(TILT + 'opacity:.5;', 'Ab', 1)) + at('', own('opacity:.5;')) + at('', own('opacity:.5;', 'Ab', 1));
    const tiles = '<div class="tiles" style="float:left;width:90px;height:44px;position:relative"></div>', over = f => `-webkit-backdrop-filter:${f};backdrop-filter:${f};`;
    const blur = at('', own('') + lay(over('blur(14px)') + 'background:rgba(0,0,0,.6);')) + at('', img() + lay(over('blur(14px)') + 'background:rgba(0,0,0,.6);'));
    const full = css => img('width:22px;' + css), oval = inner => box('overflow:hidden;' + E, inner);
    // The glow and shadow round something large, which are worked out another way than round something small
    const big = (css, inner = '') => `<div style="position:absolute;left:20px;top:20px;width:260px;height:200px;border-radius:3%;${OWN}${css}">${inner}</div>`;
    const grain = `<i style="position:absolute;top:0;right:0;bottom:0;left:0;border-radius:inherit;background:url(${dot()}) 0 0/9px 9px,${few}"></i>`;
    // The scrollbar's print as it widens under the pointer, where one copy of it ends and the next begins. (Backgrounds, unlike
    // these pictures, are decoded in their own time: they belong at the start of a set that stays a while.)
    const bar = bg(`url(${pic}) center -310px/320px auto repeat-y`, 'border-radius:1px;') + box('overflow:hidden;border-radius:1px;', `<i style="position:absolute;top:0;right:0;bottom:0;left:0;background:url(${pic}) center -310px/320px auto repeat-y"></i>`);
    const outline = 'color:transparent;-webkit-text-stroke:1px rgba(255,255,255,.4);';
    return {
      // The homepage's sections: the header's blur, the outlined words, and the product card with its tilted pad
      home: sheet(bar + box(outline, 'Ab') + box('transform:translate(.3px,.4px);', img()) + bg(few) + bg(few, R) + cut(bg(few)) + shadow(`inset 0 0 0 1px ${w(.14)}`, '')) + blur + turned + at(CUT, own(TILT)) + at('', own(TILT + 'background:#fff;', '')) + at(CUT, own(TILT + 'background:#fff;', ''))
        // and its team: the photo with its tiles and its lines, the sheet that dims it, and the names cut from the print
        + sheet(box('', img()) + box('transform:translate(.3px,.4px);', img()) + bg(round) + bg(round, R) + shadow('0 0 0 1px rgba(0,0,0,.7),0 0 0 5px rgba(0,0,0,.35),0 0 0 6px rgba(255,255,255,.75)', 'border-radius:50%;background:#fff;') + cut(bg('#fff', R)) + bg('#fff', '-webkit-clip-path:inset(0 0 40% 40%);clip-path:inset(0 0 40% 40%);')
          + box(`font-weight:800;${outline}background:linear-gradient(rgba(0,0,0,.38),rgba(0,0,0,.38)),url(${pic}) 50% 50%/340% auto no-repeat,#2c2c2c;background-blend-mode:normal,screen;-webkit-background-clip:text;background-clip:text;`, 'Ab'))
        + sheet(curves + cut(bg('#fff')))
        + at('', lay(TILT, img(OWN))) + at('', lay('', img(OWN + 'opacity:.5;'))) + at(CUT, own(TILT + `background:${round};`, '')) + at('overflow:hidden;opacity:.5;', own('', `<i style="display:block;height:20px;background:${round}"></i>`)) + tiles,
      // Liquid Noir's reveal, the header's blur over it, and the layers after it
      reveal: sheet(bg(many) + bg(round) + bg(few, R) + bg(many, R) + cut(bg(many, R)) + cut(bg(many)) + box('', img(grey)) + cut(img(grey)) + box('', img(R)) + cut(line + 'Gg') + box('text-shadow:0 2px 30px rgba(0,0,0,.6)', 'Gg') + cut(full()) + cut(full(grey))
          + shadow(`0 0 14px 2px ${w(.5)},0 0 60px 8px ${w(.2)}`) + shadow('0 60px 120px rgba(0,0,0,.8)') + shadow(`inset 0 0 0 1px ${w(.3)}`) + shadow(`0 0 40px ${w(.05)}`) + cut(img()) + cut(bg(few, R)) + cut(bg(few))
          // (the print larger than it is, as when a jump lands among the layers)
          + box('', img(R + BIG)) + cut(img(BIG))
          // (the line of light, at some of the widths it grows through)
          + [.03, .08, .2, .5].map(x => box('margin:0 6px;transform:scaleX(' + x + ')', line)).join(''))
        + sheet(oval(full(grey)) + oval(full()) + oval(bg(many)) + oval(bg('#fff')) + bg(many, E) + shadow('0 60px 120px rgba(0,0,0,.8)', E) + shadow(`0 0 40px ${w(.25)}`, E) + shadow(`inset 0 0 0 1px ${w(.3)}`, E) + [.5, 1, 2, 6].map(n => shadow(`0 0 ${n}px ${w(.5)}`, E)).join(''))
        + turned + at(CUT, own(TILT)) + at(CUT, own(TILT, 'Ab', 1)) + blur + at('', own('') + lay(over('brightness(0)'))) + at('', lay(TILT + 'opacity:.5;', own('') + own('left:4px;')))
        + big(`background:${many};box-shadow:0 60px 120px rgba(0,0,0,.8)`) + big(`box-shadow:0 0 40px ${w(.25)}`)
        + [.05, .3, 1].map(x => big(`height:2px;border-radius:2px;transform:scaleX(${x});background:${many};box-shadow:0 0 14px 2px ${w(.55)},0 0 60px 8px ${w(.18)}`)).join('')
        + big(`overflow:hidden;box-shadow:0 0 40px ${w(.05)}`, grain) + big(`overflow:hidden;box-shadow:inset 0 0 0 1px ${w(.2)},0 40px 60px rgba(0,0,0,.6)`, img('width:100%;height:100%')),
      // The product and its pictures, and the tiles that change them
      product: sheet(bar + bg(few) + box('', img('-webkit-clip-path:inset(0 round 3px);clip-path:inset(0 round 3px)')) + shadow('0 30px 70px rgba(0,0,0,.7)'))
        + sheet(curves + bg(few))
        + at(CUT + OWN + 'transform:perspective(300px) rotateX(20deg);', own(TILT) + own(TILT + 'left:12px;background:#fff;', '')) + at(CUT, own(TILT + 'background:#fff;', '')) + at('', own(TILT + 'background:#fff;', ''))
        + at('', lay(TILT + 'opacity:.5;', at(CUT, own(TILT) + own(TILT + 'left:5px;')))) + tiles,
      // The menu: its panes, its links folding in, and the pictures that run past in them
      menu: sheet(curves + bg(few) + bg(many) + shadow(`inset 0 0 22px ${w(.1)},inset 1px 1px 0 ${w(.3)}`) + cut('Gg') + 'Ab' + cut(bg(few, R)) + box('transform:translate(.3px,.4px);', img(R)))
        + at('', lay(TILT, img(OWN))) + at(CUT, lay(TILT, img(OWN))) + at('', lay(TILT, img(OWN + 'opacity:.5;'))),
      // The checkout: the same panes, the pads on their lit stage (the ones behind are dimmed), and its rows
      order: sheet(curves + bg(round, R) + cut(bg(round)) + cut(line) + box('', img(R + `box-shadow:inset 0 0 0 1px ${w(.35)},0 40px 60px rgba(0,0,0,.75)`)) + bg(`url(${pic}) center/60px`))
        + sheet(bg(round, R) + cut(bg(round)) + cut(img()) + box('', img('width:14px;height:14px')) + bg(`url(${pic}) center 0/9px auto repeat-y`))
        + at('', own(TILT + 'filter:brightness(.7);', img())) + at('', own(TILT + 'filter:brightness(.7);', img(), 1)) + at(CUT, own(TILT + 'filter:brightness(.7);', img())) + at(CUT, own(TILT + 'opacity:.5;', img())) + at('', own(TILT, img(R)))
    };
  };
  // Whatever the visitor sets going has settled this long after they last did something, or moved the mouse over something
  const REST = 1500, STILL = 1000;
  let last = -REST, stirred = -REST;
  ['scroll', 'wheel', 'touchstart', 'touchmove', 'pointerdown', 'keydown'].forEach(t => addEventListener(t, () => { last = performance.now(); }, { passive: true, capture: true }));
  addEventListener('pointermove', () => { stirred = performance.now(); }, { passive: true, capture: true });
  const pause = ms => new Promise(r => setTimeout(r, ms)), frames = n => new Promise(r => { const f = () => { if (n-- > 0) requestAnimationFrame(f); else r(); }; f(); });
  return async (names, { print, busy, now: all, wait = 10 }) => {
    if (print) try { await print.decode(); } catch (e) { /* no picture, or an old browser: the rest is still worth having */ }
    await frames(2);                       // the page itself comes first
    const quiet = performance.now() - last >= REST, whole = all ? all(quiet) : quiet && !busy;   // (the visitor was quicker: one at a time after all)
    if (!busy) busy = () => false;
    const samples = sets(print ? print.src : dot());
    for (const name of names) {
      const b = document.createElement('div'); b.setAttribute('aria-hidden', 'true'); b.inert = true;
      b.style.cssText = `--u:${64 / (window.devicePixelRatio || 1)}px;position:fixed;left:0;top:0;width:300px;height:300px;overflow:hidden;opacity:.001;will-change:opacity;pointer-events:none;z-index:99;contain:strict;font:300 9px/1 Oxanium,sans-serif;color:#fff`;
      b.innerHTML = samples[name];
      const show = el => { el.style.visibility = ''; if (el.className === 'tiles') glassTiles.cover(el, { cols: 3, print }).then(() => glassTiles.clear(el)); };
      const parts = [...b.children];
      if (!whole) for (const el of parts) el.style.visibility = 'hidden';
      else { document.body.append(b); parts.forEach(show); await frames(wait); }
      if (!whole) for (const el of parts) {
        for (let now; now = performance.now(), document.hidden || busy() || now - last < REST || now - stirred < STILL;) { b.remove(); await pause(100); }
        if (!b.isConnected) document.body.append(b);
        show(el); await frames(el.className === 'tiles' ? 18 : 3);
      }
      await frames(3);
      b.remove();
    }
  };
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
