import {
  callAdminEndpoint,
  resolveAdminImageUrl,
} from './adminApiConfig.js';

export const PRODUCT_UNITS = ['kg', 'gram', 'piece', 'bunch'];

export const BACKEND_PRODUCT_CATEGORIES = [
  'Fruits',
  'Vegetables',
  'Dry Fruits',
  'Combos',
];

export function parseNumericPrice(rawPrice) {
  if (typeof rawPrice === 'number') {
    return Number.isFinite(rawPrice) ? rawPrice : 0;
  }
  const cleaned = String(rawPrice ?? '').replace(/[^0-9.]/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function deriveProductGroup(category, subcategory = '') {
  const cat = String(category || '').toLowerCase();
  const sub = String(subcategory || '').toLowerCase();
  if (cat === 'vegetables' || sub.includes('vegetable') || sub.includes('leafy') || sub.includes('root')) {
    return 'Vegetables';
  }
  if (cat === 'dry fruits' || sub.includes('dry fruit')) {
    return 'Dry Fruits';
  }
  if (cat.includes('combo') || sub.includes('combo')) {
    return 'Combos';
  }
  return 'Fruits';
}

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

export function deduplicateAdminProducts(products = []) {
  const seenIds = new Set();
  const seenIdentityKeys = new Set();
  const unique = [];

  for (const item of products) {
    if (!item) continue;
    const idKey = String(item.id || '').trim();
    const identityKey = `${String(item.name || '').trim().toLowerCase()}::${String(item.variety || '').trim().toLowerCase()}`;
    if ((idKey && seenIds.has(idKey)) || (identityKey !== '::' && seenIdentityKeys.has(identityKey))) {
      continue;
    }
    if (idKey) seenIds.add(idKey);
    if (identityKey !== '::') seenIdentityKeys.add(identityKey);
    unique.push(item);
  }

  return unique;
}

export function normalizeBackendProduct(raw) {
  if (!raw) return null;
  const hasStock =
    (raw.stock !== undefined && raw.stock !== null && raw.stock !== '') ||
    (raw.stockQuantity !== undefined && raw.stockQuantity !== null && raw.stockQuantity !== '');
  const stockNum = hasStock ? Number(raw.stock ?? raw.stockQuantity) : null;
  const priceNum = parseNumericPrice(raw.sellingPrice ?? raw.price ?? 0);
  const parsedOrig =
    raw.originalPrice !== null && raw.originalPrice !== undefined && raw.originalPrice !== ''
      ? parseNumericPrice(raw.originalPrice)
      : 0;
  const origNum = parsedOrig > 0 ? parsedOrig : priceNum;

  const isActive =
    raw.isActive !== undefined && raw.isActive !== null
      ? Boolean(raw.isActive)
      : !['inactive', 'deactivated'].includes(String(raw.status || raw.availability || '').toLowerCase());

  const availability = !isActive
    ? 'Deactivated'
    : hasStock
      ? deriveAvailabilityFromStock(
          stockNum,
          Number(raw.lowStockThreshold || 20),
          raw.availability === 'Out of Stock' ? 'Out of Stock' : null
        )
      : raw.availability || 'In Stock';

  const rawImagePath = raw.image || raw.imageUrl || (raw.assetKey ? `/assets/${raw.assetKey}.png` : null);

  return {
    ...raw,
    id: String(raw.id),
    name: raw.name || raw.title || 'Unnamed Product',
    variety: raw.variety || null,
    originRegion: raw.originRegion || raw.origin_region || null,
    category: raw.category || 'Fruits',
    group: raw.group || deriveProductGroup(raw.category, raw.subcategory),
    subcategory: raw.subcategory || 'Fresh Fruits',
    description: raw.description || '',
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    price: priceNum,
    originalPrice: origNum,
    rawUnit: raw.unit || '/ kg',
    unit: normalizeDisplayUnit(raw.unit),
    stock: stockNum,
    lowStockThreshold: Number(raw.lowStockThreshold || 20),
    isActive,
    availability,
    soldCount: hasStock ? Number(raw.soldCount || 0) : null,
    assetKey: raw.assetKey || null,
    imageUrl: raw.imageUrl || null,
    image: rawImagePath ? resolveAdminImageUrl(rawImagePath) : null,
    market: raw.market || 'All Fresh.in Hubs',
    isCanonicalFallback: Boolean(raw.isCanonicalFallback),
  };
}

export function normalizeCanonicalCatalog(rawCatalogList = []) {
  if (!Array.isArray(rawCatalogList)) return [];
  return deduplicateAdminProducts(
    rawCatalogList
      .map((item) =>
        normalizeBackendProduct({
          ...item,
          isActive: item.isActive !== undefined ? item.isActive : true,
          isCanonicalFallback: true,
        })
      )
      .filter(Boolean)
  );
}

export function validateProductForm(form, existingProducts = [], editingId = null) {
  const errors = {};
  const name = String(form?.name || '').trim();
  const variety = String(form?.variety || '').trim().toLowerCase();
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

  if (!errors.name && Array.isArray(existingProducts) && existingProducts.length > 0) {
    const duplicate = existingProducts.find(
      (item) =>
        String(item.id) !== String(editingId || '') &&
        String(item.name || '').trim().toLowerCase() === name.toLowerCase() &&
        String(item.variety || '').trim().toLowerCase() === variety
    );
    if (duplicate) {
      errors.name = 'A product with this exact name and variety already exists.';
    }
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

export const productService = {
  listProducts: async (options = {}) => {
    const res = await callAdminEndpoint({
      domain: 'products',
      action: 'list',
      ...options,
    });
    if (!res.ok) {
      return { ...res, data: [] };
    }
    const rawList = Array.isArray(res.data) ? res.data : res.data?.products || res.data?.items || [];
    return {
      ...res,
      data: deduplicateAdminProducts(rawList.map(normalizeBackendProduct).filter(Boolean)),
    };
  },

  uploadImage: async ({ filename = 'product.png', base64 }, options = {}) => {
    const res = await callAdminEndpoint({
      domain: 'products',
      action: 'uploadImage',
      method: 'POST',
      body: { filename, base64 },
      ...options,
    });
    if (!res.ok) {
      throw new Error(res.error || 'Image upload failed');
    }
    return res.data?.imageUrl || null;
  },

  createProduct: async (productData, options = {}) => {
    const numericPrice = Number(productData.price);
    const payload = {
      name: productData.name,
      variety: productData.variety || null,
      category: productData.category,
      subcategory:
        productData.subcategory ||
        (productData.category === 'Vegetables' ? 'Fresh Vegetables' : 'Fresh Fruits'),
      description: productData.description,
      price: numericPrice,
      sellingPrice: numericPrice,
      originalPrice:
        Number(productData.originalPrice) > numericPrice ? Number(productData.originalPrice) : null,
      unit: formatBackendUnit(productData.unit),
      stockQuantity: Number(productData.stock),
      isActive: productData.isActive !== undefined ? Boolean(productData.isActive) : true,
      assetKey: productData.assetKey || null,
      imageUrl: productData.imageUrl || undefined,
      marketId: 'all',
    };
    const res = await callAdminEndpoint({
      domain: 'products',
      action: 'create',
      method: 'POST',
      body: payload,
      ...options,
    });
    if (!res.ok) {
      return { ...res, data: null };
    }
    return { ...res, data: normalizeBackendProduct(res.data) };
  },

  updateProduct: async (id, patch, options = {}) => {
    const numericPrice = Number(patch.price);
    const payload = {
      id: String(id),
      name: patch.name,
      title: patch.name,
      variety: patch.variety !== undefined ? patch.variety : undefined,
      category: patch.category,
      subcategory: patch.subcategory,
      description: patch.description,
      price: numericPrice,
      sellingPrice: numericPrice,
      originalPrice:
        patch.originalPrice !== undefined &&
        patch.originalPrice !== '' &&
        Number(patch.originalPrice) > numericPrice
          ? Number(patch.originalPrice)
          : null,
      unit: formatBackendUnit(patch.unit),
      stockQuantity: Number(patch.stock),
      isActive: patch.isActive !== undefined ? Boolean(patch.isActive) : undefined,
      availability: patch.availability,
      ...(patch.assetKey !== undefined ? { assetKey: patch.assetKey } : {}),
      ...(patch.imageUrl !== undefined ? { imageUrl: patch.imageUrl } : {}),
      marketId: 'all',
    };
    const res = await callAdminEndpoint({
      domain: 'products',
      action: 'update',
      method: 'PUT',
      pathParams: { id },
      body: payload,
      ...options,
    });
    if (!res.ok) {
      return { ...res, data: null };
    }
    return { ...res, data: normalizeBackendProduct(res.data) };
  },

  toggleProductStatus: async (id, isActive, options = {}) => {
    const res = await callAdminEndpoint({
      domain: 'products',
      action: 'toggleStatus',
      method: 'PATCH',
      pathParams: { id },
      body: {
        id: String(id),
        isActive: Boolean(isActive),
        status: isActive ? 'Active' : 'Deactivated',
      },
      ...options,
    });
    if (!res.ok) {
      return { ...res, data: null };
    }
    return { ...res, data: normalizeBackendProduct(res.data) };
  },

  deleteProduct: async (id, options = {}) => {
    return callAdminEndpoint({
      domain: 'products',
      action: 'remove',
      method: 'DELETE',
      pathParams: { id },
      ...options,
    });
  },
};
