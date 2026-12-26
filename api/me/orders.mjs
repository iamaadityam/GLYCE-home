// GET /api/me/orders: the orders of whoever is signed in. POST: their rating of one of them
import { answer, endpoint, myOrders, rate } from '../_lib/shop.mjs';
export const GET = answer(myOrders);
export const POST = endpoint(rate);
