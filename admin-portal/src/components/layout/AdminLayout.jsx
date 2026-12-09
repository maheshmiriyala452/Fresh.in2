import React, { useState, Component } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu, Sun, Moon, Bell, CheckCircle2, Info, ArrowLeft, AlertTriangle } from 'lucide-react';
import Sidebar, { ADMIN_NAV_ITEMS } from './Sidebar';
import ConfirmDialog from '../common/ConfirmDialog';
import { useAdmin } from '../../context/AdminContext';

class AdminRouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred on this page.',
    };
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-2xl bg-white dark:bg-[#132016] border border-rose-200 dark:border-rose-900 p-6 shadow-card text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="text-base font-extrabold text-[#0d3c0e] dark:text-white">
            Unable to Render Page Section
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            {this.state.message}
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                this.props.onRecoverDashboard?.();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0d3c0e] text-[#d2fb64] text-xs font-bold hover:opacity-95"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Dashboard
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function AdminLayout({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const {
    theme,
    toggleTheme,
    adminProfile,
    dashboardStats,
    backendConnected,
    toast,
    logoutAdmin,
  } = useAdmin();

  const currentNav =
    ADMIN_NAV_ITEMS.find((item) => location.pathname.startsWith(item.to)) || ADMIN_NAV_ITEMS[0];

  const initials = String(adminProfile.fullName || 'AD')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex h-screen overflow-hidden bg-[#f5fbf3] dark:bg-[#0d150f] text-[#111812] dark:text-[#eef5ef]">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onRequestLogout={() => setLogoutConfirmOpen(true)}
        pendingOrdersCount={dashboardStats.pendingOrders}
        lowStockCount={dashboardStats.lowStockProducts}
        backendConnected={backendConnected}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <header className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5 bg-white dark:bg-[#132016] border-b border-[#e3eee0] dark:border-[#223626]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-xl border border-[#dce8da] dark:border-[#273d2c] text-[#0d3c0e] dark:text-emerald-100 hover:bg-[#f0f7e6] dark:hover:bg-[#1b2e20]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold text-[#0d3c0e] dark:text-white truncate">
                {currentNav.label}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                Fresh.in Admin Portal • {adminProfile.marketHub}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Live Orders / Inventory Status Pill */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#f0f7e6] dark:bg-[#192b1d] border border-[#dcead8] dark:border-[#263c2b] text-xs font-semibold text-[#1c5228] dark:text-[#d2fb64]">
              <Bell className="w-3.5 h-3.5" />
              <span>
                {dashboardStats.ordersStatus === 'ready' && dashboardStats.inventoryStatus === 'ready'
                  ? `${dashboardStats.pendingOrders} pending • ${dashboardStats.lowStockProducts} low stock`
                  : backendConnected
                    ? 'Partial backend sync'
                    : 'Backend API pending'}
              </span>
            </div>

            {/* Theme Switch */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="p-2.5 rounded-xl bg-[#f4f8f3] dark:bg-[#1a2b1e] border border-[#dce8da] dark:border-[#273d2c] text-[#0d3c0e] dark:text-[#d2fb64] hover:bg-[#e8f4e4] dark:hover:bg-[#223827] transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Admin Profile Pill */}
            <div className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-full bg-[#f5fbf3] dark:bg-[#18281c] border border-[#e3eee0] dark:border-[#253a2a]">
              <div className="w-8 h-8 rounded-full bg-[#0d3c0e] text-[#d2fb64] flex items-center justify-center text-xs font-extrabold">
                {initials}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-bold text-[#0d3c0e] dark:text-white">{adminProfile.fullName}</p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">{adminProfile.role}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content Canvas */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-7xl mx-auto space-y-6">
            {!location.pathname.startsWith('/dashboard') && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <button
                    type="button"
                    onClick={() => navigate('/dashboard')}
                    className="font-semibold text-[#1b7a22] dark:text-[#d2fb64] hover:underline"
                  >
                    Dashboard
                  </button>
                  <span>/</span>
                  <span className="font-semibold text-[#0d3c0e] dark:text-white">
                    {currentNav.label}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/dashboard')}
                  aria-label="Back to Dashboard"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#132016] border border-[#dce8da] dark:border-[#273d2c] text-[#0d3c0e] dark:text-[#d2fb64] font-bold hover:bg-[#eaf5e6] dark:hover:bg-[#192b1d] transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Dashboard
                </button>
              </div>
            )}

            <AdminRouteErrorBoundary
              resetKey={location.pathname}
              onRecoverDashboard={() => navigate('/dashboard')}
            >
              {children}
            </AdminRouteErrorBoundary>
          </div>
        </main>
      </div>

      {/* Global Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#0d3c0e] text-white shadow-xl border border-[#d2fb64]/40 text-sm font-semibold">
          {toast.type === 'info' ? (
            <Info className="w-4 h-4 text-[#d2fb64] shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#d2fb64] shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Logout Confirmation */}
      <ConfirmDialog
        open={logoutConfirmOpen}
        title="Sign Out of Admin Portal"
        message="Are you sure you want to sign out of the Fresh.in Admin Portal?"
        confirmLabel="Logout"
        destructive={false}
        onConfirm={() => {
          setLogoutConfirmOpen(false);
          logoutAdmin();
        }}
        onCancel={() => setLogoutConfirmOpen(false)}
      />
    </div>
  );
}
