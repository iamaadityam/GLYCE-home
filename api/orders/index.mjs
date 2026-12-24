// POST /api/orders: price the order, save it in Razorpay, and send back what the payment window needs
import { createOrder, endpoint } from '../_lib/shop.mjs';
export const POST = endpoint(body => createOrder(body));
