// Signing in with Google, and the cookie that says who is signed in. There are no passwords, and nobody signs in any other way.
//
// Environment variables, never in a file that is committed:
//   GOOGLE_CLIENT_ID       public
//   GOOGLE_CLIENT_SECRET   secret. The key our cookies are signed with is made from it, so changing it signs everyone out
import { createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { claimOrders, databaseOn, isId, saveCustomer } from './db.mjs';

const google = () => ({ id: (process.env.GOOGLE_CLIENT_ID || '').trim(), secret: (process.env.GOOGLE_CLIENT_SECRET || '').trim() });
export const loginOn = () => databaseOn() && !!google().id && !!google().secret;

const sha256 = text => createHash('sha256').update(text).digest();
// Takes the same time however much of it is right, so a secret can't be guessed letter by letter
export const same = (a, b) => typeof a === 'string' && typeof b === 'string' && timingSafeEqual(sha256(a), sha256(b));

// ---------- Cookies ----------
// Each holds some JSON and a signature. The browser can read neither from a script nor change it. The name is part of the key, so one
// can't stand in for the other.
const SESSION = 'glyce_session', STARTED = 'glyce_signin', DAY = 86400;
const signature = (name, text) => createHmac('sha256', Buffer.from(hkdfSync('sha256', google().secret, '', 'glyce cookie ' + name, 32))).update(text).digest('base64url');

function cookie(name, value, seconds, site) {
  const path = name === STARTED ? '/api/auth' : '/', secure = site && site.startsWith('http://') ? '' : '; Secure';
  return `${name}=${value}; Path=${path}; Max-Age=${seconds}; HttpOnly; SameSite=Lax${secure}`;
}
function seal(name, data, seconds, site) {
  const text = Buffer.from(JSON.stringify({ ...data, until: Date.now() + seconds * 1000 })).toString('base64url');
  return cookie(name, text + '.' + signature(name, text), seconds, site);
}
const clear = (name, site) => cookie(name, '', 0, site);
function open(name, request) {
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const [key, text, sign] = part.trim().split(/[=.]/);
    if (key !== name || !text || !sign || !same(sign, signature(name, text))) continue;
    try { const data = JSON.parse(Buffer.from(text, 'base64url')); if (data.until > Date.now()) return data; } catch { /* not ours */ }
  }
  return null;
}

// Who is signed in: { id, name, email }, or null
export function visitor(request) {
  const who = loginOn() ? open(SESSION, request) : null;
  return who && isId(who.id) ? { id: who.id, name: who.name, email: who.email } : null;
}

// ---------- Addresses ----------
// Where this site is being visited. The host comes with the request, so only our own names count: Google sends people back to this address.
export function siteOf(request) {
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '').toLowerCase();
  if (/^localhost(:\d{1,5})?$/.test(host)) return 'http://' + host;
  return /^((www\.)?glyceperipherals\.in|([a-z0-9-]+\.)+vercel\.app)$/.test(host) ? 'https://' + host : null;
}

// Where to go afterwards: a path on this site. Whatever a browser could take for another site's address becomes the orders page.
const HOME = '/account/', pathOf = u => u.pathname + u.search + u.hash;
function safePath(next) {
  if (!next || !/^\/[^\\\x00-\x1f\x7f]*$/.test(next) || next.startsWith('//') || !URL.canParse(next, 'http://site')) return HOME;
  const u = new URL(next, 'http://site');
  if (u.searchParams.has('signin')) u.searchParams.delete('signin');      // what became of an earlier try
  return u.host === 'site' && !pathOf(u).startsWith('//') && pathOf(u).length <= 1000 ? pathOf(u) : HOME;
}
function withResult(path, result) {
  const u = new URL(path, 'http://site');
  u.search += (u.search ? '&' : '?') + 'signin=' + result;
  return pathOf(u);
}
function go(to, ...cookies) {
  const headers = new Headers({ Location: to, 'Cache-Control': 'no-store' });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers });
}

// ---------- Google ----------
const code = () => randomBytes(32).toString('base64url'), CALLBACK = '/api/auth/callback';

// GET /api/auth/google: remembers what was asked in a cookie, and sends the visitor to Google
export function startSignIn(request) {
  const next = safePath(new URL(request.url, 'http://site').searchParams.get('next')), site = siteOf(request);
  if (!loginOn()) return go(withResult(next, 'off'));
  if (!site) return go(withResult(next, 'failed'));
  const state = code(), nonce = code(), verifier = code();
  const ask = new URLSearchParams({
    client_id: google().id, response_type: 'code', redirect_uri: site + CALLBACK, scope: 'openid email profile', state, nonce,
    code_challenge: sha256(verifier).toString('base64url'), code_challenge_method: 'S256', prompt: 'select_account',
  });
  return go('https://accounts.google.com/o/oauth2/v2/auth?' + String(ask).replaceAll('+', '%20'), seal(STARTED, { state, nonce, verifier, next }, 600, site));
}

// Trades the code for who it is. The answer comes straight from Google over https, so its signature needs no checking (Google says so);
// what it says does. Errors here must not hold anything about the person: they are logged.
async function askGoogle(answer, { verifier, nonce }, site) {
  const { id, secret } = google(); let res, data, who;
  try {
    res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({ code: answer, client_id: id, client_secret: secret, redirect_uri: site + CALLBACK, grant_type: 'authorization_code', code_verifier: verifier }),
      signal: AbortSignal.timeout(8000),
    });
    data = await res.json();
  } catch (e) { throw new Error('Google did not answer: ' + e.name); }
  if (!res.ok || !data) throw new Error(`Google refused: ${res.status} ${/^[a-z_]{1,40}$/.exec((data && data.error) || '') || ''}`);
  try { who = JSON.parse(Buffer.from(data.id_token.split('.')[1], 'base64url')); } catch { throw new Error('Google sent no readable ID token'); }
  const wrong = !who || typeof who !== 'object' ? 'token' : !['https://accounts.google.com', 'accounts.google.com'].includes(who.iss) ? 'iss' : who.aud !== id ? 'aud' : !(who.exp * 1000 > Date.now()) ? 'exp'
    : !same(who.nonce, nonce) ? 'nonce' : typeof who.sub !== 'string' || !who.sub ? 'sub' : typeof who.email !== 'string' || !who.email.includes('@') ? 'email' : who.email_verified !== true ? 'email_verified' : '';
  if (wrong) throw new Error('The ID token is not right: ' + wrong);
  return { googleId: who.sub, email: who.email.trim().toLowerCase(), name: typeof who.name === 'string' ? Array.from(who.name).slice(0, 100).join('') : '' };
}

// GET /api/auth/callback: Google sends the visitor back here
export async function finishSignIn(request) {
  const q = new URL(request.url, 'http://site').searchParams, site = siteOf(request), started = loginOn() && site ? open(STARTED, request) : null, next = started ? started.next : HOME;
  const back = result => go(withResult(next, result), clear(STARTED, site));
  if (!loginOn()) return back('off');
  try {
    // Only the browser that asked to sign in has the cookie with the same state
    if (!started || !same(q.get('state'), started.state)) throw new Error('not started here, or too long ago');
    if (q.get('error') === 'access_denied') return back('cancelled');
    if (!q.get('code')) throw new Error('Google sent no code');
    const who = await askGoogle(q.get('code'), started, site), { id, name } = await saveCustomer(who);
    await claimOrders(id, who.email).catch(e => console.error(e.message));   // tried again when they open their orders
    return go(next, clear(STARTED, site), seal(SESSION, { id, name, email: who.email }, 60 * DAY, site));
  } catch (e) {
    console.error('Sign-in failed:', e.message);
    return back('failed');
  }
}

export const signOut = request => clear(SESSION, siteOf(request));
