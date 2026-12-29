/* GLYCE service worker: makes the store installable and lets it open offline.
   - The store page: network first, with a 3 s limit. Online, every visit gets the latest deploy; offline or on a
     stalled connection, the last copy opens instead. Other pages come from the network; offline, the not-found page.
   - Scripts and stylesheets with a version in their address (index.html asks for main.js?v=20, say): the cached copy at
     once, with no wait. A new deploy asks for a new address, so a fresh page never runs with an old main.js.
   - Other scripts (the modules under store/): network first too. A page that was opened from the cache gets them from the
     cache, so the two always match.
   - Images, icons, fonts and the manifest: stale-while-revalidate (the cached copy at once, refreshed in the background).
   - Never cached: anything but GET, every other host (Razorpay Checkout, any API), and any path on this site outside
     the files below and assets/ (an /api on the same domain, say). Opening an address under api/ as a page, which is how
     signing in with Google starts, gets the server's own answer, redirects and all, and is asked for once only.
   Paths are relative to this file, so it only ever looks after the liquid-noir folder, wherever the site is served from.
   Bump VERSION on every deploy, and the ?v= numbers in index.html with it: the new worker precaches fresh copies, takes
   over at once and deletes the old cache. */
const VERSION = '39';
const CACHE = 'glyce-v' + VERSION;
const ROOT = new URL('./', self.location).href;           // https://<site>/liquid-noir/
const at = path => new URL(path, ROOT).href;
const PAGE = at('./');                                    // index.html, as the host serves the folder
const NOT_FOUND = at('404.html');
const ASSETS = at('assets/');
const API = at('api/');
const STORE_PATHS = [new URL(PAGE).pathname, new URL('index.html', ROOT).pathname];
const PAGE_TIMEOUT = 3000;
const CODE_TIMEOUT = 3000;

// Everything the page loads, so it opens complete offline: checkout.js imports every module under store/,
// and razorpay.js is one of them (it only fetches Razorpay's own script, which is never cached, at payment time).
const PRECACHE = [
  './',
  'manifest.webmanifest',
  'favicon.svg',
  'assets/css/styles.css?v=' + VERSION,
  'assets/js/glass.js?v=' + VERSION,
  'assets/js/main.js?v=' + VERSION,
  'assets/js/checkout.js?v=' + VERSION,
  'assets/js/store/config.js',
  'assets/js/store/catalog.js',
  'assets/js/store/delivery.js',
  'assets/js/store/money.js',
  'assets/js/store/cart.js',
  'assets/js/store/customer.js',
  'assets/js/store/api.js',
  'assets/js/store/payments/index.js',
  'assets/js/store/payments/preview.js',
  'assets/js/store/payments/cod.js',
  'assets/js/store/payments/razorpay.js',
  'assets/images/pad-top.jpg',
  'assets/images/pad-base.jpg',
  'assets/images/top.jpg',
  'assets/fonts/oxanium-latin.woff2',
  'assets/fonts/inter-latin.woff2',
  'assets/fonts/inter-rupee.woff2'
].map(at);
const PRECACHED = new Set(PRECACHE);
const CODE = new Set(['script', 'style']);
// Pages answered from the cache (by client id): their scripts and styles come from the cache as well
const cachedPages = new Set();

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const match = key => caches.match(key, { cacheName: CACHE, ignoreVary: true });
const put = (key, res) => caches.open(CACHE).then(cache => cache.put(key, res));
const keep = res => res.ok && (res.type === 'basic' || res.type === 'cors');
// A response that followed a redirect can't answer a page load (browsers reject it), so keep a plain copy
const settle = async res => res.redirected
  ? new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers })
  : res;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Always checked with the server, so a new version never stores old copies, but a file the page has just downloaded
    // isn't sent again if it hasn't changed. A missing file fails the install and the previous worker stays in charge.
    await Promise.all(PRECACHE.map(async url => {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) throw new Error('Precache failed: ' + res.status + ' ' + url);
      await cache.put(url, await settle(res));
    }));
    // The not-found page is optional: some hosts answer it with a 404 status, and it must never block the install
    try {
      const res = await fetch(NOT_FOUND, { cache: 'no-cache' });
      if (res.ok || res.status === 404) await cache.put(NOT_FOUND, await settle(res));
    } catch (e) { /* offline unknown pages will just fail */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Only this site's old caches: on <user>.github.io every project site shares one origin and one cache storage
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('glyce-') && key !== CACHE).map(key => caches.delete(key)));
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

// Network first: the server's answer if it comes in time (and the cache is updated from it), otherwise the cached
// copy; with nothing cached, keep waiting for the network. A server error (5xx) falls back to the cache too; a
// redirect or a 404 is passed on, so a moved or retired site is never hidden behind an old copy.
function networkFirst(event, key, ms, request) {
  let saving = null;
  const network = request.then(res => {
    if (keep(res)) saving = put(key, res.clone());
    return res;
  });
  const response = (async () => {
    let res;
    try { res = await Promise.race([network, wait(ms)]); } catch (e) { /* offline */ }
    if (res && res.status < 500) return res;
    const hit = await match(key);
    if (hit) {
      if (event.request.mode === 'navigate' && event.resultingClientId) cachedPages.add(event.resultingClientId);
      return hit;
    }
    return res || network;
  })();
  return { response, done: network.then(() => saving, () => {}).catch(() => {}) };
}

// Stale-while-revalidate: the cached copy at once, the network's copy stored for next time
function staleWhileRevalidate(event) {
  let saving = null;
  const network = fetch(event.request).then(res => {
    if (keep(res)) saving = put(event.request, res.clone());
    return res;
  });
  const response = match(event.request).then(hit => hit || network);
  return { response, done: network.then(() => saving, () => {}).catch(() => {}) };
}

// A versioned script or stylesheet: the stored copy, or the network's, which is then stored. A page of a newer version is
// stored as soon as it is opened, so its scripts and styles have to be stored with it.
function cacheFirst(req) {
  let saving;
  const response = match(req).then(hit => hit || fetch(req).then(res => {
    if (keep(res)) saving = put(req, res.clone()).catch(() => {});
    return res;
  }));
  return { response, done: response.then(() => saving, () => {}) };
}

// Any page other than the store (README.md, a mistyped address): the network's answer; offline, the not-found page
function otherPage(event, request) {
  const response = request.catch(async () => (await match(NOT_FOUND)) || Response.error());
  return { response, done: response.then(() => {}, () => {}) };
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;   // a DevTools request fetch() can't make
  const url = new URL(req.url);
  let job;
  if (url.origin !== self.location.origin) return;   // every other host goes straight to the network, untouched
  if (req.mode === 'navigate') {
    // Navigation preload starts the page request while this worker boots; fall back to a plain fetch without it
    const request = Promise.resolve(event.preloadResponse).then(res => res || fetch(req));
    // The API is left alone. (Not by returning early: the preload has been sent by now, and the server would be asked twice.)
    job = url.href.startsWith(API) ? { response: request, done: request.then(() => {}, () => {}) }
      : STORE_PATHS.includes(url.pathname) ? networkFirst(event, PAGE, PAGE_TIMEOUT, request) : otherPage(event, request);
  } else {
    if (!url.href.startsWith(ASSETS) && !PRECACHED.has(url.href)) return;     // /api and the like: never cached
    if (!CODE.has(req.destination)) job = staleWhileRevalidate(event);
    else if (url.searchParams.has('v')) job = cacheFirst(req);
    else if (cachedPages.has(event.clientId)) job = { response: match(req).then(hit => hit || fetch(req)), done: Promise.resolve() };
    else job = networkFirst(event, req, CODE_TIMEOUT, fetch(req));
  }
  event.respondWith(job.response);
  event.waitUntil(job.done);
});
