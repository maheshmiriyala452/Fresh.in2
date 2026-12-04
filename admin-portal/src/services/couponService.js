import { callAdminEndpointOrFallback } from './adminApiConfig.js';

export function validateCouponForm(form) {
  const errors = {};
  const code = String(form?.code || '').trim().toUpperCase();
  const discountValue = Number(form?.discountValue);
  const minOrderValue = Number(form?.minOrderValue);
  const usageLimit = Number(form?.usageLimit);

  if (!/^[A-Z0-9]{3,16}$/.test(code)) {
    errors.code = 'Coupon code must be 3–16 alphanumeric characters.';
  }
  if (!['percent', 'fixed'].includes(form?.discountType)) {
    errors.discountType = 'Choose percentage or fixed amount discount.';
  }
  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    errors.discountValue = 'Discount value must be greater than 0.';
  } else if (form?.discountType === 'percent' && discountValue > 85) {
    errors.discountValue = 'Percentage discount cannot exceed 85%.';
  }
  if (!Number.isFinite(minOrderValue) || minOrderValue < 0) {
    errors.minOrderValue = 'Minimum order value cannot be negative.';
  }
  if (!form?.expiryDate) {
    errors.expiryDate = 'Expiry date is required.';
  }
  if (!Number.isFinite(usageLimit) || usageLimit < 1) {
    errors.usageLimit = 'Usage limit must be at least 1.';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

export const couponService = {
  listCoupons: (fallback) =>
    callAdminEndpointOrFallback({ domain: 'coupons', action: 'list', localFallback: fallback }),
  saveCoupon: (coupon) =>
    callAdminEndpointOrFallback({
      domain: 'coupons',
      action: coupon.id ? 'update' : 'create',
      method: coupon.id ? 'PATCH' : 'POST',
      pathParams: { id: coupon.id || '' },
      body: coupon,
      localFallback: () => coupon,
    }),
  deleteCoupon: (id) =>
    callAdminEndpointOrFallback({
      domain: 'coupons',
      action: 'remove',
      method: 'DELETE',
      pathParams: { id },
      localFallback: () => ({ id, deleted: true }),
    }),
};
