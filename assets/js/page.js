// What GLYCE's other pages (/account/, /replacement-policy/) share with the homepage: the smooth wheel, the scrollbar, the header, and the
// glass tiles on links between them. Nothing needs this: without it they read, scroll and link as usual. No dependencies.
(() => {
'use strict';
const $ = s => document.querySelector(s);
const html = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pause = ms => new Promise(r => setTimeout(r, ms));
const jump = 'scrollBehavior' in html.style ? y => scrollTo({ left: 0, top: y, behavior: 'instant' }) : y => scrollTo(0, y);

// ---------- Scrolling: as on the homepage (home.js) ----------
if (!still && matchMedia('(pointer:fine)').matches) {
  let target = scrollY, cur = scrollY, raf = 0, last = 0;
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
    target = Math.min(html.scrollHeight - innerHeight, Math.max(0, (raf ? target : scrollY) + d));
    if (!raf) raf = requestAnimationFrame(step);
  }, { passive: false });
  addEventListener('scroll', () => { if (raf && Math.abs(scrollY - cur) > 3) { cancelAnimationFrame(raf); raf = 0; last = 0; cur = target = scrollY; } }, { passive: true });
}
if (window.glassBar) glassBar($('#sbar'), null, { jump });
else html.classList.add('nobar');       // glass.js never came: the browser's own scrollbar
// The header gets its dark backing once the top of the page has gone (#peak, a few pixels there): nothing to do while scrolling
const hdr = $('.hdr');
if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => hdr.classList.toggle('solid', !en.isIntersecting)).observe($('#peak'));
else hdr.classList.add('solid');

// ---------- Glass tiles ----------
// They cover the screen, and the other page opens under them and clears them (glassTrip in glass.js)
if (still || !window.glassTiles || !window.glassTrip) return;
const lite = matchMedia('(pointer:coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
let wall = $('.wall'), busy = false;
if (!wall) { wall = document.createElement('div'); wall.className = 'px wall'; wall.setAttribute('aria-hidden', 'true'); document.body.append(wall); }
const print = new Image();
// The print on the tiles. The scrollbar has it already; phones and tablets have none, so there it waits for a finger on a link.
const draw = () => { if (!print.src) print.src = '/assets/images/liquid-noir.jpg'; };
if (matchMedia('(pointer:fine)').matches) draw(); else document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('a')) draw(); });
const cover = async cols => { if (print.decode) await Promise.race([print.decode().catch(() => {}), pause(400)]); return glassTiles.cover(wall, { cols, print, lite, sync: true }); };
const clear = async () => { await glassTiles.clear(wall, { sync: true }); wall.style.pointerEvents = ''; busy = false; };
const uncover = () => requestAnimationFrame(() => requestAnimationFrame(clear));
if (wall._shown) { clearTimeout(wall._late); busy = true; wall._shown.then(uncover); }   // opened under another page's
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a[href="/"],a[href="/liquid-noir/"],a[href="/account/"]');
  if (!a || a.pathname === location.pathname || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  if (busy) return;
  busy = true; wall.style.pointerEvents = 'auto'; draw();
  const cols = innerWidth < 700 || lite ? 10 : 15;
  glassTrip.leave(a.href, { cols, lite, pics: { '/': ['assets/images/landing.jpg'], '/liquid-noir/': ['assets/images/pad-top.jpg', 'assets/images/top.jpg'] }[a.pathname] || [], cover: () => cover(cols), back: uncover });
});
})();
