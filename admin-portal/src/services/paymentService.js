import { callAdminEndpoint } from './adminApiConfig.js';

export const paymentService = {
  /**
   * BACKEND INTEGRATION POINT: Fetch verified payment & transaction records
   */
  listPayments: (options = {}) =>
    callAdminEndpoint({
      domain: 'payments',
      action: 'list',
      ...options,
    }),

  /**
   * BACKEND INTEGRATION POINT: Fetch payment details for a specific order/transaction
   */
  getPaymentDetail: (id, options = {}) =>
    callAdminEndpoint({
      domain: 'payments',
      action: 'detail',
      pathParams: { id },
      ...options,
    }),

  /**
   * BACKEND INTEGRATION POINT: Fetch current payment verification status
   */
  getPaymentStatus: (id, options = {}) =>
    callAdminEndpoint({
      domain: 'payments',
      action: 'status',
      pathParams: { id },
      ...options,
    }),
};

export default paymentService;
