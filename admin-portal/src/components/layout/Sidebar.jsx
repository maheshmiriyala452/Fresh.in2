import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Apple,
  FolderTree,
  ShoppingBag,
  Users,
  Boxes,
  TicketPercent,
  Truck,
  BarChart3,
  Settings,
  LogOut,
  X,
} from 'lucide-react';

export const ADMIN_NAV_ITEMS = [
  { key: 'dashboard', label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { key: 'products', label: 'Products', to: '/products', icon: Apple },
  { key: 'categories', label: 'Categories', to: '/categories', icon: FolderTree },
  { key: 'orders', label: 'Orders', to: '/orders', icon: ShoppingBag },
  { key: 'customers', label: 'Customers', to: '/customers', icon: Users },
  { key: 'inventory', label: 'Inventory Management', to: '/inventory', icon: Boxes },
  { key: 'coupons', label: 'Coupons & Offers', to: '/coupons', icon: TicketPercent },
  { key: 'delivery', label: 'Delivery Management', to: '/delivery', icon: Truck },
  { key: 'reports', label: 'Reports & Analytics', to: '/reports', icon: BarChart3 },
  { key: 'settings', label: 'Admin Settings', to: '/settings', icon: Settings },
];

export default function Sidebar({
  mobileOpen,
  onCloseMobile,
  onRequestLogout,
  pendingOrdersCount,
  lowStockCount,
  backendConnected = false,
}) {
  const navContent = (
    <aside className="flex flex-col h-full w-64 bg-[#0d3c0e] text-white select-none shadow-xl">
      {/* Fresh.in Brand Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white p-1 flex items-center justify-center shadow-sm">
            <img
              src="/assets/icons/fresh_in_logo.png"
              alt="Fresh.in"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-base font-extrabold tracking-tight text-white">Fresh.in</span>
              <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-[#d2fb64] text-[#0d3c0e]">
                Admin
              </span>
            </div>
            <p className="text-[11px] text-emerald-200/80">Produce Operations Hub</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-emerald-100 hover:bg-white/10"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Scrollable Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {ADMIN_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const badge =
            item.key === 'orders' && pendingOrdersCount !== null && pendingOrdersCount > 0
              ? pendingOrdersCount
              : item.key === 'inventory' && lowStockCount !== null && lowStockCount > 0
                ? lowStockCount
                : null;

          return (
            <NavLink
              key={item.key}
              to={item.to}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-[#d2fb64] text-[#0d3c0e] font-bold shadow-sm'
                    : 'text-emerald-50/90 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#0d3c0e]' : 'text-[#d2fb64]'}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {badge !== null && (
                    <span
                      className={`ml-2 px-1.5 py-0.5 text-[10px] font-bold rounded-full ${
                        isActive ? 'bg-[#0d3c0e] text-[#d2fb64]' : 'bg-white/15 text-[#d2fb64]'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Integration Status + Logout Button */}
      <div className="p-3 border-t border-white/10 space-y-2.5">
        <div className="px-3 py-2 rounded-xl bg-white/5 border border-white/10">
          <p className="text-[11px] font-semibold text-[#d2fb64]">
            {backendConnected ? 'Live Backend API' : 'Backend API Pending'}
          </p>
          <p className="text-[10px] text-emerald-100/75 mt-0.5">
            {backendConnected
              ? 'Connected • Verified database records'
              : 'No dummy data • Ready for backend endpoints'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            onCloseMobile?.();
            onRequestLogout?.();
          }}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-rose-200 hover:bg-rose-500/20 hover:text-white transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );

  return (
    <>
      {/* Fixed Desktop Sidebar */}
      <div className="hidden lg:block shrink-0">{navContent}</div>

      {/* Mobile & Tablet Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={onCloseMobile} />
          <div className="relative z-50 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
}
