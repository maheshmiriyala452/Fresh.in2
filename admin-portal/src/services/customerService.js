import { callAdminEndpoint } from './adminApiConfig.js';

export const customerService = {
  listCustomers: (options = {}) =>
    callAdminEndpoint({
      domain: 'customers',
      action: 'list',
      ...options,
    }),

  getCustomerDetail: (id, options = {}) =>
    callAdminEndpoint({
      domain: 'customers',
      action: 'detail',
      pathParams: { id },
      ...options,
    }),

  updateCustomerStatus: (id, status, options = {}) =>
    callAdminEndpoint({
      domain: 'customers',
      action: 'updateStatus',
      method: 'PATCH',
      pathParams: { id },
      body: { status },
      ...options,
    }),
};
