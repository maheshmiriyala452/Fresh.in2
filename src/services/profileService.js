import { storage, STORAGE_KEYS } from '../utils/storage.js';

const CATALOG_API_URL = (process.env.EXPO_PUBLIC_CATALOG_API_URL || '').trim();
const CATALOG_API_KEY = (process.env.EXPO_PUBLIC_CATALOG_API_KEY || '').trim();

const isBackendConfigured = Boolean(
  CATALOG_API_URL &&
    (CATALOG_API_URL.startsWith('https://') || CATALOG_API_URL.startsWith('http://')) &&
    !CATALOG_API_URL.includes('your-api')
);

function buildHeaders(customerToken = storage.getItem(STORAGE_KEYS.SESSION_TOKEN)) {
  const headers = { 'Content-Type': 'application/json' };
  if (CATALOG_API_KEY) {
    headers['x-api-key'] = CATALOG_API_KEY;
    headers.apikey = CATALOG_API_KEY;
  }
  if (customerToken) {
    headers['x-customer-token'] = customerToken;
  }
  return headers;
}

export const DEFAULT_GUEST_PROFILE = {
  id: 'guest-default',
  fullName: 'Guest Customer',
  email: '',
  mobile: '',
  themePreference: 'light',
  preferredMarketId: 'hyd',
  preferredPaymentMethod: 'UPI',
  upiId: '',
  isGuest: true,
  isRegistered: false,
  updatedAt: null,
};

export const PRESENT_ORDER_STATUSES = new Set([
  'confirmed',
  'confirmed_cod',
  'processing',
  'packed',
  'out_for_delivery',
  'prepared',
]);

export const PREVIOUS_ORDER_STATUSES = new Set([
  'delivered',
  'completed',
  'cancelled',
]);

export function partitionOrdersByStatus(orders = []) {
  const present = [];
  const previous = [];
  for (const order of orders) {
    const status = String(order?.orderStatus || '').toLowerCase();
    if (PREVIOUS_ORDER_STATUSES.has(status)) {
      previous.push(order);
    } else {
      present.push(order);
    }
  }
  return { present, previous };
}

export function formatOrderStatusLabel(status) {
  switch (String(status || '').toLowerCase()) {
    case 'confirmed':
      return 'Confirmed';
    case 'confirmed_cod':
      return 'Confirmed (COD)';
    case 'processing':
      return 'Processing';
    case 'packed':
      return 'Packed';
    case 'out_for_delivery':
      return 'Out for Delivery';
    case 'delivered':
      return 'Delivered';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    case 'prepared':
    default:
      return 'Order Placed';
  }
}

export function validateRegistration({ fullName, email, mobile, password }) {
  const errors = {};
  const name = String(fullName || '').trim();
  const mail = String(email || '').trim();
  const phone = String(mobile || '').replace(/\s+/g, '');
  const pass = String(password || '');

  if (name.length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
    errors.email = 'Enter a valid email address.';
  }
  if (!/^[6-9]\d{9}$/.test(phone)) {
    errors.mobile = 'Enter a valid 10-digit Indian mobile number.';
  }
  if (pass.length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateLogin({ identifier, password }) {
  const errors = {};
  if (!String(identifier || '').trim()) {
    errors.identifier = 'Enter your registered email or 10-digit mobile number.';
  }
  if (!String(password || '')) {
    errors.password = 'Enter your password.';
  }
  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateProfileDetails({ fullName, email, mobile }) {
  const errors = {};
  const name = String(fullName || '').trim();
  const mail = String(email || '').trim();
  const phone = String(mobile || '').replace(/\s+/g, '');

  if (name.length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  }
  if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
    errors.email = 'Enter a valid email address.';
  }
  if (phone && !/^[6-9]\d{9}$/.test(phone)) {
    errors.mobile = 'Enter a valid 10-digit Indian mobile number.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validatePaymentPreference({ preferredPaymentMethod, upiId }) {
  const errors = {};
  const allowed = ['UPI', 'Card', 'Cash on Delivery'];
  if (!allowed.includes(preferredPaymentMethod)) {
    errors.preferredPaymentMethod = 'Select a valid payment option.';
  }
  const cleanUpi = String(upiId || '').trim();
  if (preferredPaymentMethod === 'UPI' && cleanUpi && !/^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/.test(cleanUpi)) {
    errors.upiId = 'Enter a valid UPI ID (e.g. name@oksbi).';
  }
  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export const profileService = {
  isBackendConfigured: () => isBackendConfigured,

  getStoredSessionToken: () => storage.getItem(STORAGE_KEYS.SESSION_TOKEN),

  setStoredSessionToken: (token) => {
    if (token) {
      storage.setItem(STORAGE_KEYS.SESSION_TOKEN, token);
    } else {
      storage.removeItem(STORAGE_KEYS.SESSION_TOKEN);
    }
  },

  registerAsync: async ({
    fullName,
    email,
    mobile,
    password,
    themePreference = 'light',
    preferredMarketId = 'hyd',
  }) => {
    if (!isBackendConfigured) {
      throw new Error('Registration requires the connected backend server.');
    }
    const res = await fetch(`${CATALOG_API_URL.replace(/\/$/, '')}/auth/register`, {
      method: 'POST',
      headers: buildHeaders(null),
      body: JSON.stringify({
        fullName,
        email,
        mobile,
        password,
        themePreference,
        preferredMarketId,
      }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload.error || `Registration failed (HTTP ${res.status})`);
    }
    const data = payload.data || {};
    if (data.token) {
      storage.setItem(STORAGE_KEYS.SESSION_TOKEN, data.token);
    }
    return {
      fromBackend: true,
      token: data.token || null,
      profile: data.profile ? { ...data.profile, isGuest: false } : null,
      addresses: Array.isArray(data.addresses) ? data.addresses : [],
      orders: Array.isArray(data.orders) ? data.orders : [],
    };
  },

  loginAsync: async ({ identifier, password }) => {
    if (!isBackendConfigured) {
      throw new Error('Sign in requires the connected backend server.');
    }
    const res = await fetch(`${CATALOG_API_URL.replace(/\/$/, '')}/auth/login`, {
      method: 'POST',
      headers: buildHeaders(null),
      body: JSON.stringify({ emailOrMobile: identifier, password }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload.error || `Sign in failed (HTTP ${res.status})`);
    }
    const data = payload.data || {};
    if (data.token) {
      storage.setItem(STORAGE_KEYS.SESSION_TOKEN, data.token);
    }
    return {
      fromBackend: true,
      token: data.token || null,
      profile: data.profile ? { ...data.profile, isGuest: false } : null,
      addresses: Array.isArray(data.addresses) ? data.addresses : [],
      orders: Array.isArray(data.orders) ? data.orders : [],
    };
  },

  fetchCurrentCustomerAsync: async () => {
    const token = storage.getItem(STORAGE_KEYS.SESSION_TOKEN);
    if (!isBackendConfigured || !token) {
      return { authenticated: false, profile: null, addresses: [], orders: [] };
    }
    try {
      const res = await fetch(`${CATALOG_API_URL.replace(/\/$/, '')}/auth/me`, {
        headers: buildHeaders(token),
      });
      if (res.status === 401 || res.status === 403 || res.status === 404) {
        storage.removeItem(STORAGE_KEYS.SESSION_TOKEN);
        return { authenticated: false, expired: true, profile: null, addresses: [], orders: [] };
      }
      if (!res.ok) {
        throw new Error(`Session verification failed (HTTP ${res.status})`);
      }
      const payload = await res.json();
      const d = payload.data || {};
      return {
        authenticated: Boolean(d.profile),
        fromBackend: true,
        profile: d.profile ? { ...d.profile, isGuest: false } : null,
        addresses: Array.isArray(d.addresses) ? d.addresses : [],
        orders: Array.isArray(d.orders) ? d.orders : [],
      };
    } catch (err) {
      return {
        authenticated: false,
        fromBackend: false,
        profile: null,
        addresses: [],
        orders: [],
        error: err.message,
      };
    }
  },

  fetchProfileBundleAsync: async (profileId = 'guest-default') => {
    if (!isBackendConfigured) {
      return {
        fromBackend: false,
        profile: null,
        addresses: [],
        orders: [],
        error: null,
      };
    }

    try {
      const url = `${CATALOG_API_URL.replace(/\/$/, '')}/profile?profileId=${encodeURIComponent(profileId)}`;
      const res = await fetch(url, { headers: buildHeaders() });
      if (!res.ok) {
        throw new Error(`Profile API returned HTTP ${res.status}`);
      }
      const payload = await res.json();
      const d = payload.data || {};
      const isRegistered = Boolean(d.profile?.isRegistered);
      return {
        fromBackend: true,
        profile: d.profile ? { ...d.profile, isGuest: !isRegistered && d.profile.id === 'guest-default' } : null,
        addresses: Array.isArray(d.addresses) ? d.addresses : [],
        orders: Array.isArray(d.orders) ? d.orders : [],
        error: null,
      };
    } catch (err) {
      return {
        fromBackend: false,
        profile: null,
        addresses: [],
        orders: [],
        error: err.message || 'Unable to load profile from backend',
      };
    }
  },

  saveProfileAsync: async (profileData) => {
    if (!isBackendConfigured) {
      return {
        fromBackend: false,
        data: { ...profileData, updatedAt: new Date().toISOString() },
        error: null,
      };
    }
    const res = await fetch(`${CATALOG_API_URL.replace(/\/$/, '')}/profile`, {
      method: 'PUT',
      headers: buildHeaders(),
      body: JSON.stringify(profileData),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(payload.error || `Failed to save profile (HTTP ${res.status})`);
    const saved = payload.data || {};
    return {
      fromBackend: true,
      data: {
        ...saved,
        isGuest: !saved.isRegistered && saved.id === 'guest-default',
      },
      error: null,
    };
  },

  saveAddressAsync: async (addressInput) => {
    const now = new Date().toISOString();
    if (!isBackendConfigured) {
      return {
        fromBackend: false,
        data: {
          ...addressInput,
          id: addressInput.id || `addr-${Date.now()}`,
          createdAt: addressInput.createdAt || now,
          updatedAt: now,
        },
      };
    }

    const isUpdate = Boolean(addressInput.id);
    const url = isUpdate
      ? `${CATALOG_API_URL.replace(/\/$/, '')}/profile/addresses/${encodeURIComponent(addressInput.id)}`
      : `${CATALOG_API_URL.replace(/\/$/, '')}/profile/addresses`;

    const res = await fetch(url, {
      method: isUpdate ? 'PATCH' : 'POST',
      headers: buildHeaders(),
      body: JSON.stringify(addressInput),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(payload.error || `Failed to save address (HTTP ${res.status})`);
    return { fromBackend: true, data: { ...addressInput, ...payload.data, updatedAt: now } };
  },

  deleteAddressAsync: async (addressId) => {
    if (!isBackendConfigured) return { fromBackend: false, deleted: true };
    const res = await fetch(
      `${CATALOG_API_URL.replace(/\/$/, '')}/profile/addresses/${encodeURIComponent(addressId)}`,
      { method: 'DELETE', headers: buildHeaders() }
    );
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(payload.error || `Failed to delete address (HTTP ${res.status})`);
    return { fromBackend: true, deleted: true };
  },

  prepareOrderAsync: async (orderPayload) => {
    if (!isBackendConfigured) {
      return {
        fromBackend: false,
        data: {
          ...orderPayload,
          id: `ord-local-${Date.now()}`,
          paymentStatus:
            orderPayload.paymentMethod === 'Cash on Delivery' ? 'cod_pending' : 'pending_gateway',
          orderStatus:
            orderPayload.paymentMethod === 'Cash on Delivery' ? 'confirmed' : 'prepared',
          createdAt: new Date().toISOString(),
        },
      };
    }
    const res = await fetch(`${CATALOG_API_URL.replace(/\/$/, '')}/orders/prepare`, {
      method: 'POST',
      headers: buildHeaders(),
      body: JSON.stringify(orderPayload),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(payload.error || `Failed to prepare order (HTTP ${res.status})`);
    return { fromBackend: true, data: payload.data };
  },

  logoutAsync: async () => {
    const token = storage.getItem(STORAGE_KEYS.SESSION_TOKEN);
    if (isBackendConfigured) {
      try {
        await fetch(`${CATALOG_API_URL.replace(/\/$/, '')}/auth/logout`, {
          method: 'POST',
          headers: buildHeaders(token),
        });
      } catch {
        // Logout still clears client session cleanly even if offline
      }
    }
    storage.removeItem(STORAGE_KEYS.SESSION_TOKEN);
    return { ok: true };
  },
};

export default profileService;
