import { callCustomerEndpoint, isCustomerEndpointConfigured } from './customerApiConfig';

/**
 * Customer Portal Order API Service (Backend Integration Ready).
 */
export const orderService = {
  isBackendReady: () => isCustomerEndpointConfigured('orders', 'list'),

  listOrders: (headers = {}) =>
    callCustomerEndpoint({ domain: 'orders', action: 'list', method: 'GET', headers }),

  getOrderDetail: (orderId, headers = {}) =>
    callCustomerEndpoint({
      domain: 'orders',
      action: 'detail',
      method: 'GET',
      pathParams: { id: orderId },
      headers,
    }),

  createOrder: (orderPayload, headers = {}) =>
    callCustomerEndpoint({
      domain: 'orders',
      action: 'create',
      method: 'POST',
      body: orderPayload,
      headers,
    }),

  cancelOrder: (orderId, reason = '', headers = {}) =>
    callCustomerEndpoint({
      domain: 'orders',
      action: 'cancel',
      method: 'POST',
      pathParams: { id: orderId },
      body: { reason },
      headers,
    }),
};

export default orderService;
