import { callCustomerEndpoint, isCustomerEndpointConfigured } from './customerApiConfig';

/**
 * Customer Portal Wishlist API Service (Backend Integration Ready).
 */
export const wishlistService = {
  isBackendReady: () => isCustomerEndpointConfigured('wishlist', 'list'),

  fetchWishlist: (headers = {}) =>
    callCustomerEndpoint({ domain: 'wishlist', action: 'list', method: 'GET', headers }),

  addToWishlist: (productId, headers = {}) =>
    callCustomerEndpoint({
      domain: 'wishlist',
      action: 'add',
      method: 'POST',
      body: { productId },
      headers,
    }),

  removeFromWishlist: (productId, headers = {}) =>
    callCustomerEndpoint({
      domain: 'wishlist',
      action: 'remove',
      method: 'DELETE',
      pathParams: { id: productId },
      headers,
    }),
};

export default wishlistService;
