// POST /api/orders/quote: is this coupon code good, and what does it take off this order?
import { endpoint, quote } from '../_lib/shop.mjs';
export const POST = endpoint(quote);
