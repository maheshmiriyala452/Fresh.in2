import { callAdminEndpointOrFallback } from './adminApiConfig.js';

export function validateStockAdjustment({ quantity, reason }) {
  const errors = {};
  const num = Number(quantity);
  if (!Number.isFinite(num) || num < 0) {
    errors.quantity = 'Enter a valid non-negative stock quantity.';
  }
  if (String(reason || '').trim().length < 3) {
    errors.reason = 'Enter a brief movement note (min 3 chars).';
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

export const inventoryService = {
  listInventory: (fallback) =>
    callAdminEndpointOrFallback({
      domain: 'inventory',
      action: 'list',
      localFallback: fallback,
    }),

  adjustStock: (productId, payload) =>
    callAdminEndpointOrFallback({
      domain: 'inventory',
      action: 'adjustStock',
      method: 'PATCH',
      pathParams: { id: productId },
      body: payload,
      localFallback: () => ({ productId, ...payload }),
    }),

  listStockMovements: (fallback) =>
    callAdminEndpointOrFallback({
      domain: 'inventory',
      action: 'movements',
      localFallback: fallback,
    }),
};
