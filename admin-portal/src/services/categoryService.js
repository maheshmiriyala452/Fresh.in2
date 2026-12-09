import { callAdminEndpoint } from './adminApiConfig.js';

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
  listCategories: (options = {}) =>
    callAdminEndpoint({
      domain: 'categories',
      action: 'list',
      ...options,
    }),
  createCategory: (data, options = {}) =>
    callAdminEndpoint({
      domain: 'categories',
      action: 'create',
      method: 'POST',
      body: data,
      ...options,
    }),
  updateCategory: (id, patch, options = {}) =>
    callAdminEndpoint({
      domain: 'categories',
      action: 'update',
      method: 'PATCH',
      pathParams: { id },
      body: patch,
      ...options,
    }),
  deleteCategory: (id, options = {}) =>
    callAdminEndpoint({
      domain: 'categories',
      action: 'remove',
      method: 'DELETE',
      pathParams: { id },
      ...options,
    }),
};
