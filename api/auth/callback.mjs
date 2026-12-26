// GET /api/auth/callback: where Google sends the visitor back to. This address has to be entered at Google too
import { finishSignIn } from '../_lib/auth.mjs';
export const GET = finishSignIn;
