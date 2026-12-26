// POST /api/auth/signout: forget who is signed in on this browser
import { signOut } from '../_lib/auth.mjs';
import { setsCookie } from '../_lib/shop.mjs';
export const POST = setsCookie(signOut);
