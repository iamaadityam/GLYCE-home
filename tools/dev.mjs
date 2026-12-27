// The whole site on this computer, with its server side: node tools/dev.mjs [port], then http://localhost:8766
// Reads the keys (Razorpay's, the database's, Google's) from .env.local at the top of the repository, which git ignores:
// liquid-noir/docs/PAYMENTS.md and docs/ORDERS.md say which.
// It answers this computer only, and never hands out a file or folder whose name starts with a dot.
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';
import { loginOn } from '../api/_lib/auth.mjs';
import { databaseOn } from '../api/_lib/db.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), PORT = +(process.argv[2] || process.env.PORT || 8766);
const ENV = join(ROOT, '.env.local');
// Read again for every order, so a key pasted in while this is running works at once
const readKeys = () => { if (existsSync(ENV)) for (const [k, v] of Object.entries(parseEnv(readFileSync(ENV, 'utf8')))) if (v) process.env[k] = v; };
readKeys();
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.xml': 'application/xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
// What vercel.json sends with every answer, so that this computer behaves like the live site
const ALWAYS = Object.fromEntries(JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8')).headers.filter(h => h.source === '/(.*)').flatMap(h => h.headers.map(x => [x.key, x.value])));
const isFile = async p => { try { return (await stat(p)).isFile(); } catch { return false; } };

createServer(async (req, res) => {
  const send = (status, headers, body) => { res.writeHead(status, { ...ALWAYS, 'Cache-Control': 'no-cache', ...headers }); res.end(body); };
  try {
    const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost')), path = decodeURIComponent(url.pathname);
    if (path.includes('\0') || /(^|[\\/])\.|~\d/.test(path)) return send(404, {}, 'Not found');

    // The functions in api/, at the two addresses vercel.json gives them
    const fn = path.match(/^(?:\/liquid-noir)?\/api\/([a-z/]+)$/);
    if (fn) {
      const file = [join(ROOT, 'api', fn[1] + '.mjs'), join(ROOT, 'api', fn[1], 'index.mjs')].find(existsSync);
      const handler = file && (await import(pathToFileURL(file)))[req.method];
      if (!handler) return send(file ? 405 : 404, {}, '');
      readKeys();
      const chunks = []; for await (const c of req) chunks.push(c);
      const out = await handler(new Request(url, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }));
      // Each cookie needs a header of its own
      const headers = { ...ALWAYS, 'cache-control': 'no-cache', ...Object.fromEntries(out.headers) }, cookies = out.headers.getSetCookie();
      if (cookies.length) headers['set-cookie'] = cookies;
      res.writeHead(out.status, headers);
      return res.end(Buffer.from(await out.arrayBuffer()));
    }

    let file = join(ROOT, path);
    if (file !== ROOT && !file.startsWith(ROOT + sep)) return send(404, {}, 'Not found');
    if (!path.endsWith('/') && await isFile(join(file, 'index.html'))) return send(308, { Location: path + '/' + url.search }, '');
    if (path.endsWith('/')) file = join(file, 'index.html');
    const found = await isFile(file) && !/^[\\/]+(tools|tests|api|db|docs|liquid-noir[\\/]+docs)[\\/]/i.test(path);   // the live site doesn't have these either
    const type = { 'Content-Type': found ? TYPES[extname(file)] || 'application/octet-stream' : TYPES['.html'], 'Accept-Ranges': 'bytes' }, body = await readFile(found ? file : join(ROOT, '404.html'));
    // Browsers ask for films in parts, and can only start them over if they get them
    const part = found && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    if (!part) return send(found ? 200 : 404, type, body);
    const from = +part[1], to = Math.min(part[2] ? +part[2] : Infinity, body.length - 1);
    if (from > to) return send(416, { 'Content-Range': `bytes */${body.length}` }, '');
    send(206, { ...type, 'Content-Range': `bytes ${from}-${to}/${body.length}` }, body.subarray(from, to + 1));
  } catch (e) {
    console.error(e);
    send(500, {}, 'Something broke; see the terminal.');
  }
}).listen(PORT, 'localhost', () => {
  const id = process.env.RAZORPAY_KEY_ID || '';
  console.log(`http://localhost:${PORT}  ·  Razorpay: ${id.startsWith('rzp_live_') ? 'LIVE KEYS, real money' : id ? 'test keys' : 'no keys yet, so orders are refused (docs/PAYMENTS.md)'}  ·  Database: ${databaseOn() ? 'on' : 'off'}  ·  Google sign-in: ${loginOn() ? 'on' : 'off'}`);
});
