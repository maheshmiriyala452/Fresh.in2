import { callAdminEndpoint } from './adminApiConfig.js';

const EXCLUDED_PAYMENT_STATUSES = new Set([
  'Failed',
  'Unpaid',
  'Pending',
  'Pending Payment',
  'Refunded',
  'Partially Refunded',
  'Cancelled',
]);

const VERIFIED_PAID_PAYMENT_STATUSES = new Set(['Paid', 'Settled', 'Captured', 'Completed', 'Success']);

/**
 * Calculate verified revenue using only genuine order & payment records.
 * Business rules:
 * - Excludes Cancelled and Refunded orders.
 * - Excludes Failed, Unpaid, and Pending Payment records (including undelivered COD when paymentStatus is Pending).
 */
export function calculateVerifiedRevenue(orders = [], payments = []) {
  if (!Array.isArray(orders) || orders.length === 0) return 0;

  const paymentByOrderId = new Map();
  if (Array.isArray(payments)) {
    payments.forEach((p) => {
      if (p?.orderId) paymentByOrderId.set(String(p.orderId), p);
    });
  }

  return orders.reduce((sum, order) => {
    const orderStatus = String(order?.orderStatus || '').trim();
    if (orderStatus === 'Cancelled' || orderStatus === 'Refunded') {
      return sum;
    }

    const linkedPayment = paymentByOrderId.get(String(order?.id || ''));
    const paymentStatus = String(
      linkedPayment?.status ?? linkedPayment?.paymentStatus ?? order?.paymentStatus ?? ''
    ).trim();

    if (paymentStatus && EXCLUDED_PAYMENT_STATUSES.has(paymentStatus)) {
      return sum;
    }

    if (!VERIFIED_PAID_PAYMENT_STATUSES.has(paymentStatus)) {
      return sum;
    }

    return sum + Number(linkedPayment?.amount ?? order?.totalAmount ?? 0);
  }, 0);
}

export const dashboardService = {
  /**
   * BACKEND INTEGRATION POINT: Dashboard Overview KPIs
   */
  getOverview: (options = {}) =>
    callAdminEndpoint({
      domain: 'dashboard',
      action: 'overview',
      ...options,
    }),

  /**
   * BACKEND INTEGRATION POINT: Sales & Revenue Analytics Series
   */
  getAnalytics: (period = 'weekly', options = {}) =>
    callAdminEndpoint({
      domain: 'dashboard',
      action: 'analytics',
      method: 'GET',
      pathParams: { period },
      ...options,
    }),
};

export default dashboardService;
