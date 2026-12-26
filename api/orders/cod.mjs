// POST /api/orders/cod: save a cash on delivery order
import { createOrder, endpoint, shopper } from '../_lib/shop.mjs';
export const POST = endpoint(async (body, request) => {
  const { orderId, test } = await createOrder(body, { cod: true, user: shopper(request) });
  return { orderId, status: 'placed', test };
});
