// When an order can be expected, worked out the same way for the page and for the server. Days are India's, as '2027-01-02'.
import { prebookOf } from './catalog.js';
import { STORE } from './config.js';

const DAY = 864e5, dayOf = at => new Date(at + 5.5 * 36e5).toISOString().slice(0, 10);

// → { from, to }. at is when it is ordered; pre is the pre-booking it was made under, if any.
export function expected(at = Date.now(), pre = null) {
  const { packing, transit: [soonest, latest] } = STORE.delivery, sent = pre ? Math.max(at, Date.parse(pre.closes)) : at + packing * DAY;
  return { from: dayOf(sent + soonest * DAY), to: dayOf(sent + latest * DAY) };
}
export const expectedFor = p => expected(Date.now(), prebookOf(p));

// "2 to 6 January", "30 December to 3 January", "4 January". Nothing if there is no date.
export function dayRange(when) {
  if (!when || !when.from) return '';
  const say = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const { from, to = from } = when;
  return !to || to === from ? say(from) : (from.slice(0, 7) === to.slice(0, 7) ? String(+from.slice(8)) : say(from)) + ' to ' + say(to);
}
