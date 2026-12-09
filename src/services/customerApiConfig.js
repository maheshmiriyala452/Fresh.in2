/**
 * Centralized Fresh.in Customer Portal API Configuration (Integration Ready).
 *
 * Security & Architecture Boundaries:
 * - Reads only public EXPO_PUBLIC_* base URLs (no admin keys, secrets, or passwords).
 * - Unconfirmed backend endpoint paths remain `null` until provided by the backend team.
 * - Normalizes fetch failures into user-friendly diagnostic messages (no raw "Failed to fetch").
 */

const BASE_API_URL = (
  process.env.EXPO_PUBLIC_CUSTOMER_API_URL ||
  process.env.EXPO_PUBLIC_CATALOG_API_URL ||
  ''
).trim();

export const CUSTOMER_API_CONFIG = {
  baseUrl: BASE_API_URL,
  authBaseUrl: (process.env.EXPO_PUBLIC_AUTH_API_URL || BASE_API_URL).trim(),
  paymentBaseUrl: (process.env.EXPO_PUBLIC_PAYMENT_API_URL || BASE_API_URL).trim(),
  // BACKEND INTEGRATION POINTS: Populate exact paths once confirmed by backend team.
  endpoints: {
    auth: {
      register: null,
      login: null,
      logout: null,
      getCurrentUser: null,
      requestPasswordReset: null,
      verifyResetToken: null,
      resetPassword: null,
    },
    products: {
      list: null,
      detail: null,
      categories: null,
    },
    search: {
      query: null,
    },
    cart: {
      get: null,
      addItem: null,
      updateItem: null,
      removeItem: null,
      clear: null,
    },
    wishlist: {
      list: null,
      add: null,
      remove: null,
    },
    addresses: {
      list: null,
      create: null,
      update: null,
      remove: null,
      setDefault: null,
    },
    coupons: {
      list: null,
      validate: null,
    },
    orders: {
      list: null,
      detail: null,
      create: null,
      cancel: null,
    },
    profile: {
      get: null,
      update: null,
    },
    payment: {
      createOrder: null,
      initiate: null,
      verify: null,
      status: null,
    },
  },
};

export function isValidBaseUrl(url) {
  const val = String(url || '').trim();
  return Boolean(
    val &&
      (val.startsWith('https://') || val.startsWith('http://')) &&
      !val.includes('your-api')
  );
}

export function isCustomerEndpointConfigured(domain, action, config = CUSTOMER_API_CONFIG) {
  const base =
    domain === 'auth'
      ? config.authBaseUrl
      : domain === 'payment'
        ? config.paymentBaseUrl
        : config.baseUrl;
  const path = config?.endpoints?.[domain]?.[action];
  return Boolean(
    isValidBaseUrl(base) && typeof path === 'string' && path.trim().length > 0
  );
}

export function buildCustomerApiUrl(domain, action, pathParams = {}, config = CUSTOMER_API_CONFIG) {
  if (!isCustomerEndpointConfigured(domain, action, config)) return null;
  const rawBase =
    domain === 'auth'
      ? config.authBaseUrl
      : domain === 'payment'
        ? config.paymentBaseUrl
        : config.baseUrl;
  const base = String(rawBase).replace(/\/$/, '');
  let route = String(config.endpoints[domain][action]).trim();
  Object.entries(pathParams).forEach(([key, value]) => {
    route = route.replace(`:${key}`, encodeURIComponent(String(value)));
  });
  return route.startsWith('/') ? `${base}${route}` : `${base}/${route}`;
}

export function normalizeCustomerNetworkError(err, baseUrl = CUSTOMER_API_CONFIG.baseUrl) {
  const msg = String(err?.message || '').trim();
  if (!msg || /failed to fetch|network request failed|networkerror/i.test(msg)) {
    const dest = baseUrl ? ` (${baseUrl})` : '';
    return `Unable to reach the Fresh.in backend API${dest}. Check your network connection or backend server status.`;
  }
  return msg;
}

export async function callCustomerEndpoint({
  domain,
  action,
  method = 'GET',
  body = null,
  pathParams = {},
  headers = {},
  config = CUSTOMER_API_CONFIG,
  fetchImpl = typeof fetch === 'function' ? fetch : null,
}) {
  if (!isCustomerEndpointConfigured(domain, action, config)) {
    return {
      ok: false,
      status: 0,
      pendingBackendIntegration: true,
      data: null,
      error: `Customer API "${domain}.${action}" is pending backend endpoint configuration.`,
    };
  }

  if (typeof fetchImpl !== 'function') {
    return {
      ok: false,
      status: 0,
      pendingBackendIntegration: false,
      data: null,
      error: 'Fetch API is unavailable.',
    };
  }

  const url = buildCustomerApiUrl(domain, action, pathParams, config);
  try {
    const response = await fetchImpl(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      ...(body !== null && method !== 'GET' ? { body: JSON.stringify(body) } : {}),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        pendingBackendIntegration: false,
        data: null,
        error: payload.error || payload.message || `Request failed (HTTP ${response.status}).`,
      };
    }

    return {
      ok: true,
      status: response.status,
      pendingBackendIntegration: false,
      data: payload.data ?? payload,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      pendingBackendIntegration: false,
      data: null,
      error: normalizeCustomerNetworkError(err, config.baseUrl),
    };
  }
}

export default CUSTOMER_API_CONFIG;
