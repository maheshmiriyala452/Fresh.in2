import React, { useState, useEffect } from 'react';
import { Settings, User, Lock, Store, MapPin, Sun, Moon, LogOut } from 'lucide-react';
import ConfirmDialog from '../components/common/ConfirmDialog';
import StateBanner from '../components/common/StateBanner';
import { useAdmin } from '../context/AdminContext';
import { settingsService, validatePasswordChange } from '../services/settingsService';

export default function SettingsPage() {
  const {
    theme,
    toggleTheme,
    adminProfile,
    storeSettings,
    domainStatus,
    refreshBackendData,
    saveAdminProfile,
    saveStoreSettings,
    logoutAdmin,
    showToast,
  } = useAdmin();
  const settingsReady = domainStatus.settings.status === 'ready' && Boolean(storeSettings);

  const [profileForm, setProfileForm] = useState({
    fullName: adminProfile.fullName || '',
    email: adminProfile.email || '',
    mobile: adminProfile.mobile || '',
    role: adminProfile.role || '',
  });

  const [storeForm, setStoreForm] = useState({
    storeName: storeSettings?.storeName || '',
    supportEmail: storeSettings?.supportEmail || '',
    supportPhone: storeSettings?.supportPhone || '',
    freeDeliveryThreshold: storeSettings?.freeDeliveryThreshold ? String(storeSettings.freeDeliveryThreshold) : '',
    standardDeliveryFee: storeSettings?.standardDeliveryFee ? String(storeSettings.standardDeliveryFee) : '',
  });

  useEffect(() => {
    setProfileForm({
      fullName: adminProfile.fullName || '',
      email: adminProfile.email || '',
      mobile: adminProfile.mobile || '',
      role: adminProfile.role || '',
    });
  }, [adminProfile]);

  useEffect(() => {
    if (storeSettings) {
      setStoreForm({
        storeName: storeSettings.storeName || '',
        supportEmail: storeSettings.supportEmail || '',
        supportPhone: storeSettings.supportPhone || '',
        freeDeliveryThreshold:
          storeSettings.freeDeliveryThreshold !== undefined
            ? String(storeSettings.freeDeliveryThreshold)
            : '',
        standardDeliveryFee:
          storeSettings.standardDeliveryFee !== undefined
            ? String(storeSettings.standardDeliveryFee)
            : '',
      });
    }
  }, [storeSettings]);

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordErrors, setPasswordErrors] = useState({});
  const [passwordNotice, setPasswordNotice] = useState('');
  const [logoutConfirm, setLogoutConfirm] = useState(false);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    try {
      await saveAdminProfile(profileForm);
    } catch {
      // Honest backend-pending toast surfaced by AdminContext
    }
  };

  const handleStoreSave = async (e) => {
    e.preventDefault();
    try {
      await saveStoreSettings({
        ...storeForm,
        freeDeliveryThreshold: Number(storeForm.freeDeliveryThreshold || 499),
        standardDeliveryFee: Number(storeForm.standardDeliveryFee || 30),
      });
    } catch {
      // Honest backend-pending toast surfaced by AdminContext
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    const check = validatePasswordChange(passwordForm);
    setPasswordErrors(check.errors);
    if (!check.isValid) return;

    const res = await settingsService.changePassword(passwordForm);
    if (!res?.ok) {
      setPasswordNotice(
        res?.error ||
          'Backend password update endpoint is pending integration. No password was changed.'
      );
      showToast('Backend API required to update password', 'info');
      return;
    }
    setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setPasswordNotice('Admin password updated successfully.');
    showToast('Password updated successfully');
  };

  const toggleMarketHub = async (marketId) => {
    if (!storeSettings?.markets) return;
    const nextMarkets = storeSettings.markets.map((m) =>
      m.id === marketId ? { ...m, active: !m.active } : m
    );
    try {
      await saveStoreSettings({ markets: nextMarkets });
    } catch {
      // Honest backend-pending toast surfaced by AdminContext
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-4 shadow-card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[#0d3c0e] dark:text-white flex items-center gap-2">
            <Settings className="w-4 h-4 text-[#1b7a22] dark:text-[#d2fb64]" />
            Admin Settings & Store Operations
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure admin profile, store delivery rules, active Fresh.in hubs, and portal theme
          </p>
        </div>

        <button
          type="button"
          onClick={() => setLogoutConfirm(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900 text-xs font-bold hover:bg-rose-100"
        >
          <LogOut className="w-4 h-4" />
          Logout Admin Session
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Admin Profile */}
        <form
          onSubmit={handleProfileSave}
          className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card space-y-4"
        >
          <h3 className="text-sm font-extrabold text-[#0d3c0e] dark:text-white flex items-center gap-2">
            <User className="w-4 h-4 text-[#1b7a22] dark:text-[#d2fb64]" />
            Admin Profile
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="block font-bold mb-1">Full Name</label>
              <input
                type="text"
                value={profileForm.fullName}
                onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Role Title</label>
              <input
                type="text"
                value={profileForm.role}
                onChange={(e) => setProfileForm((p) => ({ ...p, role: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Email Address</label>
              <input
                type="email"
                value={profileForm.email}
                onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Mobile Number</label>
              <input
                type="text"
                value={profileForm.mobile}
                onChange={(e) => setProfileForm((p) => ({ ...p, mobile: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#1b7a22] hover:bg-[#145d1a] text-white text-xs font-bold"
          >
            Save Admin Profile
          </button>
        </form>

        {/* Change Password UI */}
        <form
          onSubmit={handlePasswordSubmit}
          className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card space-y-4"
        >
          <h3 className="text-sm font-extrabold text-[#0d3c0e] dark:text-white flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#1b7a22] dark:text-[#d2fb64]" />
            Security & Change Password
          </h3>
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-bold mb-1">Current Password</label>
              <input
                type="password"
                value={passwordForm.currentPassword}
                onChange={(e) => setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))}
                placeholder="Enter current password"
                className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
              />
              {passwordErrors.currentPassword && (
                <p className="text-rose-600 mt-1">{passwordErrors.currentPassword}</p>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">New Password</label>
                <input
                  type="password"
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))}
                  placeholder="Min 8 chars, letters + numbers"
                  className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
                />
                {passwordErrors.newPassword && (
                  <p className="text-rose-600 mt-1">{passwordErrors.newPassword}</p>
                )}
              </div>
              <div>
                <label className="block font-bold mb-1">Confirm New Password</label>
                <input
                  type="password"
                  value={passwordForm.confirmPassword}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                  placeholder="Confirm password"
                  className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
                />
                {passwordErrors.confirmPassword && (
                  <p className="text-rose-600 mt-1">{passwordErrors.confirmPassword}</p>
                )}
              </div>
            </div>
          </div>
          {passwordNotice && (
            <p className="text-xs px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
              {passwordNotice}
            </p>
          )}
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#0d3c0e] text-[#d2fb64] text-xs font-bold"
          >
            Update Password
          </button>
        </form>

        {/* Store Information */}
        <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card space-y-4">
          <h3 className="text-sm font-extrabold text-[#0d3c0e] dark:text-white flex items-center gap-2">
            <Store className="w-4 h-4 text-[#1b7a22] dark:text-[#d2fb64]" />
            Store Information & Delivery Charges
          </h3>
          {!settingsReady ? (
            <StateBanner
              type="unavailable"
              title="Store Settings API Pending"
              message="Verified store info and delivery thresholds will load once the backend Settings API is connected."
              onRetry={refreshBackendData}
            />
          ) : (
            <form onSubmit={handleStoreSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="block font-bold mb-1">Store Name</label>
                  <input
                    type="text"
                    value={storeForm.storeName}
                    onChange={(e) => setStoreForm((p) => ({ ...p, storeName: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Support Email</label>
                  <input
                    type="email"
                    value={storeForm.supportEmail}
                    onChange={(e) => setStoreForm((p) => ({ ...p, supportEmail: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Free Delivery Threshold (₹)</label>
                  <input
                    type="number"
                    value={storeForm.freeDeliveryThreshold}
                    onChange={(e) =>
                      setStoreForm((p) => ({ ...p, freeDeliveryThreshold: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Standard Delivery Fee (₹)</label>
                  <input
                    type="number"
                    value={storeForm.standardDeliveryFee}
                    onChange={(e) =>
                      setStoreForm((p) => ({ ...p, standardDeliveryFee: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl text-sm bg-[#f8fcf6] dark:bg-[#19281d] border border-[#dce8da] dark:border-[#273d2c]"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#1b7a22] hover:bg-[#145d1a] text-white text-xs font-bold"
              >
                Save Store Configuration
              </button>
            </form>
          )}
        </div>

        {/* Market / Location & Theme Preferences */}
        <div className="rounded-2xl bg-white dark:bg-[#132016] border border-[#e3eee0] dark:border-[#223626] p-5 shadow-card space-y-5">
          <div>
            <h3 className="text-sm font-extrabold text-[#0d3c0e] dark:text-white flex items-center gap-2 mb-3">
              {theme === 'dark' ? (
                <Moon className="w-4 h-4 text-[#d2fb64]" />
              ) : (
                <Sun className="w-4 h-4 text-[#1b7a22]" />
              )}
              Portal Theme Preferences
            </h3>
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#f5fbf3] dark:bg-[#18281c] border border-[#dce8da] dark:border-[#263c2b]">
              <div>
                <p className="text-xs font-bold">Current Theme: {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</p>
                <p className="text-[11px] text-slate-500">Applies across sidebar, analytics charts, and tables</p>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className="px-3.5 py-2 rounded-xl bg-[#0d3c0e] text-[#d2fb64] text-xs font-bold"
              >
                Switch to {theme === 'dark' ? 'Light' : 'Dark'}
              </button>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-extrabold text-[#0d3c0e] dark:text-white flex items-center gap-2 mb-2.5">
              <MapPin className="w-4 h-4 text-[#1b7a22] dark:text-[#d2fb64]" />
              Active Market & Mandi Locations
            </h3>
            {!settingsReady || !Array.isArray(storeSettings?.markets) ? (
              <StateBanner
                type="unavailable"
                title="Market Hubs Unavailable"
                message="Configured delivery hubs will display once the Settings API is connected."
              />
            ) : storeSettings.markets.length === 0 ? (
              <StateBanner type="empty" title="No market hubs configured yet." />
            ) : (
              <div className="space-y-2">
                {storeSettings.markets.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#f8fcf6] dark:bg-[#18281c] border border-[#e3eee0] dark:border-[#243829] text-xs"
                  >
                    <div>
                      <p className="font-bold">{m.label}</p>
                      <p className="text-[11px] text-slate-500">
                        {m.hub} {m.partnersCount ? `• ${m.partnersCount} riders` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleMarketHub(m.id)}
                      className={`px-2.5 py-1 rounded-full font-bold ${
                        m.active
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {m.active ? 'Active' : 'Paused'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={logoutConfirm}
        title="Confirm Admin Logout"
        message="Clear active admin session state? (Frontend login screen is temporarily disabled during UI testing.)"
        confirmLabel="Logout"
        destructive={false}
        onConfirm={() => {
          setLogoutConfirm(false);
          logoutAdmin();
        }}
        onCancel={() => setLogoutConfirm(false)}
      />
    </div>
  );
}
