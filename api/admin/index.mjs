// GET /api/admin: everything the owner's page shows. POST: what it can change. Only for the owner (owner.mjs)
import { adminDo, adminHome } from '../_lib/owner.mjs';
import { answer, endpoint } from '../_lib/shop.mjs';
export const GET = answer(adminHome);
export const POST = endpoint(adminDo);
