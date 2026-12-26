// GET /api/me/orders: the orders of whoever is signed in
import { answer, myOrders } from '../_lib/shop.mjs';
export const GET = answer(myOrders);
