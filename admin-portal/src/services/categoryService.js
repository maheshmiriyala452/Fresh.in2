import { callAdminEndpointOrFallback } from './adminApiConfig.js';

export function validateCategoryForm(form) {
  const errors = {};
  if (String(form?.name || '').trim().length < 2) {
    errors.name = 'Category name is required (min 2 characters).';
  }
  if (!['Fruits', 'Vegetables'].includes(form?.group)) {
    errors.group = 'Choose Fruits or Vegetables produce group.';
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

export const categoryService = {
  listCategories: (fallback) =>
    callAdminEndpointOrFallback({ domain: 'categories', action: 'list', localFallback: fallback }),
  createCategory: (data) =>
    callAdminEndpointOrFallback({
      domain: 'categories',
      action: 'create',
      method: 'POST',
      body: data,
      localFallback: () => data,
    }),
  updateCategory: (id, patch) =>
    callAdminEndpointOrFallback({
      domain: 'categories',
      action: 'update',
      method: 'PATCH',
      pathParams: { id },
      body: patch,
      localFallback: () => ({ id, ...patch }),
    }),
  deleteCategory: (id) =>
    callAdminEndpointOrFallback({
      domain: 'categories',
      action: 'remove',
      method: 'DELETE',
      pathParams: { id },
      localFallback: () => ({ id, deleted: true }),
    }),
};
