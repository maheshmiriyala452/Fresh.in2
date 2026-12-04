import { callAdminEndpointOrFallback } from './adminApiConfig.js';

export const DELIVERY_STATUS_OPTIONS = [
  'Awaiting Dispatch',
  'Partner Assigned',
  'Sorting at Hub',
  'Ready for Pickup',
  'In Transit (1.8 km away)',
  'Delivered at Doorstep',
  'Cancelled by Customer',
];

export const deliveryService = {
  updateDeliveryAssignment: (orderId, payload) =>
    callAdminEndpointOrFallback({
      domain: 'delivery',
      action: 'updateStatus',
      method: 'PATCH',
      pathParams: { id: orderId },
      body: payload,
      localFallback: () => ({ orderId, ...payload }),
    }),
};
