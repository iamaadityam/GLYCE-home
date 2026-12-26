// GET /api/cron/sync: bring the database up to date with Razorpay. Vercel asks for it once a day (vercel.json).
import { same } from '../_lib/auth.mjs';
import { databaseOn } from '../_lib/db.mjs';
import { answer, ShopError, syncOrders } from '../_lib/shop.mjs';

let running = null, quietUntil = 0;
export const GET = answer(async request => {
  const secret = (process.env.CRON_SECRET || '').trim();
  if (secret && !same(request.headers.get('authorization'), 'Bearer ' + secret)) throw new ShopError(401, 'This address is not for visitors.');
  // Without a secret anyone can ask, so it works once an hour at most, or after a minute if it went wrong
  if (!databaseOn() || (!secret && !running && Date.now() < quietUntil)) return { ok: true };
  running ??= syncOrders().then(() => { quietUntil = Date.now() + 36e5; }, e => { quietUntil = Date.now() + 6e4; throw e; }).finally(() => { running = null; });
  await running;
  return { ok: true };
});
