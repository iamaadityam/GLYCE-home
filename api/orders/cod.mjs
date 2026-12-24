// POST /api/orders/cod: save a cash on delivery order
import { createOrder, endpoint } from '../_lib/shop.mjs';
export const POST = endpoint(async body => {
  const { orderId, test } = await createOrder(body, { cod: true });
  return { orderId, status: 'placed', test };
});
