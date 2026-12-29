// What is written in more than one place has to say the same everywhere, and what the pages name has to be there
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRODUCTS } from '../liquid-noir/assets/js/store/catalog.js';
import { STORE } from '../liquid-noir/assets/js/store/config.js';
import { formatMoney } from '../liquid-noir/assets/js/store/money.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), SITE = 'https://www.glyceperipherals.in/';
const read = file => readFileSync(join(ROOT, file), 'utf8');
const PAGES = ['index.html', 'liquid-noir/index.html', 'account/index.html', 'admin/index.html', ...['replacement-policy', 'shipping-policy', 'returns-and-refunds', 'privacy-policy', 'terms-of-service'].map(p => p + '/index.html')];
const pad = PRODUCTS['edge-2-liquid-noir'], shop = read('liquid-noir/index.html'), home = read('index.html'), main = read('liquid-noir/assets/js/main.js');

test('the prices written in the pages are the ones in the catalog', () => {
  const known = [pad.price, pad.compareAt, pad.prebook.deposit, pad.price - pad.prebook.deposit].map(formatMoney);
  for (const page of [home, shop, main]) for (const [price] of page.matchAll(/₹\d+(?:,\d+)*/g)) assert.ok(known.includes(price), price + ' is not a price in the catalog');
  assert.ok(home.includes(formatMoney(pad.price)) && shop.includes(formatMoney(pad.price)));
});

test('search engines are told the same price, and that it can be pre-ordered until launch day', () => {
  const { offers } = JSON.parse(/<script type="application\/ld\+json" id="product">([\s\S]*?)<\/script>/.exec(shop)[1]);
  assert.equal(Math.round(offers.price * 100), pad.price);
  assert.match(offers.availability, pad.soldOut ? /OutOfStock$/ : Date.now() < Date.parse(pad.prebook.closes) ? /(PreOrder|SoldOut)$/ : /(PreOrder|InStock)$/);
});

test('launch day is the same in both pages as in the catalog', () => {
  for (const page of [home, shop]) assert.equal(/Date\.parse\('([^']+)'\)/.exec(page)[1], pad.prebook.closes);
  for (const page of [home, shop, main]) for (const [, day] of page.matchAll(/(?:launch(?:es|ing)|dispatched by) (\d+ [A-Z][a-z]+)/gi)) assert.equal(day.toLowerCase(), pad.prebook.launch.toLowerCase());
  assert.equal(new Date(pad.prebook.closes).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }), pad.prebook.launch);
});

test('the policy pages give the price, launch day and delivery time that the shop does', () => {
  const [shipping, returns, terms] = ['shipping-policy', 'returns-and-refunds', 'terms-of-service'].map(p => read(p + '/index.html')), { packing, transit: [soonest, latest] } = STORE.delivery;
  for (const page of [shipping, returns, terms]) for (const [price] of page.matchAll(/₹\d+(?:,\d+)*/g)) assert.equal(price, formatMoney(pad.prebook.deposit));
  for (const page of [shipping, terms]) assert.ok(page.includes(pad.prebook.launch + ' 2026'));
  assert.ok(terms.includes(`until all ${pad.prebook.limit} are taken`));
  assert.ok(shipping.includes(`within ${packing} days of your order`));
  for (const page of [shipping, shop]) assert.ok(page.includes(`${soonest} to ${latest} days after we dispatch it`));
  assert.equal(STORE.deliveryFee, 0, 'the shipping policy says that delivery is free');
});

test('the foot of every page leads to every policy, our email and Instagram', () => {
  for (const page of PAGES.filter(p => !/^a/.test(p))) {
    const foot = read(page).slice(read(page).indexOf('<footer'));
    for (const to of ['replacement-policy', 'shipping-policy', 'returns-and-refunds', 'privacy-policy', 'terms-of-service']) assert.ok(foot.includes(`href="/${to}/"`), to + ' in ' + page);
    assert.match(foot, /href="mailto:[^"@]+@[^"]+"/, page);
    assert.ok(foot.includes('href="https://www.instagram.com/glyce.peripherals/"'), page);
  }
});

test('Liquid Noir has one version number, in its page, its worker and the tiles of the other pages', () => {
  const version = /const VERSION = '(\d+)'/.exec(read('liquid-noir/sw.js'))[1];
  for (const [, file, v] of shop.matchAll(/assets\/(?:css|js)\/([\w.]+)\?v=(\d+)/g)) assert.equal(v, version, file);
  for (const page of PAGES) assert.equal(/glass\.js\?v=(\d+)/.exec(read(page))[1], version, page);
});

test('a stylesheet or script shared by several pages has one version number', () => {
  const seen = new Map();
  for (const page of PAGES) for (const [, file, v] of read(page).matchAll(/([\w-]+\.(?:css|js))\?v=(\d+)/g)) {
    assert.equal(v, seen.get(file) ?? v, `${file} in ${page}`);
    seen.set(file, v);
  }
});

test('no two animations in a stylesheet share a name, or the later one replaces the earlier', () => {
  for (const file of ['assets/css/home.css', 'liquid-noir/assets/css/styles.css']) {
    const names = [...read(file).matchAll(/@keyframes ([\w-]+)/g)].map(m => m[1]);
    assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), [], file);
  }
});

test('on both pages the price comes after the reasons', () => {
  const price = formatMoney(pad.price), body = page => page.slice(page.indexOf('<body'));
  for (const id of ['why', 'different', 'collection']) assert.ok(body(home).indexOf(`id="${id}"`) < body(home).indexOf(price), id);
  for (const id of ['specs', 'buy']) assert.ok(body(shop).indexOf(`id="${id}"`) < body(shop).indexOf(price), id);
});

test('everything the shop keeps for offline is there', () => {
  const list = /const PRECACHE = \[([\s\S]*?)\]/.exec(read('liquid-noir/sw.js'))[1];
  for (const [, file] of list.matchAll(/'([^'?]+)(?:\?v=)?'/g)) assert.ok(existsSync(join(ROOT, 'liquid-noir', file)), file);
});

test('the sitemap, and the picture and address of each shared page, lead somewhere', () => {
  const found = address => { assert.ok(address.startsWith(SITE), address); assert.ok(existsSync(join(ROOT, address.slice(SITE.length), address.endsWith('/') ? 'index.html' : '')), address); };
  const listed = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.equal(listed.length, 7);
  listed.forEach(found);
  for (const page of PAGES) for (const [, address] of read(page).matchAll(/(?:property="og:(?:image|url)" content|rel="canonical" href)="([^"]+)"/g)) found(address);
  assert.ok(read('robots.txt').includes(`Sitemap: ${SITE}sitemap.xml`));
});

test('the pages with private details stay out of search engines', () => {
  for (const page of ['account/index.html', 'admin/index.html']) assert.match(read(page), /<meta name="robots" content="noindex/);
});

test('no key and no private file is in the repository', () => {
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
  assert.deepEqual(files.filter(f => /(^|\/)\.env|\.(csv|xlsx?|pdf|docx?)$/i.test(f)), []);
  for (const file of files.filter(f => /\.(m?js|json|html|css|md|sql|ya?ml|txt|webmanifest)$/.test(f) && existsSync(join(ROOT, f)))) {
    assert.doesNotMatch(read(file), /rzp_(live|test)_[A-Za-z0-9]{14}|sb_secret_[A-Za-z0-9_-]{20}|GOCSPX-[A-Za-z0-9_-]{20}|eyJ[A-Za-z0-9_-]{10,}\.eyJ/, file);
  }
});

test('every file that a page loads is there', () => {
  for (const page of PAGES) for (const [, address] of read(page).matchAll(/\s(?:src|href|poster)="([^"#?:]+)[^":]*"/g)) {
    if (address.startsWith('/api/')) continue;
    const file = join(ROOT, address.startsWith('/') ? '' : dirname(page), address);
    assert.ok(existsSync(address.endsWith('/') ? join(file, 'index.html') : file), address + ' in ' + page);
  }
});

test('every script can be read', () => {
  for (const file of execFileSync('git', ['ls-files', '-z', '*.js', '*.mjs'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean)) execFileSync(process.execPath, ['--check', join(ROOT, file)], { stdio: 'pipe' });
});
