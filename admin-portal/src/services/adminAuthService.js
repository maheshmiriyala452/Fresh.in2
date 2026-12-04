import {
  callAdminEndpoint,
  setAdminSessionToken,
  getAdminSessionToken,
  isAdminBackendConfigured,
  isAdminEndpointConfigured,
} from './adminApiConfig.js';

export function validateAdminLoginForm({ email, password }) {
  const errors = {};
  const cleanEmail = String(email || '').trim();
  if (!cleanEmail) {
    errors.email = 'Administrator email address is required.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    errors.email = 'Enter a valid email address.';
  }

  if (!password) {
    errors.password = 'Password is required.';
  } else if (String(password).length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validatePasswordChange({ currentPassword, newPassword, confirmPassword }) {
  const errors = {};
  if (!String(currentPassword || '')) {
    errors.currentPassword = 'Current password is required.';
  }
  const pass = String(newPassword || '');
  if (pass.length < 8 || !/[A-Za-z]/.test(pass) || !/\d/.test(pass)) {
    errors.newPassword = 'New password must be 8+ characters with letters and numbers.';
  }
  if (confirmPassword !== newPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

export const adminAuthService = {
  isBackendReady: () =>
    isAdminBackendConfigured() && isAdminEndpointConfigured('auth', 'login'),

  hasStoredToken: () => Boolean(getAdminSessionToken()),

  /**
   * BACKEND INTEGRATION POINT: Verify current authenticated admin session.
   * Never fabricates an authenticated user client-side.
   */
  checkSession: async () => {
    if (!isAdminBackendConfigured() || !isAdminEndpointConfigured('auth', 'me')) {
      return { ok: false, authenticated: false, pendingBackendIntegration: true };
    }
    if (!getAdminSessionToken()) {
      return { ok: false, authenticated: false };
    }
    const res = await callAdminEndpoint({
      domain: 'auth',
      action: 'me',
      method: 'GET',
    });
    if (!res.ok) {
      setAdminSessionToken('');
      return {
        ok: false,
        authenticated: false,
        pendingBackendIntegration: Boolean(res.pendingBackendIntegration),
        error: res.error,
      };
    }
    return {
      ok: true,
      authenticated: Boolean(res.data?.authenticated !== false),
      profile: res.data?.profile || res.data?.user || null,
    };
  },

  /**
   * BACKEND INTEGRATION POINT: Admin Login API
   * Submits administrator email and password once the backend auth endpoint is configured.
   */
  login: async ({ email, password }) => {
    const check = validateAdminLoginForm({ email, password });
    if (!check.isValid) {
      return {
        ok: false,
        authenticated: false,
        validationErrors: check.errors,
        error: Object.values(check.errors)[0] || 'Enter valid administrator credentials.',
      };
    }

    if (!isAdminBackendConfigured() || !isAdminEndpointConfigured('auth', 'login')) {
      return {
        ok: false,
        authenticated: false,
        pendingBackendIntegration: true,
        error:
          'Backend admin authentication API is awaiting configuration. Configure VITE_ADMIN_API_URL and auth endpoints once delivered by the backend team.',
      };
    }

    const res = await callAdminEndpoint({
      domain: 'auth',
      action: 'login',
      method: 'POST',
      body: { email: String(email).trim(), password },
    });

    if (!res.ok) {
      return {
        ok: false,
        authenticated: false,
        pendingBackendIntegration: Boolean(res.pendingBackendIntegration),
        error: res.error || 'Admin authentication failed.',
      };
    }

    if (res.data?.token) {
      setAdminSessionToken(res.data.token);
    }

    const authenticated = Boolean(res.data?.authenticated === true || res.data?.token || res.data?.profile);
    return {
      ok: authenticated,
      authenticated,
      profile: res.data?.profile || res.data?.user || null,
      error: authenticated ? null : 'Backend did not confirm an authenticated admin session.',
    };
  },

  /**
   * BACKEND INTEGRATION POINT: Admin Logout API
   */
  logout: async () => {
    if (isAdminBackendConfigured() && isAdminEndpointConfigured('auth', 'logout')) {
      await callAdminEndpoint({
        domain: 'auth',
        action: 'logout',
        method: 'POST',
        body: {},
      }).catch(() => {});
    }
    setAdminSessionToken('');
    return { ok: true, authenticated: false };
  },

  /**
   * BACKEND INTEGRATION POINT: Change Admin Password API
   */
  changePassword: async (payload) => {
    const check = validatePasswordChange(payload);
    if (!check.isValid) {
      return {
        ok: false,
        validationErrors: check.errors,
        error: Object.values(check.errors)[0],
      };
    }
    return callAdminEndpoint({
      domain: 'auth',
      action: 'changePassword',
      method: 'POST',
      body: {
        currentPassword: payload.currentPassword,
        newPassword: payload.newPassword,
      },
    });
  },
};

export default adminAuthService;
