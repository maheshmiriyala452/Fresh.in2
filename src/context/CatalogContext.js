import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { AppState } from 'react-native';
import { DEFAULT_MARKET_ID, MARKETS } from '../data/productsData';
import { productService } from '../services/productService';

export const CatalogContext = createContext(null);

export function CatalogProvider({ children }) {
  const [selectedLocationId, setSelectedLocationId] = useState(DEFAULT_MARKET_ID);
  const [availableLocations, setAvailableLocations] = useState(MARKETS);
  const [products, setProducts] = useState(() =>
    productService.isLiveConfigured()
      ? []
      : productService.isSampleFallbackAllowed()
        ? productService.getAllSampleProducts(DEFAULT_MARKET_ID)
        : []
  );
  const [isLoading, setIsLoading] = useState(() => productService.isLiveConfigured());
  const [catalogError, setCatalogError] = useState(null);
  const [catalogMeta, setCatalogMeta] = useState(() => ({
    source: productService.isLiveConfigured() ? 'backend_api' : 'dev_sample_fallback',
    backendConnected: false,
    isVerifiedLiveSource: false,
    liveVendorItems: 0,
    sampleSeedItems: 0,
    locationId: DEFAULT_MARKET_ID,
    totalAvailable: 0,
    lastUpdatedAt: null,
    notice: productService.isLiveConfigured()
      ? 'Loading live catalog...'
      : 'Dev Sample Fallback (catalog.json) • Not live vendor stock',
  }));

  const loadMarkets = useCallback(async () => {
    const res = await productService.fetchMarketsAsync();
    if (Array.isArray(res.data) && res.data.length > 0) {
      setAvailableLocations(res.data);
    }
  }, []);

  const lastSyncRef = React.useRef(0);
  const requestSeqRef = React.useRef(0);

  const loadCatalog = useCallback(async (locationId, { silent = false } = {}) => {
    const requestId = ++requestSeqRef.current;
    if (!silent) {
      setIsLoading(true);
    }
    setCatalogError(null);
    const { data, error, metadata } = await productService.fetchCatalogAsync({ locationId });
    if (requestId !== requestSeqRef.current) {
      return;
    }
    setProducts(data);
    setCatalogError(error);
    setCatalogMeta(metadata);
    lastSyncRef.current = Date.now();
    if (!silent) {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMarkets();
  }, [loadMarkets]);

  useEffect(() => {
    loadCatalog(selectedLocationId);
  }, [selectedLocationId, loadCatalog]);

  // Keep Customer Portal catalog synchronized on web tab/window focus and RN AppState resume
  useEffect(() => {
    if (!productService.isLiveConfigured()) {
      return undefined;
    }
    const triggerSilentSync = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      if (Date.now() - lastSyncRef.current < 1500) {
        return;
      }
      loadCatalog(selectedLocationId, { silent: true });
    };

    const hasWindow = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
    if (hasWindow) {
      window.addEventListener('focus', triggerSilentSync);
    }
    const hasDocument =
      typeof document !== 'undefined' && typeof document.addEventListener === 'function';
    if (hasDocument) {
      document.addEventListener('visibilitychange', triggerSilentSync);
    }
    const appStateSubscription =
      AppState && typeof AppState.addEventListener === 'function'
        ? AppState.addEventListener('change', (nextState) => {
            if (nextState === 'active') {
              triggerSilentSync();
            }
          })
        : null;

    return () => {
      if (hasWindow) {
        window.removeEventListener('focus', triggerSilentSync);
      }
      if (hasDocument) {
        document.removeEventListener('visibilitychange', triggerSilentSync);
      }
      if (appStateSubscription && typeof appStateSubscription.remove === 'function') {
        appStateSubscription.remove();
      }
    };
  }, [selectedLocationId, loadCatalog]);

  const selectedLocation = useMemo(
    () => productService.getMarketById(selectedLocationId, availableLocations),
    [selectedLocationId, availableLocations]
  );

  const homepageSections = useMemo(
    () => productService.getHomepageSectionsForProducts(products),
    [products]
  );

  const setLocationById = useCallback((locationId) => {
    setSelectedLocationId(locationId);
  }, []);

  const refreshAll = useCallback(
    async ({ silent = false } = {}) => {
      await Promise.all([loadMarkets(), loadCatalog(selectedLocationId, { silent })]);
    },
    [loadMarkets, loadCatalog, selectedLocationId]
  );

  const getProductById = useCallback(
    (id) => products.find((p) => p.id === id) || null,
    [products]
  );

  const registerLocationProducts = useCallback(
    (locationId, fetchedItems) => {
      if (locationId !== selectedLocationId || !Array.isArray(fetchedItems) || fetchedItems.length === 0) {
        return;
      }
      setProducts((prev) => {
        const fetchedById = new Map(fetchedItems.filter((i) => i && i.id).map((i) => [i.id, i]));
        let changed = false;
        const merged = prev.map((existing) => {
          const fresh = fetchedById.get(existing.id);
          if (!fresh) return existing;
          fetchedById.delete(existing.id);
          const existingTs = existing.updatedAt ? Date.parse(existing.updatedAt) : NaN;
          const freshTs = fresh.updatedAt ? Date.parse(fresh.updatedAt) : NaN;
          if (Number.isFinite(existingTs) && Number.isFinite(freshTs) && freshTs < existingTs) {
            return existing;
          }
          if (
            fresh.price !== existing.price ||
            fresh.sellingPrice !== existing.sellingPrice ||
            fresh.originalPrice !== existing.originalPrice ||
            fresh.updatedAt !== existing.updatedAt ||
            fresh.name !== existing.name ||
            fresh.stockQuantity !== existing.stockQuantity
          ) {
            changed = true;
            return fresh;
          }
          return existing;
        });
        if (fetchedById.size > 0) {
          changed = true;
          merged.push(...fetchedById.values());
        }
        return changed ? merged : prev;
      });
    },
    [selectedLocationId]
  );

  const value = useMemo(
    () => ({
      products,
      homepageSections,
      selectedLocationId,
      selectedLocation,
      availableLocations,
      isLoading,
      catalogError,
      catalogMeta,
      setLocationById,
      refreshCatalog: refreshAll,
      getProductById,
      registerLocationProducts,
    }),
    [
      products,
      homepageSections,
      selectedLocationId,
      selectedLocation,
      availableLocations,
      isLoading,
      catalogError,
      catalogMeta,
      setLocationById,
      refreshAll,
      getProductById,
      registerLocationProducts,
    ]
  );

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const ctx = useContext(CatalogContext);
  if (!ctx) {
    throw new Error('useCatalog must be used within a CatalogProvider');
  }
  return ctx;
}

export default CatalogContext;
