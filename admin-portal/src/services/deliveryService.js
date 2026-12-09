import { callAdminEndpoint } from './adminApiConfig.js';

export const DELIVERY_STATUS_OPTIONS = [
  'Awaiting Dispatch',
  'Partner Assigned',
  'Sorting at Hub',
  'Ready for Pickup',
  'In Transit',
  'Delivered at Doorstep',
  'Cancelled by Customer',
];

export const deliveryService = {
  listDeliveries: (options = {}) =>
    callAdminEndpoint({
      domain: 'delivery',
      action: 'list',
      ...options,
    }),

  assignPartner: (orderId, payload, options = {}) =>
    callAdminEndpoint({
      domain: 'delivery',
      action: 'assignPartner',
      method: 'PATCH',
      pathParams: { id: orderId },
      body: payload,
      ...options,
    }),

  updateDeliveryAssignment: (orderId, payload, options = {}) =>
    callAdminEndpoint({
      domain: 'delivery',
      action: 'updateStatus',
      method: 'PATCH',
      pathParams: { id: orderId },
      body: payload,
      ...options,
    }),
};
