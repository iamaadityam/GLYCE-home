// POST /api/payments/verify: check that a payment is real before the shopper is told it went through
import { endpoint, verifyPayment } from '../_lib/shop.mjs';
export const POST = endpoint(body => verifyPayment(body));
