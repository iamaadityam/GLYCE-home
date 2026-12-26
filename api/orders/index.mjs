// POST /api/orders: price the order, save it, and send back what the payment window needs
import { createOrder, endpoint, shopper } from '../_lib/shop.mjs';
export const POST = endpoint((body, request) => createOrder(body, { user: shopper(request) }));
