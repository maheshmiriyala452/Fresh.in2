import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';

/**
 * Admin Route Guard Configuration (Backend Integration Ready).
 *
 * IMPORTANT: Temporary frontend-only development arrangement sets `requireAdminAuth` to `false`
 * so the Admin Portal opens directly on Dashboard for UI testing.
 * Set `requireAdminAuth: true` and mount the backend-connected Login component once the
 * backend team delivers verified admin authentication endpoints.
 */
export const ADMIN_AUTH_GUARD_CONFIG = {
  requireAdminAuth: false,
};

export default function AdminRouteGuard({ children }) {
  const { authChecking, isAuthenticated } = useAdmin();

  if (!ADMIN_AUTH_GUARD_CONFIG.requireAdminAuth) {
    return children;
  }

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5fbf3] dark:bg-[#0d150f] text-[#0d3c0e] dark:text-emerald-100 text-sm font-bold">
        Verifying Fresh.in Admin session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#f5fbf3] dark:bg-[#0d150f] text-[#111812] dark:text-[#eef5ef]">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#132016] border border-[#dcead8] dark:border-[#243829] p-6 text-center space-y-3 shadow-lg">
          <div className="w-12 h-12 rounded-2xl mx-auto bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-extrabold text-[#0d3c0e] dark:text-white">
            Admin Authentication Required
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Connect the backend team&apos;s Admin Login view and verified authentication API in
            `adminAuthService.js` before enabling protected production access.
          </p>
        </div>
      </div>
    );
  }

  return children;
}
