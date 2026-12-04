import React, { createContext, useContext, useState, useMemo, useCallback } from 'react';
import { CatalogContext } from './CatalogContext';

export const CartContext = createContext(null);

export function parsePriceValue(price) {
  if (typeof price === 'number') return price;
  if (typeof price !== 'string') return 0;
  const numeric = parseFloat(price.replace(/[^\d.]/g, ''));
  return Number.isNaN(numeric) ? 0 : numeric;
}

export function CartProvider({ children }) {
  const [cartItems, setCartItems] = useState([]);
  const catalogCtx = useContext(CatalogContext);
  const getCatalogProductById = catalogCtx?.getProductById;

  const addToCart = useCallback((product, quantityToAdd = 1) => {
    if (!product || !product.id) return;
    setCartItems((prev) => {
      const existing = prev.find((item) => item.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + quantityToAdd }
            : item
        );
      }
      return [...prev, { ...product, quantity: quantityToAdd }];
    });
  }, []);

  const increaseQuantity = useCallback((productId) => {
    setCartItems((prev) =>
      prev.map((item) =>
        item.id === productId ? { ...item, quantity: item.quantity + 1 } : item
      )
    );
  }, []);

  const decreaseQuantity = useCallback((productId) => {
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.id === productId ? { ...item, quantity: item.quantity - 1 } : item
        )
        .filter((item) => item.quantity > 0)
    );
  }, []);

  const removeFromCart = useCallback((productId) => {
    setCartItems((prev) => prev.filter((item) => item.id !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCartItems([]);
  }, []);

  const syncedCartItems = useMemo(() => {
    if (!getCatalogProductById) return cartItems;
    return cartItems.map((item) => {
      const live = getCatalogProductById(item.id);
      if (!live) return item;
      const matchedVendor =
        item.supplierId && Array.isArray(live.vendors)
          ? live.vendors.find((v) => v.supplierId === item.supplierId)
          : null;
      return {
        ...item,
        ...live,
        ...(matchedVendor || {}),
        quantity: item.quantity,
      };
    });
  }, [cartItems, getCatalogProductById]);

  const totalItems = useMemo(
    () => syncedCartItems.reduce((sum, item) => sum + item.quantity, 0),
    [syncedCartItems]
  );

  const subtotalAmount = useMemo(
    () =>
      syncedCartItems.reduce(
        (sum, item) => sum + parsePriceValue(item.price) * item.quantity,
        0
      ),
    [syncedCartItems]
  );

  const totalSavings = useMemo(
    () =>
      syncedCartItems.reduce((sum, item) => {
        const current = parsePriceValue(item.price);
        const orig = item.originalPrice ? parsePriceValue(item.originalPrice) : current;
        return sum + Math.max(0, orig - current) * item.quantity;
      }, 0),
    [syncedCartItems]
  );

  const value = useMemo(
    () => ({
      cartItems: syncedCartItems,
      totalItems,
      subtotalAmount,
      totalSavings,
      addToCart,
      increaseQuantity,
      decreaseQuantity,
      removeFromCart,
      clearCart,
    }),
    [
      syncedCartItems,
      totalItems,
      subtotalAmount,
      totalSavings,
      addToCart,
      increaseQuantity,
      decreaseQuantity,
      removeFromCart,
      clearCart,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return ctx;
}

export default CartContext;
