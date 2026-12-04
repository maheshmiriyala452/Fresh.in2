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
  authRoutes: ['Login', 'Register'],
  publicRoutes: ['Home', 'Explore', 'Cart', 'Wishlist', 'Profile'],
};

/**
 * Resolve whether navigation to `targetRoute` may proceed or should redirect to Login.
 * Returns `{ allowed, targetRoute, redirectRoute, intendedRoute, requiresAuth }`.
 */
export function resolveNavigationWithAuthGuard({
  targetRoute,
  isAuthenticated = false,
  enforceAuth = AUTH_GUARD_CONFIG.enforceAuth,
}) {
  const cleanRoute = String(targetRoute || 'Home');
  const requiresAuth = AUTH_GUARD_CONFIG.protectedRoutes.includes(cleanRoute);

  if (enforceAuth && requiresAuth && !isAuthenticated) {
    return {
      allowed: false,
      targetRoute: cleanRoute,
      redirectRoute: 'Login',
      intendedRoute: cleanRoute,
      requiresAuth: true,
    };
  }

  return {
    allowed: true,
    targetRoute: cleanRoute,
    redirectRoute: null,
    intendedRoute: null,
    requiresAuth,
  };
}

export default resolveNavigationWithAuthGuard;
