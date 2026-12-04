import { callAdminEndpointOrFallback } from './adminApiConfig.js';

export const customerService = {
  listCustomers: (fallback) =>
    callAdminEndpointOrFallback({ domain: 'customers', action: 'list', localFallback: fallback }),

  getCustomerDetail: (id, fallback) =>
    callAdminEndpointOrFallback({
      domain: 'customers',
      action: 'detail',
      pathParams: { id },
      localFallback: fallback,
    }),

  updateCustomerStatus: (id, status) =>
    callAdminEndpointOrFallback({
      domain: 'customers',
      action: 'updateStatus',
      method: 'PATCH',
      pathParams: { id },
      body: { status },
      localFallback: () => ({ id, status }),
    }),
};
