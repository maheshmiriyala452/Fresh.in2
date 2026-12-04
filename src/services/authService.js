/**
 * Fresh.in Frontend Authentication Service (API Integration Ready).
 *
 * Security & Architecture Boundaries:
 * - Backend authentication APIs will be supplied separately by the backend team.
 * - Do NOT hardcode, invent, or guess backend routes, request payloads, or response DTOs here.
 * - NEVER store passwords in localStorage, AsyncStorage, or logs.
 * - Do NOT persist authentication tokens until the backend contract & secure storage mechanism
 *   (e.g., HttpOnly cookies on Web / SecureStore on native) are confirmed.
 */

export const AUTH_API_CONFIG = {
  baseUrl: (process.env.EXPO_PUBLIC_AUTH_API_URL || '').trim(),
  // BACKEND INTEGRATION POINT: Populate endpoint paths once shared by the backend team.
  endpoints: {
    register: null,
    login: null,
    logout: null,
    getCurrentUser: null,
  },
  // Pending security alignment with backend team before persisting any session token locally.
  tokenStorageStrategy: 'PENDING_CONFIRMATION',
};

export function isAuthEndpointConfigured(endpointKey) {
  const baseUrl = AUTH_API_CONFIG.baseUrl;
  const endpointPath = AUTH_API_CONFIG.endpoints?.[endpointKey];
  return Boolean(
    baseUrl &&
      (baseUrl.startsWith('https://') || baseUrl.startsWith('http://')) &&
      typeof endpointPath === 'string' &&
      endpointPath.trim().length > 0
  );
}

export function validateLoginForm({ identifier, password }) {
  const errors = {};
  const trimmedId = String(identifier || '').trim();
  const cleanDigits = trimmedId.replace(/\s+/g, '');
  const pass = String(password || '');

  if (!trimmedId) {
    errors.identifier = 'Email address or mobile number is required.';
  } else {
    const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedId);
    const isValidMobile = /^[6-9]\d{9}$/.test(cleanDigits);
    if (!isValidEmail && !isValidMobile) {
      errors.identifier = 'Enter a valid email address or 10-digit Indian mobile number.';
    }
  }

  if (!pass) {
    errors.password = 'Password is required.';
  } else if (pass.length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateRegistrationForm({
  fullName,
  email,
  mobile,
  password,
  confirmPassword,
  acceptedTerms,
}) {
  const errors = {};
  const cleanName = String(fullName || '').trim();
  const cleanEmail = String(email || '').trim();
  const cleanMobile = String(mobile || '').replace(/\s+/g, '');
  const pass = String(password || '');
  const confirm = String(confirmPassword || '');

  if (!cleanName) {
    errors.fullName = 'Full name is required.';
  } else if (cleanName.length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  }

  if (!cleanEmail) {
    errors.email = 'Email address is required.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    errors.email = 'Enter a valid email address (e.g. name@example.com).';
  }

  if (!cleanMobile) {
    errors.mobile = 'Mobile number is required.';
  } else if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
    errors.mobile = 'Enter a valid 10-digit Indian mobile number.';
  }

  if (!pass) {
    errors.password = 'Password is required.';
  } else if (pass.length < 8 || !/[A-Za-z]/.test(pass) || !/\d/.test(pass)) {
    errors.password = 'Password must be at least 8 characters and include letters and numbers.';
  }

  if (!confirm) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (confirm !== pass) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  if (!acceptedTerms) {
    errors.acceptedTerms = 'Please accept the Terms and Conditions to continue.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

function buildPendingBackendResponse(actionName) {
  return {
    ok: false,
    authenticated: false,
    pendingBackendIntegration: true,
    user: null,
    error: `Backend authentication API for "${actionName}" is not configured yet. Please await the backend team's endpoint contract.`,
  };
}

export const authService = {
  getConfig: () => AUTH_API_CONFIG,

  isBackendReady: (actionName = 'login') => isAuthEndpointConfigured(actionName),

  /**
   * BACKEND INTEGRATION POINT: Registration API
   * Replace the pending-integration check with the confirmed fetch call once
   * the backend team provides the registration endpoint, request payload, and response format.
   * Never store or log the plaintext password.
   */
  register: async ({ fullName, email, mobile, password, confirmPassword, acceptedTerms }) => {
    const validation = validateRegistrationForm({
      fullName,
      email,
      mobile,
      password,
      confirmPassword,
      acceptedTerms,
    });
    if (!validation.isValid) {
      return {
        ok: false,
        authenticated: false,
        validationErrors: validation.errors,
        error: 'Please correct the highlighted registration fields.',
      };
    }

    if (!isAuthEndpointConfigured('register')) {
      return buildPendingBackendResponse('register');
    }

    // Placeholder hook: actual endpoint, HTTP headers, request schema, and token handling
    // must match the official backend API contract when delivered.
    return buildPendingBackendResponse('register');
  },

  /**
   * BACKEND INTEGRATION POINT: Login API
   * Replace with verified backend request once the login endpoint contract is confirmed.
   * Never store passwords locally or mark a user authenticated without server verification.
   */
  login: async ({ identifier, password, rememberMe = false }) => {
    const validation = validateLoginForm({ identifier, password });
    if (!validation.isValid) {
      return {
        ok: false,
        authenticated: false,
        validationErrors: validation.errors,
        error: 'Please enter valid sign-in credentials.',
      };
    }

    if (!isAuthEndpointConfigured('login')) {
      return {
        ...buildPendingBackendResponse('login'),
        rememberMeRequested: Boolean(rememberMe),
      };
    }

    return buildPendingBackendResponse('login');
  },

  /**
   * BACKEND INTEGRATION POINT: Logout API
   * Clear in-memory auth state and revoke server session once backend endpoint is confirmed.
   */
  logout: async () => {
    if (!isAuthEndpointConfigured('logout')) {
      return {
        ok: false,
        authenticated: false,
        pendingBackendIntegration: true,
        error: 'Logout backend endpoint is pending configuration.',
      };
    }

    return buildPendingBackendResponse('logout');
  },

  /**
   * BACKEND INTEGRATION POINT: Current Authenticated User API
   * Fetch verified session user from backend; never fabricate an authenticated user locally.
   */
  getCurrentUser: async () => {
    if (!isAuthEndpointConfigured('getCurrentUser')) {
      return {
        ok: false,
        authenticated: false,
        pendingBackendIntegration: true,
        user: null,
        error: 'Current user session endpoint is pending backend integration.',
      };
    }

    return buildPendingBackendResponse('getCurrentUser');
  },
};

export default authService;
