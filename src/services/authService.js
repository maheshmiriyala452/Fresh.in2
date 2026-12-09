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
  baseUrl: (
    process.env.EXPO_PUBLIC_AUTH_API_URL ||
    process.env.EXPO_PUBLIC_CUSTOMER_API_URL ||
    process.env.EXPO_PUBLIC_CATALOG_API_URL ||
    ''
  ).trim(),
  // BACKEND INTEGRATION POINT: Populate endpoint paths once confirmed with Ashish (backend developer).
  endpoints: {
    register: null,
    login: null,
    logout: null,
    getCurrentUser: null,
    requestPasswordReset: null, // Suggested: '/auth/forgot-password'
    verifyResetToken: null,     // Suggested: '/auth/verify-reset-token'
    resetPassword: null,        // Suggested: '/auth/reset-password'
  },
  // Pending security alignment with backend team before persisting any session token locally.
  tokenStorageStrategy: 'PENDING_CONFIRMATION',
};

export const PASSWORD_RESET_LINK_POLICY = {
  tokenExpiryMinutes: 15,
  requestCooldownSeconds: 60,
};

export function isAuthEndpointConfigured(endpointKey, config = AUTH_API_CONFIG) {
  const baseUrl = config?.baseUrl;
  const endpointPath = config?.endpoints?.[endpointKey];
  return Boolean(
    baseUrl &&
      (baseUrl.startsWith('https://') || baseUrl.startsWith('http://')) &&
      typeof endpointPath === 'string' &&
      endpointPath.trim().length > 0
  );
}

function buildAuthUrl(endpointKey, config = AUTH_API_CONFIG) {
  if (!isAuthEndpointConfigured(endpointKey, config)) return null;
  const base = String(config.baseUrl).replace(/\/$/, '');
  const path = String(config.endpoints[endpointKey]).trim();
  return path.startsWith('/') ? `${base}${path}` : `${base}/${path}`;
}

export function validateEmailFormat(email) {
  const cleanEmail = String(email || '').trim();
  if (!cleanEmail) {
    return { isValid: false, error: 'Registered email address is required.', cleanEmail };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      isValid: false,
      error: 'Enter a valid email address (e.g. name@example.com).',
      cleanEmail,
    };
  }
  return { isValid: true, error: null, cleanEmail };
}

export function validateResetPasswordForm({ newPassword, confirmPassword }) {
  const errors = {};
  const pass = String(newPassword || '');
  const confirm = String(confirmPassword || '');

  if (!pass) {
    errors.newPassword = 'New password is required.';
  } else if (pass.length < 8 || !/[A-Za-z]/.test(pass) || !/\d/.test(pass)) {
    errors.newPassword =
      'Password must be at least 8 characters and include both letters and numbers.';
  }

  if (!confirm) {
    errors.confirmPassword = 'Please confirm your new password.';
  } else if (confirm !== pass) {
    errors.confirmPassword = 'New password and confirm password do not match.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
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

  /**
   * BACKEND INTEGRATION POINT: Request Email Password Reset Link
   * Never exposes whether an email is registered through differing responses.
   * Rate-limited on server (HTTP 429) and never simulates email delivery locally.
   */
  requestPasswordReset: async ({
    email,
    config = AUTH_API_CONFIG,
    fetchImpl = typeof fetch === 'function' ? fetch : null,
  }) => {
    const emailCheck = validateEmailFormat(email);
    if (!emailCheck.isValid) {
      return {
        ok: false,
        sent: false,
        pendingBackendIntegration: false,
        validationErrors: { email: emailCheck.error },
        error: emailCheck.error,
      };
    }

    if (!isAuthEndpointConfigured('requestPasswordReset', config)) {
      return {
        ok: false,
        sent: false,
        pendingBackendIntegration: true,
        error:
          'Password reset email delivery is not connected yet. The backend forgot-password API endpoint must be configured first.',
      };
    }

    if (typeof fetchImpl !== 'function') {
      return {
        ok: false,
        sent: false,
        pendingBackendIntegration: false,
        error: 'Network client is unavailable in this environment.',
      };
    }

    try {
      const response = await fetchImpl(buildAuthUrl('requestPasswordReset', config), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ email: emailCheck.cleanEmail }),
      });
      const payload = await response.json().catch(() => ({}));
      const data = payload.data ?? payload;

      if (response.status === 429 || String(data.code || payload.code || '').toUpperCase() === 'RATE_LIMITED') {
        const retryAfterSeconds = Number(
          data.retryAfterSeconds || response.headers?.get?.('Retry-After') || PASSWORD_RESET_LINK_POLICY.requestCooldownSeconds
        );
        return {
          ok: false,
          sent: false,
          rateLimited: true,
          retryAfterSeconds,
          pendingBackendIntegration: false,
          error:
            payload.error ||
            payload.message ||
            `Too many password reset requests. Please wait ${retryAfterSeconds} seconds before trying again.`,
        };
      }

      if (!response.ok) {
        return {
          ok: false,
          sent: false,
          pendingBackendIntegration: false,
          error:
            payload.error ||
            payload.message ||
            'Unable to process your reset request right now. Please try again.',
        };
      }

      return {
        ok: true,
        sent: true,
        pendingBackendIntegration: false,
        message: 'If an account exists with this email, you will receive a password reset link.',
      };
    } catch (_err) {
      return {
        ok: false,
        sent: false,
        pendingBackendIntegration: false,
        error: 'Unable to reach the Fresh.in authentication server. Please try again shortly.',
      };
    }
  },

  /**
   * BACKEND INTEGRATION POINT: Validate Email Reset Link Token
   * Always validates the token server-side before showing New Password inputs.
   * Explicitly handles invalid, expired, reused, and rate-limited tokens.
   */
  verifyResetToken: async ({
    token,
    config = AUTH_API_CONFIG,
    fetchImpl = typeof fetch === 'function' ? fetch : null,
  }) => {
    const cleanToken = String(token || '').trim();
    if (!cleanToken) {
      return {
        ok: false,
        valid: false,
        pendingBackendIntegration: false,
        errorCode: 'TOKEN_MISSING',
        error: 'Password reset token is missing. Please request a new reset link.',
      };
    }

    if (!isAuthEndpointConfigured('verifyResetToken', config)) {
      return {
        ok: false,
        valid: false,
        pendingBackendIntegration: true,
        errorCode: 'PENDING_BACKEND',
        error:
          'Reset-link verification is not connected yet because the backend verify-reset-token API endpoint is pending.',
      };
    }

    if (typeof fetchImpl !== 'function') {
      return {
        ok: false,
        valid: false,
        pendingBackendIntegration: false,
        errorCode: 'NETWORK_UNAVAILABLE',
        error: 'Network client is unavailable in this environment.',
      };
    }

    try {
      const response = await fetchImpl(buildAuthUrl('verifyResetToken', config), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ token: cleanToken }),
      });
      const payload = await response.json().catch(() => ({}));
      const data = payload.data ?? payload;
      const errCode = String(data.code || payload.code || '').toUpperCase();
      const isValidToken = Boolean(response.ok && (data.valid === true || payload.valid === true));

      if (!isValidToken) {
        const isRateLimited = response.status === 429 || errCode === 'RATE_LIMITED';
        const isExpired = response.status === 410 || errCode === 'TOKEN_EXPIRED';
        const isUsed = response.status === 409 || errCode === 'TOKEN_USED';
        let friendly = payload.error || payload.message;
        if (!friendly) {
          if (isRateLimited) {
            friendly = 'Too many verification attempts. Please try again later.';
          } else if (isExpired) {
            friendly = 'This password reset link has expired. Please request a new reset link.';
          } else if (isUsed) {
            friendly = 'This password reset link has already been used. Please request a new reset link.';
          } else {
            friendly = 'This password reset link is invalid. Please request a new reset link.';
          }
        }
        return {
          ok: false,
          valid: false,
          pendingBackendIntegration: false,
          errorCode:
            errCode ||
            (isRateLimited
              ? 'RATE_LIMITED'
              : isExpired
                ? 'TOKEN_EXPIRED'
                : isUsed
                  ? 'TOKEN_USED'
                  : 'TOKEN_INVALID'),
          error: friendly,
        };
      }

      return {
        ok: true,
        valid: true,
        pendingBackendIntegration: false,
        token: cleanToken,
      };
    } catch (_err) {
      return {
        ok: false,
        valid: false,
        pendingBackendIntegration: false,
        errorCode: 'NETWORK_ERROR',
        error: 'Unable to validate reset link right now. Please check your connection.',
      };
    }
  },

  /**
   * BACKEND INTEGRATION POINT: Complete Password Reset with Verified Reset Token
   * Requires a valid server-verified token in memory. Never stores tokens or passwords locally.
   */
  resetPassword: async ({
    token,
    resetToken,
    newPassword,
    confirmPassword,
    config = AUTH_API_CONFIG,
    fetchImpl = typeof fetch === 'function' ? fetch : null,
  }) => {
    const cleanToken = String(token || resetToken || '').trim();
    if (!cleanToken) {
      return {
        ok: false,
        pendingBackendIntegration: false,
        requiresVerification: true,
        errorCode: 'TOKEN_MISSING',
        error: 'A valid password reset link is required before changing your password.',
      };
    }

    const validation = validateResetPasswordForm({ newPassword, confirmPassword });
    if (!validation.isValid) {
      return {
        ok: false,
        pendingBackendIntegration: false,
        validationErrors: validation.errors,
        error: 'Please fix the highlighted password fields.',
      };
    }

    if (!isAuthEndpointConfigured('resetPassword', config)) {
      return {
        ok: false,
        pendingBackendIntegration: true,
        error:
          'Backend password-reset API is not connected yet. Password was not changed.',
      };
    }

    if (typeof fetchImpl !== 'function') {
      return {
        ok: false,
        pendingBackendIntegration: false,
        error: 'Network client is unavailable in this environment.',
      };
    }

    try {
      const response = await fetchImpl(buildAuthUrl('resetPassword', config), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          token: cleanToken,
          newPassword: String(newPassword),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      const data = payload.data ?? payload;
      const errCode = String(data.code || payload.code || '').toUpperCase();

      if (!response.ok) {
        const tokenRejected =
          response.status === 401 ||
          response.status === 404 ||
          response.status === 409 ||
          response.status === 410 ||
          errCode === 'TOKEN_INVALID' ||
          errCode === 'TOKEN_EXPIRED' ||
          errCode === 'TOKEN_USED';
        return {
          ok: false,
          pendingBackendIntegration: false,
          requiresVerification: tokenRejected,
          errorCode: errCode || (tokenRejected ? 'TOKEN_REJECTED' : 'RESET_FAILED'),
          error:
            payload.error ||
            payload.message ||
            (tokenRejected
              ? 'This password reset link is invalid, expired, or already used. Please request a new reset link.'
              : 'Unable to reset your password right now.'),
        };
      }

      return {
        ok: true,
        pendingBackendIntegration: false,
        message: 'Your password has been changed successfully.',
      };
    } catch (_err) {
      return {
        ok: false,
        pendingBackendIntegration: false,
        error: 'Unable to connect to the authentication server to update your password.',
      };
    }
  },
};

export default authService;
