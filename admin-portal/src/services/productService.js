import {
  callAdminEndpointOrFallback,
  resolveAdminImageUrl,
} from './adminApiConfig.js';

export const PRODUCT_UNITS = ['kg', 'gram', 'piece', 'bunch'];

export const BACKEND_PRODUCT_CATEGORIES = [
  'Fruits',
  'Vegetables',
  'Dry Fruits',
  'Fruit Combos',
  'Combos',
];

export function normalizeDisplayUnit(rawUnit) {
  const s = String(rawUnit || '').toLowerCase();
  if (s.includes('500') || s.includes('gram') || s === 'g') return 'gram';
  if (s.includes('piece') || s.includes('pc')) return 'piece';
  if (s.includes('bunch')) return 'bunch';
  return 'kg';
}

export function formatBackendUnit(displayUnit) {
  switch (String(displayUnit || '').toLowerCase()) {
    case 'gram':
      return '/ 500 g';
    case 'piece':
      return '/ piece';
    case 'bunch':
      return '/ bunch';
    case 'kg':
    default:
      return '/ kg';
  }
}

export function deriveAvailabilityFromStock(stock, lowThreshold = 20, explicitStatus = null) {
  if (explicitStatus === 'Out of Stock' || Number(stock) <= 0) return 'Out of Stock';
  if (Number(stock) <= Number(lowThreshold || 20)) return 'Low Stock';
  return 'In Stock';
}

export function normalizeBackendProduct(raw) {
  if (!raw) return null;
  const stockNum = Number(raw.stock ?? raw.stockQuantity ?? 0);
  const priceNum = Number(raw.price ?? raw.sellingPrice ?? 0);
  const origNum =
    raw.originalPrice !== null && raw.originalPrice !== undefined && Number(raw.originalPrice) > 0
      ? Number(raw.originalPrice)
      : priceNum;
  const availability = deriveAvailabilityFromStock(
    stockNum,
    Number(raw.lowStockThreshold || 20),
    raw.availability === 'Out of Stock' ? 'Out of Stock' : null
  );

  return {
    ...raw,
    id: String(raw.id),
    name: raw.name || raw.title || 'Unnamed Product',
    category: raw.category || 'Fruits',
    group: raw.group || (raw.category === 'Vegetables' ? 'Vegetables' : 'Fruits'),
    subcategory: raw.subcategory || 'Fresh Fruits',
    description: raw.description || '',
    price: priceNum,
    originalPrice: origNum,
    rawUnit: raw.unit || '/ kg',
    unit: normalizeDisplayUnit(raw.unit),
    stock: stockNum,
    lowStockThreshold: Number(raw.lowStockThreshold || 20),
    availability,
    soldCount: Number(raw.soldCount || 0),
    imageUrl: raw.imageUrl || null,
    image: resolveAdminImageUrl(raw.image || raw.imageUrl || (raw.assetKey ? `/assets/${raw.assetKey}.png` : '/assets/fruits/apples.png')),
    market: raw.market || 'All Fresh.in Hubs',
  };
}

export function validateProductForm(form) {
  const errors = {};
  const name = String(form?.name || '').trim();
  const category = String(form?.category || '').trim();
  const description = String(form?.description || '').trim();
  const price = Number(form?.price);
  const originalPrice = form?.originalPrice ? Number(form.originalPrice) : price;
  const stock = Number(form?.stock);

  if (name.length < 2) errors.name = 'Product name must be at least 2 characters.';
  if (!category) errors.category = 'Select a product category.';
  if (description.length < 6) errors.description = 'Enter a short description (min 6 characters).';
  if (!Number.isFinite(price) || price <= 0) errors.price = 'Selling price must be greater than ₹0.';
  if (!Number.isFinite(originalPrice) || originalPrice < price) {
    errors.originalPrice = 'Original price must be greater than or equal to selling price.';
  }
  if (!PRODUCT_UNITS.includes(form?.unit)) errors.unit = 'Select a valid unit.';
  if (!Number.isFinite(stock) || stock < 0 || !Number.isInteger(stock)) {
    errors.stock = 'Stock quantity must be a non-negative whole number.';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

export const productService = {
  listProducts: async (fallback) => {
    const res = await callAdminEndpointOrFallback({
      domain: 'products',
      action: 'list',
      localFallback: fallback,
    });
    if (!res.ok) throw new Error(res.error || 'Failed to load catalog products');
    const rawList = Array.isArray(res.data) ? res.data : [];
    return {
      ...res,
      data: rawList.map(normalizeBackendProduct).filter(Boolean),
    };
  },

  uploadImage: async ({ filename = 'product.png', base64 }) => {
    const res = await callAdminEndpointOrFallback({
      domain: 'products',
      action: 'uploadImage',
      method: 'POST',
      body: { filename, base64 },
      localFallback: () => ({ imageUrl: base64 }),
    });
    if (!res.ok) throw new Error(res.error || 'Image upload failed');
    return res.data?.imageUrl || base64;
  },

  createProduct: async (productData) => {
    const numericPrice = Number(productData.price);
    const payload = {
      name: productData.name,
      category: productData.category,
      subcategory: productData.subcategory || (productData.category === 'Vegetables' ? 'Fresh Vegetables' : 'Fresh Fruits'),
      description: productData.description,
      price: numericPrice,
      sellingPrice: numericPrice,
      originalPrice: Number(productData.originalPrice) > numericPrice ? Number(productData.originalPrice) : null,
      unit: formatBackendUnit(productData.unit),
      stockQuantity: Number(productData.stock),
      imageUrl: productData.imageUrl || undefined,
      marketId: 'all',
    };
    const res = await callAdminEndpointOrFallback({
      domain: 'products',
      action: 'create',
      method: 'POST',
      body: payload,
      localFallback: () => productData,
    });
    if (!res.ok) throw new Error(res.error || 'Failed to create product');
    return { ...res, data: normalizeBackendProduct(res.data) };
  },

  updateProduct: async (id, patch) => {
    const numericPrice = Number(patch.price);
    const payload = {
      id: String(id),
      name: patch.name,
      title: patch.name,
      category: patch.category,
      subcategory: patch.subcategory,
      description: patch.description,
      price: numericPrice,
      sellingPrice: numericPrice,
      originalPrice:
        patch.originalPrice !== undefined && patch.originalPrice !== '' && Number(patch.originalPrice) > numericPrice
          ? Number(patch.originalPrice)
          : null,
      unit: formatBackendUnit(patch.unit),
      stockQuantity: Number(patch.stock),
      availability: patch.availability,
      ...(patch.imageUrl !== undefined ? { imageUrl: patch.imageUrl } : {}),
      marketId: 'all',
    };
    const res = await callAdminEndpointOrFallback({
      domain: 'products',
      action: 'update',
      method: 'PUT',
      pathParams: { id },
      body: payload,
      localFallback: () => ({ id, ...patch }),
    });
    if (!res.ok) throw new Error(res.error || 'Failed to save product update');
    return { ...res, data: normalizeBackendProduct(res.data) };
  },

  deleteProduct: async (id) => {
    const res = await callAdminEndpointOrFallback({
      domain: 'products',
      action: 'remove',
      method: 'DELETE',
      pathParams: { id },
      localFallback: () => ({ id, deleted: true }),
    });
    if (!res.ok) throw new Error(res.error || 'Failed to delete product');
    return res;
  },
};
