import { callCustomerEndpoint, isCustomerEndpointConfigured } from './customerApiConfig';
import { AVAILABLE_COUPONS, validateCouponCode } from './checkoutService';

/**
 * Customer Portal Coupon API Service (Backend Integration Ready).
 */
export const couponService = {
  isBackendReady: () => isCustomerEndpointConfigured('coupons', 'list'),

  listAvailableCouponsAsync: async (headers = {}) => {
    if (isCustomerEndpointConfigured('coupons', 'list')) {
      return callCustomerEndpoint({
        domain: 'coupons',
        action: 'list',
        method: 'GET',
        headers,
      });
    }
    return {
      ok: true,
      pendingBackendIntegration: true,
      data: AVAILABLE_COUPONS,
    };
  },

  validateCouponAsync: async ({ code, subtotal = 0, cartItems = [] }, headers = {}) => {
    if (isCustomerEndpointConfigured('coupons', 'validate')) {
      return callCustomerEndpoint({
        domain: 'coupons',
        action: 'validate',
        method: 'POST',
        body: { code, subtotal, items: cartItems },
        headers,
      });
    }
    const result = validateCouponCode(code, { subtotal, cartItems });
    return {
      ok: result.valid,
      pendingBackendIntegration: true,
      data: result.coupon || null,
      error: result.error,
    };
  },
};

export default couponService;
