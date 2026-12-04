import { callAdminEndpointOrFallback } from './adminApiConfig.js';

export const ORDER_STATUS_FILTERS = [
  'All Orders',
  'Pending',
  'Confirmed',
  'Processing',
  'Packed',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

export const orderService = {
  listOrders: (fallback) =>
    callAdminEndpointOrFallback({ domain: 'orders', action: 'list', localFallback: fallback }),

  getOrderDetail: (id, fallback) =>
    callAdminEndpointOrFallback({
      domain: 'orders',
      action: 'detail',
      pathParams: { id },
      localFallback: fallback,
    }),

  updateOrderStatus: (id, orderStatus) =>
    callAdminEndpointOrFallback({
      domain: 'orders',
      action: 'updateStatus',
      method: 'PATCH',
      pathParams: { id },
      body: { orderStatus },
      localFallback: () => ({ id, orderStatus }),
    }),
};
