// Centralized scalable catalog engine for Fresh.in.
// Base catalog data is externalized in ./catalog.json so new varieties can be added
// in JSON or fetched from EXPO_PUBLIC_CATALOG_API_URL / EXPO_PUBLIC_CATALOG_FEED_URL
// with no frontend code changes and no hardcoded product count ceiling.

import catalogFeed from './catalog.json';
import { resolveImageSource } from './imageRegistry';

export const MARKETS = [
  {
    id: 'hyd',
    city: 'Hyderabad',
    state: 'TS',
    label: 'Hyderabad, TS',
    hubName: 'Gudimalkapur & Bowenpally Mandi',
  },
  {
    id: 'blr',
    city: 'Bengaluru',
    state: 'KA',
    label: 'Bengaluru, KA',
    hubName: 'KR Market & Yeshwanthpur Hub',
  },
  {
    id: 'mum',
    city: 'Mumbai',
    state: 'MH',
    label: 'Mumbai, MH',
    hubName: 'Vashi APMC Market',
  },
  {
    id: 'del',
    city: 'New Delhi',
    state: 'DL',
    label: 'New Delhi, DL',
    hubName: 'Azadpur Wholesale Mandi',
  },
  {
    id: 'chn',
    city: 'Chennai',
    state: 'TN',
    label: 'Chennai, TN',
    hubName: 'Koyambedu Produce Market',
  },
];

export const DEFAULT_MARKET_ID = 'hyd';

export const SIDEBAR_CATEGORIES = [
  { id: '1', name: 'Home', icon: 'home-outline', isHome: true },
  { id: '2', name: 'All Products', icon: 'apps-outline' },
  { id: '3', name: 'Fresh Fruits', icon: 'nutrition-outline' },
  { id: '4', name: 'Seasonal Fruits', icon: 'sunny-outline' },
  { id: '5', name: 'Organic Fruits', icon: 'leaf-outline' },
  { id: '6', name: 'Exotic Fruits', icon: 'sparkles-outline' },
  { id: '7', name: 'Fresh Vegetables', icon: 'basket-outline' },
  { id: '8', name: 'Leafy Vegetables', icon: 'flower-outline' },
  { id: '9', name: 'Root Vegetables', icon: 'layers-outline' },
  { id: '10', name: 'Cruciferous Vegetables', icon: 'shapes-outline' },
  { id: '11', name: 'Organic Vegetables', icon: 'earth-outline' },
  { id: '12', name: 'Seasonal Vegetables', icon: 'partly-sunny-outline' },
  { id: '13', name: 'Dry Fruits', icon: 'bag-handle-outline' },
  { id: '14', name: 'Fruit Combos', icon: 'gift-outline' },
  { id: '15', name: 'Best Sellers & Offers', icon: 'pricetags-outline' },
];

export const EXPLORE_FRUIT_CATEGORIES = [
  { id: 'ef-1', name: 'Fresh Fruits', icon: 'nutrition-outline' },
  { id: 'ef-2', name: 'Seasonal Fruits', icon: 'sunny-outline' },
  { id: 'ef-3', name: 'Organic Fruits', icon: 'leaf-outline' },
  { id: 'ef-4', name: 'Exotic Fruits', icon: 'sparkles-outline' },
  { id: 'ef-11', name: 'Imported Fruits', icon: 'airplane-outline' },
  { id: 'ef-5', name: 'Citrus Fruits', icon: 'sunny-sharp' },
  { id: 'ef-6', name: 'Tropical Fruits', icon: 'flame-outline' },
  { id: 'ef-7', name: 'Berries', icon: 'heart-outline' },
  { id: 'ef-8', name: 'Melons', icon: 'ellipse-outline' },
  { id: 'ef-9', name: 'Dry Fruits', icon: 'bag-handle-outline' },
  { id: 'ef-10', name: 'Regional Fruits', icon: 'location-outline' },
];

export const EXPLORE_VEGETABLE_CATEGORIES = [
  { id: 'ev-1', name: 'Fresh Vegetables', icon: 'basket-outline' },
  { id: 'ev-2', name: 'Leafy Vegetables', icon: 'flower-outline' },
  { id: 'ev-3', name: 'Root Vegetables', icon: 'layers-outline' },
  { id: 'ev-4', name: 'Cruciferous Vegetables', icon: 'shapes-outline' },
  { id: 'ev-5', name: 'Organic Vegetables', icon: 'earth-outline' },
  { id: 'ev-6', name: 'Seasonal Vegetables', icon: 'partly-sunny-outline' },
  { id: 'ev-7', name: 'Gourds', icon: 'leaf-outline' },
  { id: 'ev-8', name: 'Beans and Legumes', icon: 'grid-outline' },
  { id: 'ev-9', name: 'Exotic Vegetables', icon: 'sparkles-outline' },
  { id: 'ev-10', name: 'Regional Vegetables', icon: 'location-outline' },
  { id: 'ev-11', name: 'Other Vegetables', icon: 'cube-outline' },
];

/**
 * Prevent duplicate products and duplicate (name + variety) entries across local and remote feeds.
 */
export function deduplicateProducts(products = []) {
  const seenIds = new Set();
  const seenVarieties = new Set();
  const unique = [];

  for (const item of products) {
    if (!item || !item.id) continue;
    const idKey = String(item.id).trim();
    const nameKey = String(item.name || item.title || '').trim().toLowerCase();
    const varietyKey = String(item.variety || '').trim().toLowerCase();
    const compositeKey = `${nameKey}::${varietyKey}`;

    if (seenIds.has(idKey)) continue;
    if (nameKey && seenVarieties.has(compositeKey)) continue;

    seenIds.add(idKey);
    if (nameKey) seenVarieties.add(compositeKey);
    unique.push(item);
  }

  return unique;
}

export function hydrateCatalogEntry(raw) {
  if (!raw) return null;
  return {
    ...raw,
    image: resolveImageSource(raw),
  };
}

export const ALL_PRODUCTS = deduplicateProducts(
  (Array.isArray(catalogFeed) ? catalogFeed : []).map(hydrateCatalogEntry).filter(Boolean)
);

/**
 * Resolve a product list for a specific market/location ID.
 * Only products confirmed available in that market listing or explicit location match are returned.
 */
export function resolveProductsForLocation(
  products,
  locationId = DEFAULT_MARKET_ID,
  { includeUnavailable = false } = {}
) {
  const mapped = deduplicateProducts(products).map((product) => {
    const isActive = product.isActive !== false;

    if (product.marketListings && typeof product.marketListings === 'object') {
      const listing = product.marketListings[locationId];
      if (!listing) {
        return {
          ...product,
          isActive,
          locationId,
          isAvailableInLocation: false,
          availability: isActive ? 'Unavailable' : 'Deactivated',
        };
      }

      return {
        ...product,
        isActive,
        locationId,
        isAvailableInLocation: isActive && Boolean(listing.available),
        price: listing.price || product.price,
        originalPrice:
          listing.originalPrice !== undefined ? listing.originalPrice : product.originalPrice,
        availability: !isActive ? 'Deactivated' : listing.availability || product.availability,
        supplier: listing.supplier,
        marketName: listing.market,
      };
    }

    const locationConfirmed =
      !product.locationId || product.locationId === 'all' || product.locationId === locationId;

    return {
      ...product,
      isActive,
      locationId,
      isAvailableInLocation:
        isActive &&
        locationConfirmed &&
        product.available !== false &&
        product.availability !== 'Unavailable',
      availability: !isActive ? 'Deactivated' : product.availability,
      supplier: product.supplier || 'Fresh.in Partner Farm',
      marketName: product.marketName || 'Regional Distribution Hub',
    };
  });

  return includeUnavailable ? mapped : mapped.filter((p) => p.isAvailableInLocation && p.isActive !== false);
}

export const FEATURED_FRUITS = ALL_PRODUCTS.filter((p) => p.isFeatured);
export const BEST_DEALS = ALL_PRODUCTS.filter((p) => p.isDeal);

export function filterProductsByCategory(products, categoryId) {
  switch (categoryId) {
    case '1':
    case '2':
      return products;
    case '3':
      return products.filter(
        (p) =>
          p.subcategory === 'Fresh Fruits' ||
          (p.extraSubcategories && p.extraSubcategories.includes('Fresh Fruits')) ||
          (p.tags && p.tags.includes('Fresh Fruits'))
      );
    case '4':
      return products.filter((p) => p.category === 'Fruits' && p.isSeasonal);
    case '5':
      return products.filter((p) => p.category === 'Fruits' && p.isOrganic);
    case '6':
      return products.filter(
        (p) =>
          p.subcategory === 'Exotic Fruits' ||
          (p.extraSubcategories && p.extraSubcategories.includes('Exotic Fruits')) ||
          (p.tags && p.tags.includes('Exotic Fruits'))
      );
    case '7':
      return products.filter(
        (p) =>
          p.subcategory === 'Fresh Vegetables' ||
          (p.extraSubcategories && p.extraSubcategories.includes('Fresh Vegetables')) ||
          (p.tags && p.tags.includes('Fresh Vegetables'))
      );
    case '8':
      return products.filter((p) => p.subcategory === 'Leafy Vegetables');
    case '9':
      return products.filter(
        (p) =>
          p.subcategory === 'Root Vegetables' ||
          (p.extraSubcategories && p.extraSubcategories.includes('Root Vegetables')) ||
          (p.tags && p.tags.includes('Root Vegetables'))
      );
    case '10':
      return products.filter((p) => p.subcategory === 'Cruciferous Vegetables');
    case '11':
      return products.filter((p) => p.category === 'Vegetables' && p.isOrganic);
    case '12':
      return products.filter((p) => p.category === 'Vegetables' && p.isSeasonal);
    case '13':
      return products.filter((p) => p.subcategory === 'Dry Fruits');
    case '14':
      return products.filter((p) => p.subcategory === 'Fruit Combos');
    case '15':
      return products.filter((p) => p.isBestSeller || Boolean(p.discount));
    default:
      return products;
  }
}

export function filterProductsByExploreCategory(products, categoryName) {
  if (!categoryName || categoryName === 'All Products') return products;
  switch (categoryName) {
    case 'Seasonal Fruits':
      return products.filter((p) => p.category === 'Fruits' && p.isSeasonal);
    case 'Organic Fruits':
      return products.filter((p) => p.category === 'Fruits' && p.isOrganic);
    case 'Imported Fruits':
      return products.filter(
        (p) =>
          p.category === 'Fruits' &&
          (p.isImported ||
            (p.extraSubcategories && p.extraSubcategories.includes('Imported Fruits')) ||
            (p.tags && p.tags.includes('Imported Fruits')))
      );
    case 'Organic Vegetables':
      return products.filter((p) => p.category === 'Vegetables' && p.isOrganic);
    case 'Seasonal Vegetables':
      return products.filter((p) => p.category === 'Vegetables' && p.isSeasonal);
    default:
      return products.filter(
        (p) =>
          p.subcategory === categoryName ||
          (p.extraSubcategories && p.extraSubcategories.includes(categoryName)) ||
          (p.tags && p.tags.includes(categoryName))
      );
  }
}

export function buildHomepageSections(locationProducts) {
  return [
    { key: 'featured', title: 'Featured Fruits', categoryId: '1', layout: 'row3', items: locationProducts.filter((p) => p.isFeatured) },
    { key: 'fresh_fruits', title: 'Fresh Fruits', categoryId: '3', layout: 'carousel', items: filterProductsByCategory(locationProducts, '3') },
    { key: 'seasonal_fruits', title: 'Seasonal Fruits', categoryId: '4', layout: 'carousel', items: filterProductsByCategory(locationProducts, '4') },
    { key: 'organic_fruits', title: 'Organic Fruits', categoryId: '5', layout: 'carousel', items: filterProductsByCategory(locationProducts, '5') },
    { key: 'exotic_fruits', title: 'Exotic Fruits', categoryId: '6', layout: 'carousel', items: filterProductsByCategory(locationProducts, '6') },
    { key: 'fresh_vegetables', title: 'Fresh Vegetables', categoryId: '7', layout: 'carousel', items: filterProductsByCategory(locationProducts, '7') },
    { key: 'leafy_vegetables', title: 'Leafy Vegetables', categoryId: '8', layout: 'carousel', items: filterProductsByCategory(locationProducts, '8') },
    { key: 'root_vegetables', title: 'Root Vegetables', categoryId: '9', layout: 'carousel', items: filterProductsByCategory(locationProducts, '9') },
    { key: 'cruciferous_vegetables', title: 'Cruciferous Vegetables', categoryId: '10', layout: 'carousel', items: filterProductsByCategory(locationProducts, '10') },
    { key: 'organic_vegetables', title: 'Organic Vegetables', categoryId: '11', layout: 'carousel', items: filterProductsByCategory(locationProducts, '11') },
    { key: 'seasonal_vegetables', title: 'Seasonal Vegetables', categoryId: '12', layout: 'carousel', items: filterProductsByCategory(locationProducts, '12') },
    { key: 'dry_fruits', title: 'Dry Fruits', categoryId: '13', layout: 'carousel', items: filterProductsByCategory(locationProducts, '13') },
    { key: 'fruit_combos', title: 'Fruit Combos', categoryId: '14', layout: 'row3', items: filterProductsByCategory(locationProducts, '14') },
    { key: 'best_sellers', title: 'Best Sellers', categoryId: '15', layout: 'carousel', items: locationProducts.filter((p) => p.isBestSeller) },
    {
      key: 'best_deals',
      title: 'Best Deals and Offers',
      hasBolt: true,
      categoryId: '15',
      layout: 'carousel',
      isDeal: true,
      items: [
        ...locationProducts.filter((p) => p.isDeal),
        ...locationProducts.filter((p) => p.discount && !p.isDeal),
      ],
    },
  ].filter((sec) => sec.items.length > 0);
}

export const HOMEPAGE_PRODUCT_SECTIONS = buildHomepageSections(
  resolveProductsForLocation(ALL_PRODUCTS, DEFAULT_MARKET_ID)
);
