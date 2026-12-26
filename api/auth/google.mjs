// GET /api/auth/google?next=/path: send the visitor to Google to sign in, and afterwards to that path
import { startSignIn } from '../_lib/auth.mjs';
export const GET = startSignIn;
