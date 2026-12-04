import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import {
  INITIAL_ADMIN_PROFILE,
  INITIAL_STORE_SETTINGS,
  INITIAL_CATEGORIES,
  INITIAL_PRODUCTS,
  INITIAL_CUSTOMERS,
  INITIAL_ORDERS,
  INITIAL_STOCK_LOGS,
  INITIAL_COUPONS,
  DELIVERY_PARTNERS,
} from '../data/mockAdminData';
import { isAdminBackendConfigured } from '../services/adminApiConfig.js';
import { adminAuthService } from '../services/adminAuthService.js';
import {
  productService,
  deriveAvailabilityFromStock,
  normalizeBackendProduct,
} from '../services/productService.js';
import { categoryService } from '../services/categoryService.js';
import { orderService } from '../services/orderService.js';
import { customerService } from '../services/customerService.js';
import { inventoryService } from '../services/inventoryService.js';
import { couponService } from '../services/couponService.js';
import { deliveryService } from '../services/deliveryService.js';
import { settingsService } from '../services/settingsService.js';

const AdminContext = createContext(null);

export function AdminProvider({ children }) {
  const backendEnabled = isAdminBackendConfigured();

  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('freshin_admin_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  // Never simulate authentication client-side; require real backend session confirmation.
  const [authChecking, setAuthChecking] = useState(() => adminAuthService.isBackendReady());
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [backendConnected, setBackendConnected] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState(null);

  const [adminProfile, setAdminProfile] = useState(INITIAL_ADMIN_PROFILE);
  const [storeSettings, setStoreSettings] = useState(INITIAL_STORE_SETTINGS);
  const [products, setProducts] = useState(() =>
    INITIAL_PRODUCTS.map(normalizeBackendProduct).filter(Boolean)
  );
  const [categories, setCategories] = useState(INITIAL_CATEGORIES);
  const [orders, setOrders] = useState(INITIAL_ORDERS);
  const [customers, setCustomers] = useState(INITIAL_CUSTOMERS);
  const [stockLogs, setStockLogs] = useState(INITIAL_STOCK_LOGS);
  const [coupons, setCoupons] = useState(INITIAL_COUPONS);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('freshin_admin_theme', theme);
    } catch {
      // Ignore storage privacy restrictions
    }
  }, [theme]);

  const showToast = useCallback((message, type = 'success') => {
    const id = Date.now();
    setToast({ id, message, type });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3400);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const loadLiveBackendData = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [prodRes, ordRes, custRes] = await Promise.all([
        productService.listProducts(() => INITIAL_PRODUCTS),
        orderService.listOrders(() => INITIAL_ORDERS),
        customerService.listCustomers(() => INITIAL_CUSTOMERS),
      ]);
      setProducts(prodRes.data || []);
      if (ordRes.ok && Array.isArray(ordRes.data)) {
        setOrders(ordRes.data);
      }
      if (custRes.ok && Array.isArray(custRes.data)) {
        setCustomers(custRes.data);
      }
      setBackendConnected(prodRes.source === 'backend');
    } catch (err) {
      setBackendConnected(false);
      setCatalogError(err?.message || 'Unable to synchronize catalog with backend.');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!adminAuthService.isBackendReady()) {
      setAuthChecking(false);
      setIsAuthenticated(false);
      setBackendConnected(false);
      return;
    }

    let cancelled = false;
    setAuthChecking(true);
    adminAuthService.checkSession().then(async (session) => {
      if (cancelled) return;
      if (session.authenticated) {
        if (session.profile) {
          setAdminProfile((prev) => ({ ...prev, ...session.profile }));
        }
        setIsAuthenticated(true);
        await loadLiveBackendData();
      } else {
        setIsAuthenticated(false);
      }
      setAuthChecking(false);
    });

    return () => {
      cancelled = true;
    };
  }, [loadLiveBackendData]);

  const categoriesWithCounts = useMemo(() => {
    return categories.map((cat) => ({
      ...cat,
      productCount: products.filter(
        (p) => p.category === cat.name || p.subcategory === cat.name || p.group === cat.group
      ).length,
    }));
  }, [categories, products]);

  const dashboardStats = useMemo(() => {
    const nonCancelled = orders.filter((o) => o.orderStatus !== 'Cancelled');
    const totalRevenue = nonCancelled.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
    const pendingOrders = orders.filter((o) =>
      ['Pending', 'Confirmed', 'Processing', 'Packed'].includes(o.orderStatus)
    ).length;
    const lowStockProducts = products.filter(
      (p) =>
        p.availability === 'Low Stock' ||
        p.availability === 'Out of Stock' ||
        p.stock <= (p.lowStockThreshold || 20)
    ).length;
    return {
      totalRevenue,
      totalOrders: orders.length,
      totalProducts: products.length,
      totalCustomers: customers.length,
      pendingOrders,
      lowStockProducts,
    };
  }, [orders, products, customers]);

  const addProduct = useCallback(
    async (form) => {
      let resolvedImageUrl = form.imageUrl || null;
      if (backendEnabled && typeof form.image === 'string' && form.image.startsWith('data:image/')) {
        resolvedImageUrl = await productService.uploadImage({
          filename: form.imageFilename || 'upload.png',
          base64: form.image,
        });
      }

      const res = await productService.createProduct({
        ...form,
        imageUrl: resolvedImageUrl,
      });

      const created = res?.data || normalizeBackendProduct(form);
      const syncedToBackend = res?.source === 'backend' && !res?.pendingBackendIntegration;
      if (syncedToBackend) {
        await loadLiveBackendData();
        showToast(`Added "${created?.name || form.name}" to backend catalog`);
      } else {
        const localCreated = {
          ...created,
          id: created?.id || `PRD-${Math.floor(1000 + Math.random() * 9000)}`,
          soldCount: 0,
        };
        setProducts((prev) => [localCreated, ...prev]);
        showToast(
          `Added "${created?.name || form.name}" locally only — backend product API required to sync`,
          'info'
        );
      }
      return {
        ...(created || {}),
        syncedToBackend,
        pendingBackendIntegration: !syncedToBackend,
      };
    },
    [backendEnabled, loadLiveBackendData, showToast]
  );

  const updateProduct = useCallback(
    async (id, patch) => {
      let resolvedImageUrl = patch.imageUrl;
      if (backendEnabled && typeof patch.image === 'string' && patch.image.startsWith('data:image/')) {
        resolvedImageUrl = await productService.uploadImage({
          filename: patch.imageFilename || 'upload.png',
          base64: patch.image,
        });
      } else if (typeof patch.image === 'string' && patch.image.startsWith('http')) {
        resolvedImageUrl = patch.image;
      }

      const res = await productService.updateProduct(id, {
        ...patch,
        ...(resolvedImageUrl !== undefined ? { imageUrl: resolvedImageUrl } : {}),
      });

      const updated = res?.data;
      const syncedToBackend = res?.source === 'backend' && !res?.pendingBackendIntegration;
      setProducts((prev) =>
        prev.map((p) => (p.id === id ? { ...p, ...(updated || normalizeBackendProduct({ ...p, ...patch })) } : p))
      );
      if (syncedToBackend) {
        await loadLiveBackendData();
        showToast(`Saved "${updated?.name || patch.name}" to backend`);
      } else {
        showToast(
          `Updated "${updated?.name || patch.name}" locally only — backend product API required to sync with Customer Portal`,
          'info'
        );
      }
      return {
        ...(updated || {}),
        syncedToBackend,
        pendingBackendIntegration: !syncedToBackend,
        source: res?.source || 'local_mock',
      };
    },
    [backendEnabled, loadLiveBackendData, showToast]
  );

  const deleteProduct = useCallback(
    async (id) => {
      const target = products.find((p) => p.id === id);
      const res = await productService.deleteProduct(id);
      const syncedToBackend = res?.source === 'backend' && !res?.pendingBackendIntegration;
      setProducts((prev) => prev.filter((p) => p.id !== id));
      showToast(
        syncedToBackend
          ? `Deleted "${target?.name || id}"`
          : `Removed "${target?.name || id}" locally only — backend product API required to sync`,
        'info'
      );
    },
    [products, showToast]
  );

  const addCategory = useCallback(
    async (form) => {
      const created = {
        ...form,
        id: `cat-${Date.now()}`,
        subcategories: Array.isArray(form.subcategories) ? form.subcategories : [],
        productCount: 0,
        enabled: form.enabled !== false,
        image: form.image || '/assets/fruits/apples.png',
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      await categoryService.createCategory(created);
      setCategories((prev) => [created, ...prev]);
      showToast(`Category "${created.name}" created`);
    },
    [showToast]
  );

  const updateCategory = useCallback(
    async (id, patch) => {
      const updated = { ...patch, updatedAt: new Date().toISOString().slice(0, 10) };
      await categoryService.updateCategory(id, updated);
      setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, ...updated } : c)));
      showToast(`Updated category "${updated.name || id}"`);
    },
    [showToast]
  );

  const deleteCategory = useCallback(
    async (id) => {
      const target = categories.find((c) => c.id === id);
      await categoryService.deleteCategory(id);
      setCategories((prev) => prev.filter((c) => c.id !== id));
      showToast(`Removed category "${target?.name || id}"`, 'info');
    },
    [categories, showToast]
  );

  const updateOrderStatus = useCallback(
    async (orderId, orderStatus) => {
      const backendStatus = String(orderStatus).toLowerCase().replace(/\s+/g, '_');
      await orderService.updateOrderStatus(orderId, backendStatus);
      setOrders((prev) =>
        prev.map((o) => {
          if (o.id !== orderId) return o;
          let deliveryStatus = o.deliveryStatus;
          if (orderStatus === 'Delivered') deliveryStatus = 'Delivered at Doorstep';
          else if (orderStatus === 'Out for Delivery') deliveryStatus = 'In Transit';
          else if (orderStatus === 'Packed') deliveryStatus = 'Ready for Pickup';
          else if (orderStatus === 'Cancelled') deliveryStatus = 'Cancelled';
          return { ...o, orderStatus, deliveryStatus };
        })
      );
      showToast(`Order ${orderId} updated to ${orderStatus}`);
    },
    [showToast]
  );

  const updateDeliveryInfo = useCallback(
    async (orderId, patch) => {
      await deliveryService.updateDeliveryAssignment(orderId, patch);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o)));
      showToast(`Delivery info updated for ${orderId}`);
    },
    [showToast]
  );

  const updateCustomerStatus = useCallback(
    async (customerId, status) => {
      await customerService.updateCustomerStatus(customerId, status);
      setCustomers((prev) => prev.map((c) => (c.id === customerId ? { ...c, status } : c)));
      showToast(`Customer account status set to ${status}`);
    },
    [showToast]
  );

  const adjustProductStock = useCallback(
    async (productId, newQuantity, reason) => {
      const target = products.find((p) => p.id === productId);
      if (!target) return;
      const qtyNum = Number(newQuantity);
      const diff = qtyNum - Number(target.stock || 0);
      const changeStr = `${diff >= 0 ? '+' : ''}${diff} ${target.unit}`;
      const newAvail = deriveAvailabilityFromStock(qtyNum, target.lowStockThreshold || 20);

      const res = await inventoryService.adjustStock(productId, { quantity: qtyNum, reason });
      const syncedToBackend = res?.source === 'backend' && !res?.pendingBackendIntegration;
      if (syncedToBackend) {
        await loadLiveBackendData();
      } else {
        setProducts((prev) =>
          prev.map((p) => (p.id === productId ? { ...p, stock: qtyNum, availability: newAvail } : p))
        );
      }

      setStockLogs((prev) => [
        {
          id: `STK-${Date.now().toString().slice(-4)}`,
          productId,
          productName: target.name,
          change: changeStr,
          previousStock: target.stock,
          newStock: qtyNum,
          reason,
          updatedBy: adminProfile.fullName,
          timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
        },
        ...prev,
      ]);
      showToast(
        syncedToBackend
          ? `Stock for ${target.name} updated to ${qtyNum} ${target.unit}`
          : `Stock for ${target.name} updated locally to ${qtyNum} ${target.unit} — backend API required to sync`,
        syncedToBackend ? 'success' : 'info'
      );
    },
    [products, loadLiveBackendData, adminProfile.fullName, showToast]
  );

  const saveCoupon = useCallback(
    async (couponData) => {
      const normalized = {
        ...couponData,
        code: String(couponData.code).trim().toUpperCase(),
        discountValue: Number(couponData.discountValue),
        minOrderValue: Number(couponData.minOrderValue),
        usageLimit: Number(couponData.usageLimit),
      };
      await couponService.saveCoupon(normalized);
      if (normalized.id) {
        setCoupons((prev) => prev.map((c) => (c.id === normalized.id ? { ...c, ...normalized } : c)));
        showToast(`Updated coupon ${normalized.code}`);
      } else {
        const created = { ...normalized, id: `CPN-${Date.now().toString().slice(-4)}`, usedCount: 0 };
        setCoupons((prev) => [created, ...prev]);
        showToast(`Created coupon ${created.code}`);
      }
    },
    [showToast]
  );

  const deleteCoupon = useCallback(
    async (id) => {
      const target = coupons.find((c) => c.id === id);
      await couponService.deleteCoupon(id);
      setCoupons((prev) => prev.filter((c) => c.id !== id));
      showToast(`Deleted coupon ${target?.code || id}`, 'info');
    },
    [coupons, showToast]
  );

  const saveAdminProfile = useCallback(
    async (patch) => {
      await settingsService.updateSettings({ adminProfile: patch });
      setAdminProfile((prev) => ({ ...prev, ...patch }));
      showToast('Admin profile updated');
    },
    [showToast]
  );

  const saveStoreSettings = useCallback(
    async (patch) => {
      await settingsService.updateSettings({ storeSettings: patch });
      setStoreSettings((prev) => ({ ...prev, ...patch }));
      showToast('Store & market configuration saved');
    },
    [showToast]
  );

  const loginAdmin = useCallback(
    async ({ email, password }) => {
      const res = await adminAuthService.login({ email, password });
      if (res.ok && res.authenticated) {
        if (res.profile) {
          setAdminProfile((prev) => ({ ...prev, ...res.profile }));
        }
        setIsAuthenticated(true);
        await loadLiveBackendData();
        showToast('Signed in to Fresh.in Admin Portal');
      }
      return res;
    },
    [loadLiveBackendData, showToast]
  );

  const logoutAdmin = useCallback(async () => {
    await adminAuthService.logout();
    setIsAuthenticated(false);
    setBackendConnected(false);
    showToast('Admin session cleared (login screen disabled for frontend preview)', 'info');
  }, [showToast]);

  const value = {
    theme,
    setTheme,
    toggleTheme,
    authChecking,
    isAuthenticated,
    backendEnabled,
    backendConnected,
    catalogLoading,
    catalogError,
    refreshBackendData: loadLiveBackendData,
    adminProfile,
    storeSettings,
    products,
    categories: categoriesWithCounts,
    orders,
    customers,
    stockLogs,
    coupons,
    deliveryPartners: DELIVERY_PARTNERS,
    dashboardStats,
    toast,
    showToast,
    addProduct,
    updateProduct,
    deleteProduct,
    addCategory,
    updateCategory,
    deleteCategory,
    updateOrderStatus,
    updateDeliveryInfo,
    updateCustomerStatus,
    adjustProductStock,
    saveCoupon,
    deleteCoupon,
    saveAdminProfile,
    saveStoreSettings,
    loginAdmin,
    logoutAdmin,
  };

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin must be used inside AdminProvider');
  return ctx;
}
