import { callCustomerEndpoint, isCustomerEndpointConfigured } from './customerApiConfig';
import { productService } from './productService';

/**
 * Customer Portal Search API Service (Backend Integration Ready).
 */
export const searchService = {
  isBackendReady: () => isCustomerEndpointConfigured('search', 'query'),

  searchProductsAsync: async ({ query = '', category = 'All Products', locationId = 'hyd', localProducts = [] } = {}) => {
    if (isCustomerEndpointConfigured('search', 'query')) {
      return callCustomerEndpoint({
        domain: 'search',
        action: 'query',
        method: 'POST',
        body: { query, category, locationId },
      });
    }

    const filtered = productService.searchProducts(query, { products: localProducts });
    return {
      ok: true,
      pendingBackendIntegration: true,
      data: filtered,
    };
  },
};

export default searchService;
