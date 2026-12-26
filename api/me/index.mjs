// GET /api/me: can people sign in, who is signed in here, and what they filled in last time
import { answer, me } from '../_lib/shop.mjs';
export const GET = answer(me);
