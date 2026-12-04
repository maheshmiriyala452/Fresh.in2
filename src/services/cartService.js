import { callCustomerEndpoint, isCustomerEndpointConfigured } from './customerApiConfig';

/**
 * Customer Portal Cart API Service (Backend Integration Ready).
 */
export const cartService = {
  isBackendReady: () => isCustomerEndpointConfigured('cart', 'get'),

  fetchCart: (headers = {}) =>
    callCustomerEndpoint({ domain: 'cart', action: 'get', method: 'GET', headers }),

  addCartItem: ({ productId, listingId = null, quantity = 1 }, headers = {}) =>
    callCustomerEndpoint({
      domain: 'cart',
      action: 'addItem',
      method: 'POST',
      body: { productId, listingId, quantity },
      headers,
    }),

  updateCartItem: (itemId, quantity, headers = {}) =>
    callCustomerEndpoint({
      domain: 'cart',
      action: 'updateItem',
      method: 'PATCH',
      pathParams: { id: itemId },
      body: { quantity },
      headers,
    }),

  removeCartItem: (itemId, headers = {}) =>
    callCustomerEndpoint({
      domain: 'cart',
      action: 'removeItem',
      method: 'DELETE',
      pathParams: { id: itemId },
      headers,
    }),

  clearCart: (headers = {}) =>
    callCustomerEndpoint({ domain: 'cart', action: 'clear', method: 'DELETE', headers }),
};

export default cartService;
