import { callCustomerEndpoint, isCustomerEndpointConfigured } from './customerApiConfig';

/**
 * Customer Portal Address API Service (Backend Integration Ready).
 */
export const addressService = {
  isBackendReady: () => isCustomerEndpointConfigured('addresses', 'list'),

  listAddresses: (headers = {}) =>
    callCustomerEndpoint({ domain: 'addresses', action: 'list', method: 'GET', headers }),

  createAddress: (addressPayload, headers = {}) =>
    callCustomerEndpoint({
      domain: 'addresses',
      action: 'create',
      method: 'POST',
      body: addressPayload,
      headers,
    }),

  updateAddress: (addressId, patch, headers = {}) =>
    callCustomerEndpoint({
      domain: 'addresses',
      action: 'update',
      method: 'PATCH',
      pathParams: { id: addressId },
      body: patch,
      headers,
    }),

  deleteAddress: (addressId, headers = {}) =>
    callCustomerEndpoint({
      domain: 'addresses',
      action: 'remove',
      method: 'DELETE',
      pathParams: { id: addressId },
      headers,
    }),

  setDefaultAddress: (addressId, headers = {}) =>
    callCustomerEndpoint({
      domain: 'addresses',
      action: 'setDefault',
      method: 'PATCH',
      pathParams: { id: addressId },
      body: { isDefault: true },
      headers,
    }),
};

export default addressService;
