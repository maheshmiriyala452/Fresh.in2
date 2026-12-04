/**
 * Centralized Fresh.in Admin Portal API Configuration (Backend Integration Ready).
 *
 * Security & Architecture Boundaries:
 * - Backend APIs, database persistence, and admin authentication are built by the backend team.
 * - Do NOT invent backend API endpoints, hardcode admin credentials, or expose secrets/API keys.
 * - While endpoints are null or VITE_ADMIN_API_URL is unset, requests fail honestly with a
 *   clear integration-pending message instead of raw "Failed to fetch" or fake auth bypasses.
 */

const ADMIN_SESSION_STORAGE_KEY = 'freshin_admin_session_token_v1';

const ENV_API_URL =
  typeof import.meta !== 'undefined' && import.meta.env
    ? String(import.meta.env.VITE_ADMIN_API_URL || '').trim()
    : '';

export const ADMIN_API_CONFIG = {
  baseUrl: ENV_API_URL,
  // BACKEND INTEGRATION POINTS: Populate exact routes once confirmed by the backend team.
  endpoints: {
    auth: {
      login: null,
      logout: null,
      me: null,
      changePassword: null,
    },
    dashboard: {
      overview: null,
      analytics: null,
    },
    products: {
      list: null,
      create: null,
      update: null,
      remove: null,
      uploadImage: null,
    },
    categories: {
      list: null,
      create: null,
      update: null,
      remove: null,
    },
    orders: {
      list: null,
      detail: null,
      updateStatus: null,
    },
    customers: {
      list: null,
      detail: null,
      updateStatus: null,
    },
    inventory: {
      list: null,
      adjustStock: null,
      movements: null,
    },
    coupons: {
      list: null,
      create: null,
      update: null,
      remove: null,
    },
    delivery: {
      list: null,
      assignPartner: null,
      updateStatus: null,
    },
    reports: {
      summary: null,
    },
    settings: {
      get: null,
      update: null,
    },
  },
  authTokenStrategy: 'PENDING_BACKEND_CONTRACT',
};

export function isAdminBackendConfigured(config = ADMIN_API_CONFIG) {
  const base = String(config?.baseUrl || '').trim();
  return Boolean(base && (base.startsWith('https://') || base.startsWith('http://')));
}

export function getAdminSessionToken() {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY) || '';
    }
  } catch {
    // Ignore storage privacy restrictions
  }
  return '';
}

export function setAdminSessionToken(token) {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      if (token) {
        window.sessionStorage.setItem(ADMIN_SESSION_STORAGE_KEY, token);
      } else {
        window.sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage privacy restrictions
  }
}

export function isAdminEndpointConfigured(domain, action, config = ADMIN_API_CONFIG) {
  if (!isAdminBackendConfigured(config)) return false;
  const route = config?.endpoints?.[domain]?.[action];
  return Boolean(typeof route === 'string' && route.trim().length > 0);
}

export function buildAdminApiUrl(domain, action, pathParams = {}, config = ADMIN_API_CONFIG) {
  if (!isAdminEndpointConfigured(domain, action, config)) return null;
  const base = String(config.baseUrl).replace(/\/$/, '');
  let route = String(config.endpoints[domain][action]).trim();
  Object.entries(pathParams).forEach(([key, value]) => {
    route = route.replace(`:${key}`, encodeURIComponent(String(value)));
  });
  return route.startsWith('/') ? `${base}${route}` : `${base}/${route}`;
}

export function resolveAdminImageUrl(rawUrl, config = ADMIN_API_CONFIG) {
  if (!rawUrl || typeof rawUrl !== 'string') return '/assets/fruits/apples.png';
  if (rawUrl.startsWith('/uploads/') && isAdminBackendConfigured(config)) {
    return `${String(config.baseUrl).replace(/\/$/, '')}${rawUrl}`;
  }
  return rawUrl;
}

export function normalizeNetworkErrorMessage(err, targetBaseUrl = ADMIN_API_CONFIG.baseUrl) {
  const msg = String(err?.message || '').trim();
  if (!msg || /failed to fetch|networkerror|load failed/i.test(msg)) {
    const dest = targetBaseUrl ? ` (${targetBaseUrl})` : '';
    return `Unable to reach the Fresh.in Admin backend server${dest}. Verify that the backend service is running, CORS allows this origin, and VITE_ADMIN_API_URL is configured.`;
  }
  return msg;
}

export async function callAdminEndpoint({
  domain,
  action,
  method = 'GET',
  body = null,
  pathParams = {},
  config = ADMIN_API_CONFIG,
  fetchImpl = typeof fetch === 'function' ? fetch : null,
}) {
  if (!isAdminBackendConfigured(config) || !isAdminEndpointConfigured(domain, action, config)) {
    return {
      ok: false,
      status: 0,
      source: 'unconfigured',
      pendingBackendIntegration: true,
      error: `Backend endpoint "${domain}.${action}" is pending integration by the backend team.`,
      data: null,
    };
  }

  if (typeof fetchImpl !== 'function') {
    return {
      ok: false,
      status: 0,
      source: 'network',
      pendingBackendIntegration: false,
      error: 'Fetch API is unavailable in the current environment.',
      data: null,
    };
  }

  const url = buildAdminApiUrl(domain, action, pathParams, config);
  const token = getAdminSessionToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const response = await fetchImpl(url, {
      method,
      credentials: 'include',
      headers,
      ...(body !== null && method !== 'GET' ? { body: JSON.stringify(body) } : {}),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        source: 'backend',
        pendingBackendIntegration: false,
        error: payload.error || payload.message || `Server returned HTTP ${response.status}.`,
        data: null,
      };
    }

    return {
      ok: true,
      status: response.status,
      source: 'backend',
      pendingBackendIntegration: false,
      data: payload.data ?? payload,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      source: 'network',
      pendingBackendIntegration: false,
      error: normalizeNetworkErrorMessage(err, config.baseUrl),
      data: null,
    };
  }
}

export async function callAdminEndpointOrFallback({
  domain,
  action,
  method = 'GET',
  body = null,
  pathParams = {},
  localFallback,
}) {
  if (!isAdminEndpointConfigured(domain, action)) {
    const data = typeof localFallback === 'function' ? localFallback() : localFallback;
    return {
      ok: true,
      source: 'local_mock',
      pendingBackendIntegration: true,
      data,
    };
  }

  return callAdminEndpoint({ domain, action, method, body, pathParams });
}
