// The shop's emails: one when an order is confirmed, one when it has been delivered. They go out from the shop's own mailbox, through its
// mail server (SMTP), with no packages. The top half of this file sends an email, the bottom half writes the two.
//
// Environment variables, never in a file that is committed:
//   MAIL_ADDRESS     the address the emails come from
//   MAIL_PASSWORD    secret. For Gmail this is an app password: Gmail refuses the ordinary one
//   MAIL_REPLY_TO    where replies go, if not to MAIL_ADDRESS
//   MAIL_HOST        the mail server, if it isn't Gmail's (smtp.gmail.com)
//   MAIL_PORT        465 if left out. There, everything is encrypted from the start; on any other port (587), encryption is switched on first
//   MAIL_USER        the name to sign in with, if it isn't the address
import { randomUUID } from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';
import { domainToASCII } from 'node:url';
import { dayRange } from '../../liquid-noir/assets/js/store/delivery.js';
import { formatMoney } from '../../liquid-noir/assets/js/store/money.js';

const LIMIT = 12e3;     // for all of it, in milliseconds

// These errors end up in the host's logs, so they say what went wrong and never who it was about. That rules out the mail server's own words:
// they often repeat the address. code is the number it answered with, if it did. unsure means that the email may have gone out all the same.
class MailError extends Error {
  constructor(message, code, unsure = false) { super(message); this.code = code; this.unsure = unsure; }
}

// An email address the way it may be put in a command and a header, or '' if it can't be. It holds no space, line break or bracket, so
// nothing can be added to either. Invisible letters, which come along when an address is copied from a chat, are left out.
function addressOf(v) {
  const [, who, where] = /^([\w.!#$%&'*+/=?^`{|}~-]{1,64})@([^\s@/?#:%\\]{1,200})$/.exec(String(v ?? '').replace(/\p{Cf}/gu, '').trim()) || [], domain = who ? domainToASCII(where) : '';
  return /^[a-z\d-]+(\.[a-z\d-]+)+$/.test(domain) ? who + '@' + domain : '';
}

function settings() {
  const get = name => (process.env['MAIL_' + name] || '').trim(), from = addressOf(get('ADDRESS')), typed = get('PASSWORD'), bare = typed.replace(/\s/g, ''), port = +get('PORT');
  // An app password is 16 letters. Gmail shows them in groups of four, and the spaces get copied too.
  const password = /^[a-z]{16}$/i.test(bare) ? bare : typed;
  return from && password ? { from, password, user: get('USER') || from, host: get('HOST') || 'smtp.gmail.com', port: Number.isInteger(port) && port > 0 && port < 65536 ? port : 465, replyTo: addressOf(get('REPLY_TO')) } : null;
}
export const mailOn = () => !!settings();

// Resolves once the mail server has accepted the message. to is an address, or { name, address }.
export async function sendMail({ to, subject, text, html }) {
  const mine = settings(), { name, address: its } = to && to.address ? to : { address: to }, address = addressOf(its);
  if (!mine) throw new MailError('Emails are not set up: MAIL_ADDRESS or MAIL_PASSWORD is missing or wrong');
  if (!address) throw new MailError('Not sent: the customer’s email address is not one that a mail server takes');
  await deliver(mine, address, compose(mine, address, name, { subject, text, html }));
}

// ---------- The message ----------
const base64 = text => Buffer.from(text).toString('base64');
// One line, with no invisible letters that could turn the text around them back to front
const tidy = v => String(v ?? '').toWellFormed().replace(/[\0-\x1f\x7f-\x9f\u2028\u2029\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim();

// Text for a header (RFC 2047). Short plain English can stay as it is. Anything else is cut into encoded pieces of whole characters, one to
// a line, as neither a piece nor a line may be longer than about 75.
function headerText(text) {
  const t = tidy(text), pieces = [''];
  if (/^[ -~]{0,60}$/.test(t) && !t.includes('=?')) return t;
  for (const letter of t) {
    if (Buffer.byteLength(pieces.at(-1) + letter) > 39) pieces.push('');
    pieces[pieces.length - 1] += letter;
  }
  return pieces.map(p => `=?UTF-8?B?${base64(p)}?=`).join('\r\n ');
}
const nameFor = name => { const t = headerText(name); return t.startsWith('=?') ? t : '"' + t.replace(/["\\]/g, '\\$&') + '"'; };

function compose({ from, replyTo }, to, name, { subject, text, html }) {
  const edge = 'glyce-' + randomUUID();
  // In base64 no line is too long, starts with a dot or looks like the edge between the parts
  const part = (type, body) => ['--' + edge, `Content-Type: text/${type}; charset=utf-8`, 'Content-Transfer-Encoding: base64', '', base64(body.replace(/\r?\n/g, '\r\n')).replace(/.{76}(?=.)/g, '$&\r\n'), ''];
  return [
    'Date: ' + new Date().toUTCString().replace('GMT', '+0000'),
    `From: GLYCE <${from}>`,
    ...(replyTo ? ['Reply-To: ' + replyTo] : []),
    'To: ' + (tidy(name) ? `${nameFor(name)}\r\n <${to}>` : to),
    'Subject: ' + headerText(subject),
    `Message-ID: <${randomUUID()}@${from.split('@')[1]}>`,
    'Auto-Submitted: auto-generated',      // so that nobody's holiday reply comes back
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative;\r\n boundary="${edge}"`,
    '',
    ...part('plain', text), ...part('html', html),   // the best one comes last
    `--${edge}--`,
  ].join('\r\n');
}

// ---------- The mail server ----------
const HINTS = { 530: ' (it wants encryption or a password first)', 534: ' (Gmail needs an app password here, not the ordinary one)', 535: ' (is MAIL_PASSWORD right? Gmail needs an app password)', 550: ' (no such mailbox, or it won’t take this email)' };

// One conversation: the server says hello, then answers each command before the next one is sent. Everything here waits for whichever comes
// first, the answer or the end of it: a lost connection, or the time limit.
async function deliver({ from, user, password, host, port }, to, letter) {
  const direct = port === 465, sockets = [], replies = [];
  // The certificate is checked whatever the host's settings say
  const checked = { host, servername: net.isIP(host) ? '' : host, rejectUnauthorized: true };
  let step = 'connecting', socket, rest = '', lines = [], wake = () => {}, fail;
  const lost = new Promise((_, no) => { fail = message => no(new MailError(message)); });
  lost.catch(() => { /* it is only for whoever is waiting */ });
  const first = happens => Promise.race([lost, new Promise(happens)]);
  const timer = setTimeout(() => fail(`it took longer than ${LIMIT / 1000} seconds`), LIMIT);

  // A reply is one line, "250 text", or several, where all but the last are "250-text". They come in pieces, or many at a time.
  const listen = s => {
    sockets.push(socket = s);
    s.setEncoding('latin1').on('data', d => {
      const whole = (rest + d).split('\n'); rest = whole.pop();
      for (const line of whole) {
        const [, code, more, text] = /^(\d{3})([ -]?)(.*)/.exec(line) || [];
        if (!code) return fail('the server does not speak like a mail server');
        lines.push(text);
        if (more !== '-') { replies.push({ code: +code, lines }); lines = []; }
      }
      if (rest.length > 4096 || lines.length > 100) return fail('the server does not stop talking');
      wake();
    });
    s.on('error', e => fail(`the connection failed, ${e.code || e.name}`)).on('close', () => fail('the server hung up'));
  };
  const hear = async (...good) => {
    while (!replies.length) await first(done => { wake = done; });
    const { code, lines: its } = replies.shift();
    if (!good.includes(code)) throw new MailError(`the server answered ${[code, ...(/^\d\.\d{1,3}\.\d{1,3}\b/.exec(its[0]) || [])].join(' ')}${HINTS[code] || ''}`, code);
    return its;
  };
  const say = (line, ...good) => { socket.write(line + '\r\n'); return hear(...good); };
  // Says who we are, and gives a function that says whether the server can do something, and how ("PLAIN LOGIN")
  const hello = async () => {
    const offers = (await say('EHLO [127.0.0.1]', 250)).slice(1);
    return name => { const o = offers.find(l => l.toUpperCase().split(/[ =]/)[0] === name); return o && o.slice(name.length).toUpperCase() + ' '; };
  };

  try {
    listen(direct ? tls.connect({ ...checked, port }) : net.connect({ host, port }));
    await first(done => socket.once('connect', done));
    if (direct) { step = 'starting encryption'; await first(done => socket.once('secureConnect', done)); }
    step = 'saying hello';
    await hear(220);
    let can = await hello();
    if (!direct) {
      step = 'starting encryption';
      if (!can('STARTTLS')) throw new MailError('the server offers none, so nothing was sent');
      await say('STARTTLS', 220);
      // Whatever came along with that answer wasn't encrypted, so anyone on the way may have written it
      if (replies.length || lines.length || rest) throw new MailError('the server said more than it should');
      socket.removeAllListeners('data');
      listen(tls.connect({ ...checked, socket }));
      await first(done => socket.once('secureConnect', done));
      can = await hello();
    }

    step = 'signing in';
    const ways = can('AUTH') || '';
    if (ways.includes('PLAIN ')) await say('AUTH PLAIN ' + base64(`\0${user}\0${password}`), 235);
    else if (ways.includes('LOGIN ')) { await say('AUTH LOGIN', 334); await say(base64(user), 334); await say(base64(password), 235); }
    else throw new MailError('the server offers no way that this shop knows');

    step = 'giving the sender';
    await say(`MAIL FROM:<${from}>`, 250);
    step = 'giving the recipient';
    await say(`RCPT TO:<${to}>`, 250, 251);
    step = 'handing over the message';
    await say('DATA', 354);
    step = 'waiting for the message to be accepted';
    await say(letter.replace(/^\./gm, '..') + '\r\n.', 250);
  } catch (e) {
    for (const s of sockets) s.destroy();
    const unsure = step.startsWith('waiting') && !e.code;
    throw new MailError(`Not sent, ${step}: ${e instanceof MailError ? e.message : e.code || e.name}${unsure ? '. It may have gone out all the same' : ''}`, e instanceof MailError ? e.code : undefined, unsure);
  } finally { clearTimeout(timer); }
  // It has been accepted, so nobody waits for the goodbye
  socket.end('QUIT\r\n');
  setTimeout(() => { for (const s of sockets) s.destroy(); }, 1000).unref();
}

// ---------- What the emails say ----------
// Each is written once, as a list of what is in it, and turned into both a page and plain text, so the two always say the same.
// order is what the customer's own page gets (toOrder in db.mjs).
const SITE = 'https://www.glyceperipherals.in', ACCOUNT = SITE + '/account/', POLICY = ['Replacement policy', SITE + '/replacement-policy/'];
const PAID_BY = { upi: 'UPI', card: 'card', netbanking: 'net banking', wallet: 'wallet', emi: 'EMI', paylater: 'pay later' };
const greet = (word, order) => { const [name] = tidy(order.deliverTo.name).split(' '); return (name ? word + ' ' + name : word.replace(',', '')) + '. '; };
const about = order => ({
  test: order.test && 'This is a test order: no money has moved and nothing will be sent.',
  id: order.id, date: new Date(order.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }),
});
const bought = order => ({ title: 'What you ordered', items: order.items.map(i => ({ text: tidy(i.text), qty: i.qty })) });
const subject = (order, text) => (order.test ? '[Test] ' : '') + text + ': ' + order.id;

export function confirmationMail(order) {
  const { total, discount = 0, dispatchBy, deliverTo: to } = order, cash = order.paymentMethod === 'cod', pre = order.preorder && !cash;
  // The email may go out late. If the owner has marked the order as paid in full by then, nothing is owed, whatever the amounts still say.
  const settled = !cash && ['confirmed', 'dispatched', 'delivered'].includes(order.status), paid = settled ? total : order.paid, left = settled ? 0 : order.balance;
  const phone = /^\d{10}$/.test(to.phone) ? `+91 ${to.phone.slice(0, 5)} ${to.phone.slice(5)}` : tidy(to.phone), days = dayRange(order.expected);
  const news = cash ? { line: 'Order placed', words: `We’ve got your order. You pay ${formatMoney(left)} in cash when it arrives.` }
    : !pre ? { line: 'Order confirmed', words: 'We’ve got your order, and it’s paid in full.' }
    : left ? { line: 'You’re pre-booked', words: `We’ve got your pre-order and your ${formatMoney(paid)}. Before we dispatch it, we’ll send you a payment link for the remaining ${formatMoney(left)}.` }
    : { line: 'You’re pre-booked', words: 'We’ve got your pre-order, and there’s nothing left to pay.' };
  return write({
    ...about(order), subject: subject(order, news.line),
    peek: (cash ? `${formatMoney(left)} to pay in cash.` : `${formatMoney(paid)} paid${left ? `, ${formatMoney(left)} still to pay` : ''}.`) + (days ? ` Estimated delivery ${days}.` : ''),
    line: news.line, words: [greet('Thank you,', order) + news.words], act: ['See your order', ACCOUNT],
    parts: [
      bought(order),
      { title: 'Payment', rows: [
        ...(discount > 0 ? [['Price', formatMoney(total + discount)], ['Coupon ' + tidy(order.coupon), '−' + formatMoney(discount)]] : []),
        ['Total', formatMoney(total)],
        ...(paid > 0 ? [[left ? 'Paid now' : 'Paid', formatMoney(paid), PAID_BY[order.paymentMethod] && 'by ' + PAID_BY[order.paymentMethod]]] : []),
        ...(left > 0 ? [[cash ? 'To pay in cash' : 'Still to pay', formatMoney(left), cash ? 'when it arrives' : 'by payment link']] : []),
      ] },
      { title: 'Delivery', rows: [...(dispatchBy ? [['Dispatched by', tidy(dispatchBy)]] : []), ...(days ? [['Estimated delivery', days]] : [])], words: days && 'The delivery date is an estimate, and it may change.' },
      { title: 'Delivery address', lines: [to.name, to.address, [to.city, [to.state, to.pin].filter(Boolean).join(' ')].filter(Boolean).join(', '), phone].map(tidy) },
      { title: 'Film the unboxing', words: 'When your parcel arrives, film yourself opening it. If the mousepad was damaged on the way, send us the video and clear photos within 24 hours of delivery. Once we’ve verified your claim, we’ll arrange a replacement.', link: POLICY },
    ],
  });
}

export function deliveredMail(order) {
  return write({
    ...about(order), subject: subject(order, 'Delivered'), peek: 'Damaged on the way? Tell us within 24 hours of delivery.',
    line: 'Delivered', words: [greet('Hello', order) + 'Our records say that your order has arrived. Enjoy the glide.', 'If it hasn’t reached you, reply to this email.'],
    act: ['Rate your order', ACCOUNT + '?rate=' + encodeURIComponent(order.id)],
    parts: [
      { title: 'Damaged on the way?', words: 'Tell us within 24 hours of delivery. Reply to this email with your unboxing video, and clear photos of the damaged mousepad and its packaging. We need the video to approve a claim.', link: POLICY },
      { title: 'Looking after it', words: 'Wipe it only with the microfibre cloth in the box, without soap, oil or any cleaning liquid.' },
      bought(order),
    ],
  });
}

const ABOUT = 'Glass mousepads, made in India.', WHY = 'You’re getting this email because you ordered from GLYCE. If something isn’t right, just reply.';
function write(m) {
  // A part with nothing in it is left out, title and all
  m.parts = m.parts.map(p => ({ ...p, lines: (p.lines || []).filter(Boolean) })).filter(p => p.words || p.lines.length || (p.rows || p.items || []).length);
  return { subject: m.subject, text: plain(m), html: page(m) };
}

const plain = m => [
  'GLYCE', m.test, m.line, ...m.words, `${m.act[0]}: ${m.act[1]}`, `Order ${m.id}\n${m.date}`,
  ...m.parts.map(p => [p.title.toUpperCase(), ...(p.items || []).map(i => `${i.qty} × ${i.text}`), ...(p.rows || []).map(([name, value, note]) => `${name}: ${value}${note ? ' ' + note : ''}`), ...p.lines, p.words, p.link && p.link.join(': ')].filter(Boolean).join('\n')),
  `GLYCE. ${ABOUT}\n${SITE}/\n${WHY}`,
].filter(Boolean).join('\n\n') + '\n';

// ---------- How they look ----------
// The site's colours and thin capitals, the way mail programs understand them: tables, the style on every element, and nothing loaded from
// anywhere, so its fonts are out. Each cell has its own background, twice, next to the colour of its text: a program that drops one, or turns
// the colours around for dark mode, treats the two alike and the text stays readable. <style> only adds to it, as some programs leave it out.
const BLACK = '#000000', TILE = '#0a0a0a', WHITE = '#f4f4f2', SOFT = '#cfcfcf', GREY = '#8a8a8a', HAIR = '#2c2c2c';
const FONT = 'font-family:\'Segoe UI\',\'Helvetica Neue\',Helvetica,Arial,sans-serif;mso-line-height-rule:exactly;';
const LABEL = FONT + `font-size:12px;line-height:18px;font-weight:400;letter-spacing:2px;text-transform:uppercase;color:${GREY};`, WORDS = FONT + `font-size:15px;line-height:24px;color:${SOFT};`;
const BREAK = 'word-break:break-word;overflow-wrap:anywhere;';     // for what the customer typed: one long word must not push the page wide
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const table = (rows, style = '', more = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${more} style="width:100%;border-collapse:separate;border-spacing:0;${style}">${rows}</table>`;
const cell = (inside, style = '', color = TILE, more = '') => `<td bgcolor="${color}"${more} style="background-color:${color};color:${color === WHITE ? BLACK : WHITE};${style}">${inside}</td>`;
const words = (text, style = '', cls = '') => `<p${cls && ` class="${cls}"`} style="margin:0;${WORDS}${BREAK}${style}">${text}</p>`;
const link = ([text, to]) => `<a href="${esc(to)}" style="color:${WHITE};text-decoration:underline;">${text}</a>`;

function page(m) {
  const part = p => `<tr>${cell([
    `<h2 style="margin:0 0 10px;${LABEL}">${p.title}</h2>`,
    ...(p.items || []).map((i, n) => { const [thing, ...kind] = i.text.split(', '); return words(`<strong style="font-size:16px;font-weight:400;color:${WHITE};">${esc(thing)}</strong>${kind.length ? '<br>' + esc(kind.join(', ')) : ''}<br><span style="color:${GREY};">Quantity ${+i.qty}</span>`, n ? 'margin-top:14px;' : ''); }),
    p.rows && p.rows.length ? table(p.rows.map(([name, value, note], n) => { const line = `padding:9px 0;${n ? `border-top:1px solid ${HAIR};` : ''}`; return `<tr>${cell(esc(name), WORDS + BREAK + line + 'padding-right:16px;', TILE, ' valign="top"')}${cell(`${esc(value).replace(/(\d) (?=[A-Z])/g, '$1&nbsp;')}${note ? `<div style="${WORDS}font-size:13px;line-height:18px;color:${GREY};">${esc(note)}</div>` : ''}`, WORDS + line + `color:${WHITE};text-align:right;`, TILE, ' valign="top" align="right"')}</tr>`; }).join('')) : '',
    p.lines.length ? words(p.lines.map((l, n) => (n ? esc(l) : `<span style="color:${WHITE};">${esc(l)}</span>`)).join('<br>')) : '',
    p.words ? words(esc(p.words), p.rows ? `margin-top:8px;font-size:13px;line-height:20px;color:${GREY};` : '') : '',
    p.link ? words(link(p.link), 'margin-top:8px;') : '',
  ].join(''), `padding:24px 28px 26px;border-top:1px solid ${HAIR};`, TILE, ' class="in"')}</tr>`;

  return `<!DOCTYPE html>
<html lang="en" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no, url=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(m.subject)}</title>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<style>
:root{color-scheme:light dark}
@media (max-width:480px){.out{padding:24px 10px 32px!important}.in{padding-left:20px!important;padding-right:20px!important}.line{font-size:24px!important;line-height:32px!important}.half{display:block!important;width:auto!important;text-align:left!important}}
</style>
<style>
/* Mail programs make links of numbers, dates and addresses, in a blue that can't be read here */
a[x-apple-data-detectors],u+.all a,#MessageViewBody a{color:inherit!important}
</style>
</head>
<body class="all" style="margin:0;padding:0;background-color:${BLACK};color:${WHITE};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${BLACK};">${esc(m.peek)}${'&#847;&zwnj;&nbsp;'.repeat(60)}</div>
${table(`<tr>${cell(`
<!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
${table(`<tr>${cell(`<a href="${SITE}/" style="${FONT}font-size:16px;line-height:24px;font-weight:600;letter-spacing:8px;color:${WHITE};text-decoration:none;">GLYCE</a>`, 'padding:0 0 22px;', BLACK)}</tr>
<tr>${cell(table([
    m.test ? `<tr>${cell(words(esc(m.test), `color:${WHITE};`), `padding:16px 28px;border-bottom:1px solid ${HAIR};`, TILE, ' class="in"')}</tr>` : '',
    `<tr>${cell(table(`<tr>${cell(`Order <strong style="font-weight:600;letter-spacing:1px;text-transform:none;color:${WHITE};white-space:nowrap;">${esc(m.id)}</strong>`, LABEL, TILE, ' class="half" valign="top"')}${cell(m.date, LABEL + 'text-align:right;', TILE, ' class="half" valign="top" align="right"')}</tr>`), 'padding:16px 28px 14px;', TILE, ' class="in"')}</tr>`,
    `<tr>${cell(`<h1 class="line" style="margin:0 0 14px;${FONT}font-size:30px;line-height:38px;font-weight:300;letter-spacing:2px;text-transform:uppercase;color:${WHITE};">${m.line}</h1>${m.words.map((w, n) => words(esc(w), n ? 'margin-top:10px;' : '')).join('')}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:24px;"><tr>${cell(`<a href="${esc(m.act[1])}" style="display:inline-block;padding:15px 24px;${FONT}font-size:13px;line-height:18px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:${BLACK};text-decoration:none;">${m.act[0]}</a>`, 'mso-padding-alt:15px 24px;', WHITE)}</tr></table>`, `padding:30px 28px 34px;border-top:1px solid ${HAIR};`, TILE, ' class="in"')}</tr>`,
    ...m.parts.map(part),
  ].join('\n'), `border:1px solid ${HAIR};table-layout:fixed;`), '', BLACK)}</tr>
<tr>${cell(words(`${ABOUT} <a href="${SITE}/" style="color:${GREY};text-decoration:underline;">glyceperipherals.in</a>`, `font-size:13px;line-height:20px;color:${GREY};`) + words(WHY, `margin-top:6px;font-size:13px;line-height:20px;color:${GREY};`), 'padding:22px 0 0;', BLACK)}</tr>`, 'max-width:600px;margin:0 auto;table-layout:fixed;', ' align="center"')}
<!--[if mso]></td></tr></table><![endif]-->
`, 'padding:32px 16px 40px;', BLACK, ' class="out" align="center"')}</tr>`, 'table-layout:fixed;', ` bgcolor="${BLACK}"`)}
</body>
</html>
`;
}
