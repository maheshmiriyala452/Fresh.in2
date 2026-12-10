import { callAdminEndpoint } from './adminApiConfig.js';

export function validateCouponForm(form) {
  const errors = {};
  const code = String(form?.code || '').trim().toUpperCase();
  const discountType = form?.discountType;
  const discountValue = Number(form?.discountValue);
  const minOrderValue =
    form?.minOrderValue === '' || form?.minOrderValue === undefined || form?.minOrderValue === null
      ? NaN
      : Number(form.minOrderValue);
  const maxDiscount =
    form?.maxDiscount === '' || form?.maxDiscount === undefined || form?.maxDiscount === null
      ? NaN
      : Number(form.maxDiscount);
  const startDate = String(form?.startDate || '').trim();
  const expiryDate = String(form?.expiryDate || '').trim();
  const usageLimit =
    form?.usageLimit === '' || form?.usageLimit === undefined || form?.usageLimit === null
      ? NaN
      : Number(form.usageLimit);

  if (!/^[A-Z0-9]{3,16}$/.test(code)) {
    errors.code = 'Coupon code must be 3–16 alphanumeric characters.';
  }
  if (!['percent', 'fixed'].includes(discountType)) {
    errors.discountType = 'Choose percentage or fixed amount discount.';
  }
  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    errors.discountValue = 'Discount value must be greater than 0.';
  } else if (discountType === 'percent' && discountValue > 85) {
    errors.discountValue = 'Percentage discount cannot exceed 85%.';
  }
  if (!Number.isFinite(minOrderValue) || minOrderValue < 0) {
    errors.minOrderValue = 'Minimum order amount must be ₹0 or greater.';
  }
  if (discountType === 'percent') {
    if (!Number.isFinite(maxDiscount) || maxDiscount <= 0) {
      errors.maxDiscount = 'Maximum discount cap must be greater than ₹0 for percentage coupons.';
    }
  } else if (
    form?.maxDiscount !== '' &&
    form?.maxDiscount !== undefined &&
    form?.maxDiscount !== null &&
    (!Number.isFinite(maxDiscount) || maxDiscount < 0)
  ) {
    errors.maxDiscount = 'Maximum discount cannot be negative.';
  }
  if (!startDate) {
    errors.startDate = 'Start date is required.';
  }
  if (!expiryDate) {
    errors.expiryDate = 'Expiry date is required.';
  } else if (startDate && expiryDate < startDate) {
    errors.expiryDate = 'Expiry date must be on or after the start date.';
  }
  if (!Number.isFinite(usageLimit) || usageLimit < 1 || !Number.isInteger(usageLimit)) {
    errors.usageLimit = 'Usage limit must be a whole number of at least 1.';
  }
  if (typeof form?.active !== 'boolean') {
    errors.status = 'Select a valid coupon status.';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

export const couponService = {
  listCoupons: (options = {}) =>
    callAdminEndpoint({
      domain: 'coupons',
      action: 'list',
      ...options,
    }),
  saveCoupon: (coupon, options = {}) =>
    callAdminEndpoint({
      domain: 'coupons',
      action: coupon.id ? 'update' : 'create',
      method: coupon.id ? 'PATCH' : 'POST',
      pathParams: { id: coupon.id || '' },
      body: coupon,
      ...options,
    }),
  deleteCoupon: (id, options = {}) =>
    callAdminEndpoint({
      domain: 'coupons',
      action: 'remove',
      method: 'DELETE',
      pathParams: { id },
      ...options,
    }),
};
