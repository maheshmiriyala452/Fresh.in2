import React, { createContext, useContext, useState, useMemo, useCallback } from 'react';
import { CatalogContext } from './CatalogContext';

export const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  const [wishlistItems, setWishlistItems] = useState([]);
  const catalogCtx = useContext(CatalogContext);
  const getCatalogProductById = catalogCtx?.getProductById;

  const syncedWishlistItems = useMemo(() => {
    if (!getCatalogProductById) return wishlistItems;
    return wishlistItems.map((item) => {
      const live = getCatalogProductById(item.id);
      return live ? { ...item, ...live } : item;
    });
  }, [wishlistItems, getCatalogProductById]);

  const wishlistIds = useMemo(
    () => new Set(syncedWishlistItems.map((item) => item.id)),
    [syncedWishlistItems]
  );

  const isWishlisted = useCallback(
    (productId) => wishlistIds.has(productId),
    [wishlistIds]
  );

  const toggleWishlist = useCallback((product) => {
    if (!product || !product.id) return false;
    let added = false;
    setWishlistItems((prev) => {
      const exists = prev.some((item) => item.id === product.id);
      if (exists) {
        added = false;
        return prev.filter((item) => item.id !== product.id);
      }
      added = true;
      return [...prev, product];
    });
    return added;
  }, []);

  const removeFromWishlist = useCallback((productId) => {
    setWishlistItems((prev) => prev.filter((item) => item.id !== productId));
  }, []);

  const clearWishlist = useCallback(() => {
    setWishlistItems([]);
  }, []);

  const value = useMemo(
    () => ({
      wishlistItems: syncedWishlistItems,
      wishlistIds,
      wishlistCount: syncedWishlistItems.length,
      isWishlisted,
      toggleWishlist,
      removeFromWishlist,
      clearWishlist,
    }),
    [
      syncedWishlistItems,
      wishlistIds,
      isWishlisted,
      toggleWishlist,
      removeFromWishlist,
      clearWishlist,
    ]
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) {
    throw new Error('useWishlist must be used within a WishlistProvider');
  }
  return ctx;
}

export default WishlistContext;
