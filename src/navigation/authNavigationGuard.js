/**
 * Authentication Navigation Guard Helpers (Integration Ready).
 *
 * Prepared so Checkout, Orders, Saved Addresses, or Profile sections can enforce
 * authenticated customer access cleanly once backend authentication is delivered.
 */

export const AUTH_GUARD_CONFIG = {
  // Set to true once the backend authentication endpoints and token verification are integrated.
  enforceAuth: false,
  protectedRoutes: ['Checkout', 'Payment', 'Orders', 'SavedAddresses'],
  authRoutes: ['Login', 'Register', 'ForgotPassword'],
  verifiedResetRoutes: ['ResetPassword', 'ChangePassword'],
  publicRoutes: ['Home', 'Explore', 'Cart', 'Wishlist', 'Profile'],
};

/**
 * Resolve whether navigation to `targetRoute` may proceed or should redirect safely.
 * ResetPassword / ChangePassword routes ALWAYS require an incoming email reset token
 * (to be verified server-side) or an already-verified reset token in memory.
 */
export function resolveNavigationWithAuthGuard({
  targetRoute,
  isAuthenticated = false,
  hasResetTokenOrVerification = false,
  hasVerifiedResetSession = false,
  enforceAuth = AUTH_GUARD_CONFIG.enforceAuth,
}) {
  const cleanRoute = String(targetRoute || 'Home').trim();
  const hasToken = Boolean(hasResetTokenOrVerification || hasVerifiedResetSession);

  if (AUTH_GUARD_CONFIG.verifiedResetRoutes.includes(cleanRoute) && !hasToken) {
    return {
      allowed: false,
      targetRoute: cleanRoute,
      redirectRoute: 'ForgotPassword',
      intendedRoute: null,
      requiresAuth: false,
      requiresResetVerification: true,
      securityMessage:
        'A valid password reset link is required before opening the Reset Password screen.',
    };
  }

  const requiresAuth = AUTH_GUARD_CONFIG.protectedRoutes.includes(cleanRoute);

  if (enforceAuth && requiresAuth && !isAuthenticated) {
    return {
      allowed: false,
      targetRoute: cleanRoute,
      redirectRoute: 'Login',
      intendedRoute: cleanRoute,
      requiresAuth: true,
      requiresResetVerification: false,
    };
  }

  return {
    allowed: true,
    targetRoute: cleanRoute,
    redirectRoute: null,
    intendedRoute: null,
    requiresAuth,
    requiresResetVerification: false,
  };
}

/**
 * Inspect Web or Native deep-link URL for password-reset links or direct URL access attempts.
 * Supports `?token=...`, `?resetToken=...`, `/reset-password?token=...`, `#reset-password?token=...`.
 * Blocks direct `/reset-password` or `?screen=ResetPassword` without a token.
 */
export function resolveWebAuthUrlIntent({
  pathname = '',
  hash = '',
  search = '',
} = {}) {
  const cleanPath = String(pathname || '').toLowerCase();
  const rawHash = String(hash || '').replace(/^#\/?/, '');
  const [hashRoutePart, hashQueryPart = ''] = rawHash.split('?');
  const cleanHashRoute = String(hashRoutePart || '').toLowerCase();

  const searchParams = new URLSearchParams(String(search || '').replace(/^\?/, ''));
  const hashParams = new URLSearchParams(hashQueryPart);

  const screenParam = String(
    searchParams.get('screen') ||
      searchParams.get('route') ||
      hashParams.get('screen') ||
      ''
  ).toLowerCase();

  const resetLinkToken = String(
    searchParams.get('token') ||
      searchParams.get('resetToken') ||
      hashParams.get('token') ||
      hashParams.get('resetToken') ||
      ''
  ).trim();

  const matchesResetPath =
    cleanPath.includes('reset-password') ||
    cleanPath.includes('change-password') ||
    cleanHashRoute === 'reset-password' ||
    cleanHashRoute === 'change-password' ||
    cleanHashRoute === 'resetpassword' ||
    cleanHashRoute === 'changepassword' ||
    screenParam === 'resetpassword' ||
    screenParam === 'changepassword';

  if (resetLinkToken) {
    return {
      targetRoute: 'ResetPassword',
      resetLinkToken,
      blockedDirectResetAccess: false,
    };
  }

  if (matchesResetPath) {
    return {
      targetRoute: 'ResetPassword',
      resetLinkToken: null,
      blockedDirectResetAccess: true,
    };
  }

  if (
    cleanPath.includes('forgot-password') ||
    cleanHashRoute === 'forgot-password' ||
    screenParam === 'forgotpassword'
  ) {
    return {
      targetRoute: 'ForgotPassword',
      resetLinkToken: null,
      blockedDirectResetAccess: false,
    };
  }

  return null;
}

export default resolveNavigationWithAuthGuard;
