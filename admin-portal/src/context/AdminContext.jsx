import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { isAdminBackendConfigured } from '../services/adminApiConfig.js';
import { adminAuthService } from '../services/adminAuthService.js';
import {
  productService,
  normalizeBackendProduct,
  normalizeCanonicalCatalog,
} from '../services/productService.js';
import canonicalCatalog from '../../../src/data/catalog.json';
import { categoryService } from '../services/categoryService.js';
import { orderService } from '../services/orderService.js';
import { customerService } from '../services/customerService.js';
import { inventoryService } from '../services/inventoryService.js';
import { paymentService } from '../services/paymentService.js';
import { couponService } from '../services/couponService.js';
import { deliveryService } from '../services/deliveryService.js';
import { settingsService } from '../services/settingsService.js';
import { dashboardService, calculateVerifiedRevenue } from '../services/dashboardService.js';
import { reportService } from '../services/reportService.js';

const AdminContext = createContext(null);

const DEFAULT_ADMIN_PROFILE = {
  id: null,
  fullName: 'Administrator',
  email: '',
  mobile: '',
  role: 'Admin Operations',
  marketHub: 'Fresh.in Hubs',
};

function makePendingStatus(label) {
  return {
    status: 'unavailable',
    pendingBackendIntegration: true,
    error: `Backend ${label} API integration is pending.`,
    lastSyncedAt: null,
  };
}

function toDomainStatus(res, label) {
  if (res?.ok) {
    return {
      status: 'ready',
      pendingBackendIntegration: false,
      error: null,
      lastSyncedAt: new Date().toISOString(),
    };
  }
  if (res?.pendingBackendIntegration) {
    return makePendingStatus(label);
  }
  return {
    status: 'error',
    pendingBackendIntegration: false,
    error: res?.error || `Unable to load ${label} from backend.`,
    lastSyncedAt: null,
  };
}

export function AdminProvider({ children }) {
  const backendEnabled = isAdminBackendConfigured();

  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('freshin_admin_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  // Session & global API loading states
  const [authChecking, setAuthChecking] = useState(() => adminAuthService.isBackendReady());
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [backendConnected, setBackendConnected] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState(null);
  const [productsReadOnly, setProductsReadOnly] = useState(true);
  const [productsSource, setProductsSource] = useState('canonical_catalog');

  // Clean unpopulated defaults (zero mock data in production views)
  const [adminProfile, setAdminProfile] = useState(DEFAULT_ADMIN_PROFILE);
  const [storeSettings, setStoreSettings] = useState(null);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [stockLogs, setStockLogs] = useState([]);
  const [payments, setPayments] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [deliveryPartners, setDeliveryPartners] = useState([]);
  const [analyticsData, setAnalyticsData] = useState({
    overview: null,
    weekly: [],
    monthly: [],
    daily: [],
    categorySales: [],
    reportSummary: null,
  });

  // Independent per-domain availability states ('loading' | 'ready' | 'unavailable' | 'error')
  const [domainStatus, setDomainStatus] = useState({
    products: makePendingStatus('Products'),
    categories: makePendingStatus('Categories'),
    orders: makePendingStatus('Orders'),
    customers: makePendingStatus('Customers'),
    inventory: makePendingStatus('Inventory'),
    stockLogs: makePendingStatus('Stock Movements'),
    payments: makePendingStatus('Payments'),
    coupons: makePendingStatus('Coupons'),
    delivery: makePendingStatus('Delivery'),
    analytics: makePendingStatus('Analytics & Reports'),
    settings: makePendingStatus('Store Settings'),
  });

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

  const loadLiveBackendData = useCallback(async (requestOptions = {}) => {
    setCatalogLoading(true);
    setCatalogError(null);
    setDomainStatus((prev) => {
      const loadingState = {};
      Object.keys(prev).forEach((key) => {
        loadingState[key] = { ...prev[key], status: 'loading' };
      });
      return loadingState;
    });

    try {
      const [
        prodRes,
        catRes,
        ordRes,
        custRes,
        invRes,
        movRes,
        payRes,
        coupRes,
        delivRes,
        ovRes,
        wkRes,
        moRes,
        repRes,
        setRes,
      ] = await Promise.all([
        productService.listProducts(requestOptions),
        categoryService.listCategories(requestOptions),
        orderService.listOrders(requestOptions),
        customerService.listCustomers(requestOptions),
        inventoryService.listInventory(requestOptions),
        inventoryService.listStockMovements(requestOptions),
        paymentService.listPayments(requestOptions),
        couponService.listCoupons(requestOptions),
        deliveryService.listDeliveries(requestOptions),
        dashboardService.getOverview(requestOptions),
        dashboardService.getAnalytics('weekly', requestOptions),
        dashboardService.getAnalytics('monthly', requestOptions),
        reportService.fetchAnalyticsSummary(requestOptions),
        settingsService.getSettings(requestOptions),
      ]);

      let productsDomainStatus;
      if (prodRes.ok) {
        setProducts(prodRes.data || []);
        setProductsReadOnly(false);
        setProductsSource('backend');
        productsDomainStatus = {
          ...toDomainStatus(prodRes, 'Products'),
          source: 'backend',
          readOnly: false,
        };
      } else if (prodRes.pendingBackendIntegration) {
        const canonicalProducts = normalizeCanonicalCatalog(canonicalCatalog);
        setProducts(canonicalProducts);
        setProductsReadOnly(true);
        setProductsSource('canonical_catalog');
        productsDomainStatus = {
          status: 'ready',
          source: 'canonical_catalog',
          readOnly: true,
          pendingBackendIntegration: true,
          error: prodRes.error || 'Products backend API integration is pending.',
          lastSyncedAt: null,
        };
      } else {
        setProducts([]);
        setProductsReadOnly(true);
        setProductsSource('error');
        productsDomainStatus = toDomainStatus(prodRes, 'Products');
      }
      setCategories(
        catRes.ok && Array.isArray(catRes.data) ? catRes.data : []
      );
      setOrders(ordRes.ok && Array.isArray(ordRes.data) ? ordRes.data : []);
      setCustomers(custRes.ok && Array.isArray(custRes.data) ? custRes.data : []);

      if (invRes.ok) {
        const rawInv = Array.isArray(invRes.data)
          ? invRes.data
          : invRes.data?.items || [];
        setInventoryItems(rawInv.map(normalizeBackendProduct).filter(Boolean));
      } else {
        setInventoryItems([]);
      }

      setStockLogs(movRes.ok && Array.isArray(movRes.data) ? movRes.data : []);
      setPayments(payRes.ok && Array.isArray(payRes.data) ? payRes.data : []);
      setCoupons(coupRes.ok && Array.isArray(coupRes.data) ? coupRes.data : []);

      if (delivRes.ok) {
        if (Array.isArray(delivRes.data)) {
          setDeliveries(delivRes.data);
          setDeliveryPartners([]);
        } else {
          setDeliveries(Array.isArray(delivRes.data?.deliveries) ? delivRes.data.deliveries : []);
          setDeliveryPartners(
            Array.isArray(delivRes.data?.partners) ? delivRes.data.partners : []
          );
        }
      } else {
        setDeliveries([]);
        setDeliveryPartners([]);
      }

      setAnalyticsData({
        overview: ovRes.ok ? ovRes.data : null,
        weekly: wkRes.ok ? wkRes.data?.series || (Array.isArray(wkRes.data) ? wkRes.data : []) : [],
        monthly: moRes.ok ? moRes.data?.series || (Array.isArray(moRes.data) ? moRes.data : []) : [],
        daily: repRes.ok ? repRes.data?.daily || [] : [],
        categorySales: repRes.ok ? repRes.data?.categorySales || [] : [],
        reportSummary: repRes.ok ? repRes.data : null,
      });

      if (setRes.ok && setRes.data) {
        if (setRes.data.adminProfile) {
          setAdminProfile((prev) => ({ ...prev, ...setRes.data.adminProfile }));
        }
        setStoreSettings(setRes.data.storeSettings || setRes.data);
      } else {
        setStoreSettings(null);
      }

      const nextStatus = {
        products: productsDomainStatus,
        categories: toDomainStatus(catRes, 'Categories'),
        orders: toDomainStatus(ordRes, 'Orders'),
        customers: toDomainStatus(custRes, 'Customers'),
        inventory: toDomainStatus(invRes, 'Inventory'),
        stockLogs: toDomainStatus(movRes, 'Stock Movements'),
        payments: toDomainStatus(payRes, 'Payments'),
        coupons: toDomainStatus(coupRes, 'Coupons'),
        delivery: toDomainStatus(delivRes, 'Delivery'),
        analytics:
          ovRes.ok || wkRes.ok || moRes.ok || repRes.ok
            ? toDomainStatus({ ok: true }, 'Analytics & Reports')
            : toDomainStatus(ovRes.pendingBackendIntegration ? ovRes : repRes, 'Analytics & Reports'),
        settings: toDomainStatus(setRes, 'Store Settings'),
      };

      setDomainStatus(nextStatus);
      const anyConnected = Object.values(nextStatus).some(
        (s) => s.status === 'ready' && !s.pendingBackendIntegration
      );
      setBackendConnected(anyConnected);
      if (!prodRes.ok && !prodRes.pendingBackendIntegration) {
        setCatalogError(prodRes.error || 'Unable to synchronize catalog with backend.');
      }
    } catch (err) {
      setBackendConnected(false);
      setCatalogError(err?.message || 'Unable to synchronize data with backend.');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!adminAuthService.isBackendReady()) {
      setAuthChecking(false);
      setIsAuthenticated(false);
      loadLiveBackendData();
      return undefined;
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

  // Dashboard statistics derived STRICTLY from verified domain states (never fabricated)
  const dashboardStats = useMemo(() => {
    const prodReady = domainStatus.products.status === 'ready';
    const ordReady = domainStatus.orders.status === 'ready';
    const custReady = domainStatus.customers.status === 'ready';
    const invReady = domainStatus.inventory.status === 'ready';
    const payReady = domainStatus.payments.status === 'ready';
    const analyticsReady = domainStatus.analytics.status === 'ready';

    const overview = analyticsData.overview;

    let totalRevenue = null;
    let revenueStatus = ordReady ? 'ready' : domainStatus.orders.status;
    if (analyticsReady && overview?.totalRevenue !== undefined && overview?.totalRevenue !== null) {
      totalRevenue = Number(overview.totalRevenue);
      revenueStatus = 'ready';
    } else if (ordReady) {
      // Only compute revenue if Orders is ready AND either empty (₹0 confirmed), Payments ready, or orders carry paymentStatus
      if (orders.length === 0 || payReady || orders.every((o) => Boolean(o.paymentStatus))) {
        totalRevenue = calculateVerifiedRevenue(orders, payments);
        revenueStatus = 'ready';
      } else {
        totalRevenue = null;
        revenueStatus = domainStatus.payments.status;
      }
    }

    const pendingOrders = ordReady
      ? orders.filter((o) =>
          ['Pending', 'Confirmed', 'Processing', 'Packed'].includes(o.orderStatus)
        ).length
      : null;

    const lowStockProducts = invReady
      ? inventoryItems.filter(
          (p) =>
            p.availability === 'Low Stock' ||
            p.availability === 'Out of Stock' ||
            Number(p.stock || 0) <= Number(p.lowStockThreshold || 20)
        ).length
      : null;

    return {
      totalRevenue,
      revenueStatus,
      totalOrders: ordReady ? orders.length : null,
      ordersStatus: domainStatus.orders.status,
      totalProducts: prodReady ? products.length : null,
      productsStatus: domainStatus.products.status,
      totalCustomers: custReady ? customers.length : null,
      customersStatus: domainStatus.customers.status,
      pendingOrders,
      lowStockProducts,
      inventoryStatus: domainStatus.inventory.status,
    };
  }, [domainStatus, analyticsData.overview, orders, payments, products.length, customers.length, inventoryItems]);

  const assertBackendAction = useCallback(
    (res, fallbackMsg) => {
      if (!res?.ok) {
        const msg = res?.error || fallbackMsg;
        showToast(msg, 'info');
        throw new Error(msg);
      }
      return res;
    },
    [showToast]
  );

  const assertProductsWritable = useCallback(() => {
    if (productsReadOnly) {
      const msg =
        'Backend Products API integration is pending. Add, Edit, Price, Stock, and Activate/Deactivate changes require backend connection.';
      showToast(msg, 'info');
      throw new Error(msg);
    }
  }, [productsReadOnly, showToast]);

  const addProduct = useCallback(
    async (form) => {
      assertProductsWritable();
      let resolvedImageUrl = form.imageUrl || null;
      if (typeof form.image === 'string' && form.image.startsWith('data:image/')) {
        resolvedImageUrl = await productService.uploadImage({
          filename: form.imageFilename || 'upload.png',
          base64: form.image,
        });
      } else if (typeof form.image === 'string' && form.image.startsWith('http')) {
        resolvedImageUrl = form.image;
      }

      const res = assertBackendAction(
        await productService.createProduct({ ...form, imageUrl: resolvedImageUrl }),
        'Products API integration is pending. Cannot create products without backend API.'
      );
      await loadLiveBackendData();
      showToast(`Added "${res.data?.name || form.name}" to catalog`);
      return res.data;
    },
    [assertProductsWritable, assertBackendAction, loadLiveBackendData, showToast]
  );

  const updateProduct = useCallback(
    async (id, patch) => {
      assertProductsWritable();
      let resolvedImageUrl = patch.imageUrl;
      if (typeof patch.image === 'string' && patch.image.startsWith('data:image/')) {
        resolvedImageUrl = await productService.uploadImage({
          filename: patch.imageFilename || 'upload.png',
          base64: patch.image,
        });
      } else if (typeof patch.image === 'string' && patch.image.startsWith('http')) {
        resolvedImageUrl = patch.image;
      }

      const res = assertBackendAction(
        await productService.updateProduct(id, {
          ...patch,
          ...(resolvedImageUrl !== undefined ? { imageUrl: resolvedImageUrl } : {}),
        }),
        'Products API integration is pending. Changes require backend confirmation.'
      );
      await loadLiveBackendData();
      showToast(`Saved "${res.data?.name || patch.name}" to backend`);
      return res.data;
    },
    [assertProductsWritable, assertBackendAction, loadLiveBackendData, showToast]
  );

  const toggleProductStatus = useCallback(
    async (id, nextIsActive) => {
      assertProductsWritable();
      const target = products.find((p) => p.id === id);
      const res = assertBackendAction(
        await productService.toggleProductStatus(id, nextIsActive),
        'Products status update endpoint is pending backend integration.'
      );
      await loadLiveBackendData();
      showToast(
        `${nextIsActive ? 'Activated' : 'Deactivated'} "${res.data?.name || target?.name || id}"`
      );
      return res.data;
    },
    [assertProductsWritable, products, assertBackendAction, loadLiveBackendData, showToast]
  );

  const deleteProduct = useCallback(
    async (id) => {
      assertProductsWritable();
      const target = products.find((p) => p.id === id);
      assertBackendAction(
        await productService.deleteProduct(id),
        'Products API integration is pending.'
      );
      await loadLiveBackendData();
      showToast(`Deleted "${target?.name || id}"`, 'info');
    },
    [assertProductsWritable, products, assertBackendAction, loadLiveBackendData, showToast]
  );

  const addCategory = useCallback(
    async (form) => {
      assertBackendAction(
        await categoryService.createCategory(form),
        'Categories API integration is pending.'
      );
      await loadLiveBackendData();
      showToast(`Category "${form.name}" created`);
    },
    [assertBackendAction, loadLiveBackendData, showToast]
  );

  const updateCategory = useCallback(
    async (id, patch) => {
      assertBackendAction(
        await categoryService.updateCategory(id, patch),
        'Categories API integration is pending.'
      );
      await loadLiveBackendData();
      showToast(`Updated category "${patch.name || id}"`);
    },
    [assertBackendAction, loadLiveBackendData, showToast]
  );

  const deleteCategory = useCallback(
    async (id) => {
      const target = categories.find((c) => c.id === id);
      assertBackendAction(
        await categoryService.deleteCategory(id),
        'Categories API integration is pending.'
      );
      await loadLiveBackendData();
      showToast(`Removed category "${target?.name || id}"`, 'info');
    },
    [categories, assertBackendAction, loadLiveBackendData, showToast]
  );

  const updateOrderStatus = useCallback(
    async (orderId, orderStatus) => {
      assertBackendAction(
        await orderService.updateOrderStatus(orderId, orderStatus),
        'Orders API integration is pending. Status updates require backend authorization.'
      );
      await loadLiveBackendData();
      showToast(`Order ${orderId} updated to ${orderStatus}`);
    },
    [assertBackendAction, loadLiveBackendData, showToast]
  );

  const updateDeliveryInfo = useCallback(
    async (orderId, patch) => {
      assertBackendAction(
        await deliveryService.updateDeliveryAssignment(orderId, patch),
        'Delivery API integration is pending.'
      );
      await loadLiveBackendData();
      showToast(`Delivery details updated for ${orderId}`);
    },
    [assertBackendAction, loadLiveBackendData, showToast]
  );

  const updateCustomerStatus = useCallback(
    async (customerId, status) => {
      assertBackendAction(
        await customerService.updateCustomerStatus(customerId, status),
        'Customers API integration is pending.'
      );
      await loadLiveBackendData();
      showToast(`Customer account status set to ${status}`);
    },
    [assertBackendAction, loadLiveBackendData, showToast]
  );

  const adjustProductStock = useCallback(
    async (productId, newQuantity, reason) => {
      const target = inventoryItems.find((p) => p.id === productId);
      const qtyNum = Number(newQuantity);
      assertBackendAction(
        await inventoryService.adjustStock(productId, { quantity: qtyNum, reason }),
        'Inventory API integration is pending.'
      );
      await loadLiveBackendData();
      showToast(`Stock for ${target?.name || productId} updated to ${qtyNum}`);
    },
    [inventoryItems, assertBackendAction, loadLiveBackendData, showToast]
  );

  const saveCoupon = useCallback(
    async (couponData) => {
      const normalized = {
        ...couponData,
        code: String(couponData.code).trim().toUpperCase(),
        discountValue: Number(couponData.discountValue),
        minOrderValue: Number(couponData.minOrderValue),
        maxDiscount:
          couponData.maxDiscount !== '' &&
          couponData.maxDiscount !== undefined &&
          couponData.maxDiscount !== null
            ? Number(couponData.maxDiscount)
            : couponData.discountType === 'fixed'
              ? Number(couponData.discountValue)
              : null,
        startDate: couponData.startDate || null,
        expiryDate: couponData.expiryDate,
        usageLimit: Number(couponData.usageLimit),
        active: Boolean(couponData.active),
        status: couponData.active ? 'Active' : 'Inactive',
      };
      assertBackendAction(
        await couponService.saveCoupon(normalized),
        'Coupons API integration is pending. Coupons cannot be saved without backend verification.'
      );
      await loadLiveBackendData();
      showToast(`Saved coupon ${normalized.code}`);
    },
    [assertBackendAction, loadLiveBackendData, showToast]
  );

  const deleteCoupon = useCallback(
    async (id) => {
      const target = coupons.find((c) => c.id === id);
      assertBackendAction(
        await couponService.deleteCoupon(id),
        'Coupons API integration is pending.'
      );
      await loadLiveBackendData();
      showToast(`Deleted coupon ${target?.code || id}`, 'info');
    },
    [coupons, assertBackendAction, loadLiveBackendData, showToast]
  );

  const saveAdminProfile = useCallback(
    async (patch) => {
      assertBackendAction(
        await settingsService.updateSettings({ adminProfile: patch }),
        'Settings API integration is pending.'
      );
      await loadLiveBackendData();
      showToast('Admin profile updated');
    },
    [assertBackendAction, loadLiveBackendData, showToast]
  );

  const saveStoreSettings = useCallback(
    async (patch) => {
      assertBackendAction(
        await settingsService.updateSettings({ storeSettings: patch }),
        'Settings API integration is pending.'
      );
      await loadLiveBackendData();
      showToast('Store & market configuration saved');
    },
    [assertBackendAction, loadLiveBackendData, showToast]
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
    productsReadOnly,
    productsSource,
    domainStatus,
    refreshBackendData: loadLiveBackendData,
    adminProfile,
    storeSettings,
    products,
    categories: categoriesWithCounts,
    orders,
    customers,
    inventoryItems,
    stockLogs,
    payments,
    coupons,
    deliveries,
    deliveryPartners,
    analyticsData,
    dashboardStats,
    toast,
    showToast,
    addProduct,
    updateProduct,
    toggleProductStatus,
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
  if (!ctx) {
    throw new Error('useAdmin must be used within AdminProvider');
  }
  return ctx;
}
