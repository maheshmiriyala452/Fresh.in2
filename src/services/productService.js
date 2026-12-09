import {
  ALL_PRODUCTS,
  MARKETS,
  DEFAULT_MARKET_ID,
  EXPLORE_FRUIT_CATEGORIES,
  EXPLORE_VEGETABLE_CATEGORIES,
  SIDEBAR_CATEGORIES,
  deduplicateProducts,
  resolveProductsForLocation,
  buildHomepageSections,
  filterProductsByCategory,
  filterProductsByExploreCategory,
} from '../data/productsData';
import { resolveImageSource } from '../data/imageRegistry';
import {
  buildCustomerApiUrl,
  isCustomerEndpointConfigured,
} from './customerApiConfig';

const CATALOG_API_URL = (process.env.EXPO_PUBLIC_CATALOG_API_URL || '').trim();
const CATALOG_FEED_URL = (process.env.EXPO_PUBLIC_CATALOG_FEED_URL || '').trim();
const CATALOG_API_KEY = (process.env.EXPO_PUBLIC_CATALOG_API_KEY || '').trim();
const ALLOW_SAMPLE_FALLBACK =
  (process.env.EXPO_PUBLIC_ALLOW_SAMPLE_FALLBACK || 'true').trim().toLowerCase() !== 'false';

const isValidHttpUrl = (val) =>
  Boolean(
    val &&
      (val.startsWith('https://') || val.startsWith('http://')) &&
      !val.includes('your-api') &&
      !val.includes('your-cdn')
  );

function checkLiveCatalogConfigured() {
  return (
    isValidHttpUrl(CATALOG_API_URL) ||
    isValidHttpUrl(CATALOG_FEED_URL) ||
    isCustomerEndpointConfigured('products', 'list')
  );
}

export const isLiveCatalogConfigured = checkLiveCatalogConfigured();

function buildCatalogEndpointUrl(params = null) {
  const configuredBase = isCustomerEndpointConfigured('products', 'list')
    ? buildCustomerApiUrl('products', 'list')
    : isValidHttpUrl(CATALOG_API_URL)
      ? `${CATALOG_API_URL.replace(/\/$/, '')}/products`
      : null;

  if (!configuredBase) return null;
  if (!params) return configuredBase;
  const sep = configuredBase.includes('?') ? '&' : '?';
  return `${configuredBase}${sep}${params.toString()}`;
}

function resolveRemoteImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://') || rawUrl.startsWith('data:')) {
    return rawUrl;
  }
  if (rawUrl.startsWith('/') && isValidHttpUrl(CATALOG_API_URL)) {
    return `${CATALOG_API_URL.replace(/\/$/, '')}${rawUrl}`;
  }
  return rawUrl;
}

function buildPublicHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (CATALOG_API_KEY) {
    headers['x-api-key'] = CATALOG_API_KEY;
    headers.apikey = CATALOG_API_KEY;
  }
  return headers;
}

/**
 * Normalize a backend REST/SQLite/JSON product record into the Fresh.in product schema.
 * Supports multi-vendor offers (`vendors[]`), stock quantities, relative upload URLs, and bundled assetKeys.
 */
export function normalizeProductRecord(raw, locationId = DEFAULT_MARKET_ID) {
  if (!raw) return null;

  const resolvedImgUrl = resolveRemoteImageUrl(raw.imageUrl || (typeof raw.image === 'string' && raw.image.startsWith('/') ? raw.image : null));
  const normalizedInput = { ...raw, imageUrl: resolvedImgUrl };

  const sellingNum =
    typeof raw.sellingPrice === 'number'
      ? raw.sellingPrice
      : typeof raw.price === 'number'
        ? raw.price
        : null;

  const formattedPrice =
    raw.price && typeof raw.price === 'string'
      ? raw.price
      : sellingNum !== null
        ? `₹${Math.round(sellingNum)}`
        : '₹0';

  const formattedOriginal =
    raw.originalPrice !== undefined && raw.originalPrice !== null
      ? typeof raw.originalPrice === 'number'
        ? `₹${Math.round(raw.originalPrice)}`
        : String(raw.originalPrice)
      : null;

  const isImported = Boolean(raw.isImported ?? raw.is_imported);
  const baseTags = Array.isArray(raw.tags)
    ? [...raw.tags]
    : [raw.subcategory || 'Fresh Fruits'];
  if (isImported && !baseTags.includes('Imported Fruits')) {
    baseTags.push('Imported Fruits');
  }

  const vendors = Array.isArray(raw.vendors)
    ? raw.vendors.map((v) => ({
        ...v,
        price: v.price || (v.sellingPrice ? `₹${Math.round(v.sellingPrice)}` : formattedPrice),
        dataSource: v.dataSource || raw.dataSource || 'sample_seed',
      }))
    : null;

  return {
    id: String(raw.id),
    name: raw.name || raw.title || 'Unnamed Produce',
    title: raw.title || raw.name || 'Unnamed Produce',
    variety: raw.variety || null,
    originRegion: raw.originRegion || raw.origin_region || null,
    category: raw.category || 'Fruits',
    subcategory: raw.subcategory || 'Fresh Fruits',
    extraSubcategories: Array.isArray(raw.extraSubcategories) ? raw.extraSubcategories : [],
    tags: baseTags,
    assetKey: raw.assetKey || null,
    imageUrl: resolvedImgUrl,
    image: resolveImageSource(normalizedInput),
    sellingPrice: sellingNum,
    price: formattedPrice,
    originalPrice: formattedOriginal,
    unit: raw.unit || '/ kg',
    description: raw.description || '',
    discount: raw.discount || null,
    rating: raw.rating || null,
    reviews: raw.reviews || null,
    isFeatured: Boolean(raw.isFeatured ?? raw.is_featured),
    isDeal: Boolean(raw.isDeal ?? raw.is_deal),
    isOrganic: Boolean(raw.isOrganic ?? raw.is_organic),
    isSeasonal: Boolean(raw.isSeasonal ?? raw.is_seasonal),
    isBestSeller: Boolean(raw.isBestSeller ?? raw.is_best_seller),
    isImported,
    marketListings: raw.marketListings || null,
    isActive:
      raw.isActive !== undefined && raw.isActive !== null
        ? Boolean(raw.isActive)
        : !['inactive', 'deactivated'].includes(
            String(raw.status || raw.availability || '').toLowerCase()
          ),
    availability:
      raw.isActive === false ||
      ['inactive', 'deactivated'].includes(String(raw.status || raw.availability || '').toLowerCase())
        ? 'Deactivated'
        : raw.availability || 'In Stock',
    available: raw.available,
    isAvailableInLocation:
      (raw.isActive !== undefined && raw.isActive !== null
        ? Boolean(raw.isActive)
        : !['inactive', 'deactivated'].includes(
            String(raw.status || raw.availability || '').toLowerCase()
          )) &&
      (raw.isAvailableInLocation !== undefined
        ? Boolean(raw.isAvailableInLocation)
        : raw.availability !== 'Unavailable' && raw.available !== false),
    stockQuantity: raw.stockQuantity !== undefined ? Number(raw.stockQuantity) : null,
    listingId: raw.listingId || null,
    supplierId: raw.supplierId || null,
    supplier: raw.supplier || raw.supplier_name || 'Partner Market Vendor',
    marketName: raw.marketName || raw.market_name || 'Regional Market',
    marketLabel: raw.marketLabel || null,
    locationId: raw.locationId || raw.location_id || locationId,
    dataSource: raw.dataSource || 'sample_seed',
    updatedAt: raw.updatedAt || null,
    vendors,
  };
}

export const productService = {
  isLiveConfigured: () => checkLiveCatalogConfigured(),
  isBackendApiConfigured: () =>
    isValidHttpUrl(CATALOG_API_URL) || isCustomerEndpointConfigured('products', 'list'),
  isSampleFallbackAllowed: () => ALLOW_SAMPLE_FALLBACK,

  getAvailableMarkets: () => MARKETS,

  getMarketById: (locationId, marketList = MARKETS) =>
    (marketList || MARKETS).find((m) => m.id === locationId) || (marketList && marketList[0]) || MARKETS[0],

  getSidebarCategories: () => SIDEBAR_CATEGORIES,

  getExploreCategoryGroups: () => ({
    fruits: EXPLORE_FRUIT_CATEGORIES,
    vegetables: EXPLORE_VEGETABLE_CATEGORIES,
  }),

  getAllSampleProducts: (locationId = DEFAULT_MARKET_ID) =>
    resolveProductsForLocation(ALL_PRODUCTS, locationId).map((p) => ({
      ...p,
      dataSource: 'dev_sample_fallback',
    })),

  getHomepageSectionsForProducts: (products) => buildHomepageSections(products),

  getProductsBySidebarCategory: (products, categoryId) =>
    filterProductsByCategory(products, categoryId),

  getProductsByExploreCategory: (products, categoryName) =>
    filterProductsByExploreCategory(products, categoryName),

  /**
   * Local search helper (used when working over loaded product collections or fallback data).
   */
  searchProducts: (query, { products = ALL_PRODUCTS } = {}) => {
    const trimmed = (query || '').trim().toLowerCase();
    if (!trimmed) return products;

    const stemTerm = (word) => {
      if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`;
      if (word.endsWith('oes') && word.length > 4) return word.slice(0, -2);
      return word;
    };

    const queryStem = stemTerm(trimmed);

    return products.filter((item) => {
      const vendorNames = Array.isArray(item.vendors)
        ? item.vendors.map((v) => v.supplier).join(' ')
        : '';
      const fields = [
        item.name,
        item.variety,
        item.originRegion,
        item.category,
        item.subcategory,
        item.supplier,
        vendorNames,
        item.marketName,
        item.marketLabel,
        item.description,
      ];
      const fieldMatch = fields.some((val) => {
        if (typeof val !== 'string') return false;
        const lower = val.toLowerCase();
        if (lower.includes(trimmed) || (queryStem !== trimmed && lower.includes(queryStem))) {
          return true;
        }
        if (trimmed.endsWith('y') && lower.includes(`${trimmed.slice(0, -1)}ies`)) {
          return true;
        }
        return false;
      });
      const tagsMatch =
        Array.isArray(item.tags) &&
        item.tags.some((t) => {
          const tl = t.toLowerCase();
          return (
            tl.includes(trimmed) ||
            (queryStem !== trimmed && tl.includes(queryStem)) ||
            (trimmed.endsWith('y') && tl.includes(`${trimmed.slice(0, -1)}ies`))
          );
        });

      return fieldMatch || tagsMatch;
    });
  },

  queryCatalogPage: ({
    products,
    query = '',
    exploreCategory = 'All Products',
    sidebarCategoryId = null,
    page = 1,
    pageSize = 18,
  }) => {
    let scoped = products;
    if (sidebarCategoryId) {
      scoped = filterProductsByCategory(scoped, sidebarCategoryId);
    } else if (exploreCategory && exploreCategory !== 'All Products') {
      scoped = filterProductsByExploreCategory(scoped, exploreCategory);
    }

    const matched = productService.searchProducts(query, { products: scoped });
    const total = matched.length;
    const endIndex = page * pageSize;
    const items = matched.slice(0, endIndex);

    return {
      items,
      total,
      page,
      pageSize,
      hasMore: endIndex < total,
    };
  },

  /**
   * Retrieve active delivery markets dynamically from backend API if configured.
   */
  fetchMarketsAsync: async () => {
    const marketsEndpoint = isCustomerEndpointConfigured('products', 'markets')
      ? buildCustomerApiUrl('products', 'markets')
      : isValidHttpUrl(CATALOG_API_URL)
        ? `${CATALOG_API_URL.replace(/\/$/, '')}/markets`
        : null;
    if (!marketsEndpoint) {
      return { data: MARKETS, fromBackend: false, error: null };
    }
    try {
      const response = await fetch(marketsEndpoint, {
        headers: buildPublicHeaders(),
        cache: 'no-store',
      });
      if (!response.ok) {
        throw new Error(`Markets API returned HTTP ${response.status}`);
      }
      const payload = await response.json();
      const rows = Array.isArray(payload.data) ? payload.data : [];
      return {
        data: rows.length > 0 ? rows : MARKETS,
        fromBackend: rows.length > 0,
        error: null,
      };
    } catch (err) {
      return { data: MARKETS, fromBackend: false, error: err.message || 'Failed to load markets' };
    }
  },

  /**
   * Direct backend paginated/filtered product query so newly added DB items
   * appear in Explore immediately without rebuilding the frontend.
   */
  queryBackendProductsAsync: async ({
    locationId = DEFAULT_MARKET_ID,
    query = '',
    category = 'All Products',
    supplier = '',
    page = 1,
    pageSize = 18,
  }) => {
    const params = new URLSearchParams({
      location: locationId,
      page: String(page),
      limit: String(pageSize),
    });
    if (query.trim()) params.set('q', query.trim());
    if (category && category !== 'All Products') params.set('category', category);
    if (supplier) params.set('supplier', supplier);

    const url = buildCatalogEndpointUrl(params);
    if (!url) {
      return null;
    }

    const response = await fetch(url, {
      headers: buildPublicHeaders(),
      cache: 'no-store',
    });
    if (!response.ok) {
      throw new Error(`Backend query failed (HTTP ${response.status})`);
    }
    const payload = await response.json();
    const rawList = Array.isArray(payload.data) ? payload.data : [];
    const items = deduplicateProducts(
      rawList.map((item) => normalizeProductRecord(item, locationId)).filter(Boolean)
    ).filter((item) => item.isActive !== false && item.isAvailableInLocation !== false);

    return {
      items,
      total: Number(payload.total ?? items.length),
      page: Number(payload.page ?? page),
      pageSize: Number(payload.limit ?? pageSize),
      hasMore: Boolean(payload.hasMore),
      meta: payload.meta || null,
    };
  },

  /**
   * Load full market catalog from connected backend API or JSON feed.
   * Does not present catalog.json as live data; uses explicit error + optional dev fallback.
   */
  fetchCatalogAsync: async ({ locationId = DEFAULT_MARKET_ID } = {}) => {
    if (checkLiveCatalogConfigured()) {
      try {
        const endpoint =
          buildCatalogEndpointUrl(
            new URLSearchParams({ location: locationId, limit: '5000' })
          ) || CATALOG_FEED_URL;

        const response = await fetch(endpoint, {
          headers: buildPublicHeaders(),
          cache: 'no-store',
        });
        if (!response.ok) {
          throw new Error(`Catalog API returned HTTP ${response.status}`);
        }
        const payload = await response.json();
        const rawList = Array.isArray(payload) ? payload : payload.data || payload.items || [];
        const normalized = deduplicateProducts(
          rawList.map((item) => normalizeProductRecord(item, locationId)).filter(Boolean)
        );
        const resolved = resolveProductsForLocation(normalized, locationId);

        const apiMeta = payload.meta || {};
        const liveVendorItems = Number(
          apiMeta.liveVendorItems ??
            resolved.filter((p) => p.dataSource && p.dataSource !== 'sample_seed').length
        );
        const lastUpdatedAt = apiMeta.lastUpdatedAt || new Date().toISOString();

        return {
          data: resolved,
          error: null,
          metadata: {
            source: 'backend_api',
            backendConnected: true,
            isVerifiedLiveSource: liveVendorItems > 0,
            liveVendorItems,
            sampleSeedItems: resolved.length - liveVendorItems,
            locationId,
            totalAvailable: resolved.length,
            lastUpdatedAt,
            notice:
              liveVendorItems > 0
                ? `Connected Backend (${liveVendorItems} live vendor + ${resolved.length - liveVendorItems} seeded items)`
                : `Connected SQLite Backend (${resolved.length} seeded items • awaiting external vendor feed)`,
          },
        };
      } catch (err) {
        if (!ALLOW_SAMPLE_FALLBACK) {
          return {
            data: [],
            error: err.message || 'Catalog backend unreachable',
            metadata: {
              source: 'backend_error',
              backendConnected: false,
              isVerifiedLiveSource: false,
              liveVendorItems: 0,
              sampleSeedItems: 0,
              locationId,
              totalAvailable: 0,
              lastUpdatedAt: null,
              notice: `Backend unreachable: ${err.message}`,
            },
          };
        }

        const fallbackData = productService.getAllSampleProducts(locationId);
        return {
          data: fallbackData,
          error: `Backend unreachable (${err.message}). Showing clearly labelled dev sample fallback.`,
          metadata: {
            source: 'dev_sample_fallback',
            backendConnected: false,
            isVerifiedLiveSource: false,
            liveVendorItems: 0,
            sampleSeedItems: fallbackData.length,
            locationId,
            totalAvailable: fallbackData.length,
            lastUpdatedAt: null,
            notice: `Dev Sample Fallback (${fallbackData.length} offline items) • Backend unreachable`,
          },
        };
      }
    }

    if (!ALLOW_SAMPLE_FALLBACK) {
      return {
        data: [],
        error: 'Catalog backend API URL is not configured (EXPO_PUBLIC_CATALOG_API_URL).',
        metadata: {
          source: 'unconfigured',
          backendConnected: false,
          isVerifiedLiveSource: false,
          liveVendorItems: 0,
          sampleSeedItems: 0,
          locationId,
          totalAvailable: 0,
          lastUpdatedAt: null,
          notice: 'No backend URL configured (production strict mode)',
        },
      };
    }

    const sampleProducts = productService.getAllSampleProducts(locationId);
    return {
      data: sampleProducts,
      error: null,
      metadata: {
        source: 'dev_sample_fallback',
        backendConnected: false,
        isVerifiedLiveSource: false,
        liveVendorItems: 0,
        sampleSeedItems: sampleProducts.length,
        locationId,
        totalAvailable: sampleProducts.length,
        lastUpdatedAt: null,
        notice: 'Dev Sample Fallback (catalog.json) • Not live vendor stock',
      },
    };
  },

  /**
   * Privileged vendor/admin catalog creation helper requiring caller-supplied auth token.
   */
  createProductAsync: async (productPayload, { authToken } = {}) => {
    if (!isValidHttpUrl(CATALOG_API_URL)) {
      return {
        data: null,
        error: {
          message: 'Catalog API URL is not configured (EXPO_PUBLIC_CATALOG_API_URL).',
        },
      };
    }
    if (!authToken) {
      return {
        data: null,
        error: {
          message: 'Unauthorized: admin or vendor Bearer token is required to modify catalog records.',
        },
      };
    }

    try {
      const response = await fetch(`${CATALOG_API_URL.replace(/\/$/, '')}/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(productPayload),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || `Failed to create product (HTTP ${response.status})`);
      }
      return { data: normalizeProductRecord(payload.data || payload), error: null };
    } catch (err) {
      return { data: null, error: { message: err.message || 'Failed to create product' } };
    }
  },
};

export default productService;
