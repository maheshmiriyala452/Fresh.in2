import { callAdminEndpoint } from './adminApiConfig.js';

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
  listOrders: (options = {}) =>
    callAdminEndpoint({
      domain: 'orders',
      action: 'list',
      ...options,
    }),

  getOrderDetail: (id, options = {}) =>
    callAdminEndpoint({
      domain: 'orders',
      action: 'detail',
      pathParams: { id },
      ...options,
    }),

  updateOrderStatus: (id, orderStatus, options = {}) =>
    callAdminEndpoint({
      domain: 'orders',
      action: 'updateStatus',
      method: 'PATCH',
      pathParams: { id },
      body: { orderStatus },
      ...options,
    }),
};
