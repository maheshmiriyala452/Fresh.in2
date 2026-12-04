import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import {
  DEFAULT_GUEST_PROFILE,
  profileService,
} from '../services/profileService';
import { useTheme } from './ThemeContext';

export const UserProfileContext = createContext(null);

export function UserProfileProvider({ children }) {
  const { themeMode, setThemeMode } = useTheme();
  const [profile, setProfile] = useState(DEFAULT_GUEST_PROFILE);
  const [addresses, setAddresses] = useState([]);
  const [orders, setOrders] = useState([]);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(() => profileService.isBackendConfigured());
  const [backendConnected, setBackendConnected] = useState(false);
  const [profileError, setProfileError] = useState(null);

  const loadSessionOrGuest = useCallback(async () => {
    if (!profileService.isBackendConfigured()) {
      setBackendConnected(false);
      setIsAuthenticated(false);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setProfileError(null);

    const token = profileService.getStoredSessionToken();
    if (token) {
      const authRes = await profileService.fetchCurrentCustomerAsync();
      if (authRes.authenticated && authRes.profile) {
        setBackendConnected(true);
        setIsAuthenticated(true);
        setProfile(authRes.profile);
        setAddresses(authRes.addresses);
        setOrders(authRes.orders);
        if (authRes.profile.themePreference) {
          setThemeMode(authRes.profile.themePreference);
        }
        setIsLoading(false);
        return;
      }
    }

    setIsAuthenticated(false);
    const guestRes = await profileService.fetchProfileBundleAsync('guest-default');
    if (guestRes.fromBackend) {
      setBackendConnected(true);
      setProfile(guestRes.profile || DEFAULT_GUEST_PROFILE);
      setAddresses(guestRes.addresses);
      setOrders(guestRes.orders);
    } else {
      setBackendConnected(false);
      setProfile(DEFAULT_GUEST_PROFILE);
      setAddresses([]);
      setOrders([]);
      if (guestRes.error) setProfileError(guestRes.error);
    }
    setIsLoading(false);
  }, [setThemeMode]);

  useEffect(() => {
    loadSessionOrGuest();
  }, [loadSessionOrGuest]);

  const registerCustomer = useCallback(
    async ({ fullName, email, mobile, password, preferredMarketId = 'hyd' }) => {
      const res = await profileService.registerAsync({
        fullName,
        email,
        mobile,
        password,
        themePreference: themeMode,
        preferredMarketId,
      });
      setBackendConnected(true);
      setIsAuthenticated(true);
      setProfile(res.profile);
      setAddresses(res.addresses);
      setOrders(res.orders);
      return res.profile;
    },
    [themeMode]
  );

  const loginCustomer = useCallback(
    async ({ identifier, password }) => {
      const res = await profileService.loginAsync({ identifier, password });
      setBackendConnected(true);
      setIsAuthenticated(true);
      setProfile(res.profile);
      setAddresses(res.addresses);
      setOrders(res.orders);
      if (res.profile?.themePreference) {
        setThemeMode(res.profile.themePreference);
      }
      return res.profile;
    },
    [setThemeMode]
  );

  const defaultAddress = useMemo(
    () => addresses.find((a) => a.isDefault) || addresses[0] || null,
    [addresses]
  );

  const updateProfile = useCallback(
    async (patch) => {
      const nextPayload = {
        ...profile,
        ...patch,
        id: isAuthenticated ? profile.id : profile.id || 'guest-default',
      };
      const res = await profileService.saveProfileAsync(nextPayload);
      setProfile(res.data);
      if (res.fromBackend) setBackendConnected(true);
      if (patch.themePreference) {
        setThemeMode(patch.themePreference);
      }
      return res.data;
    },
    [profile, isAuthenticated, setThemeMode]
  );

  const persistThemePreference = useCallback(
    async (nextMode) => {
      const normalized = nextMode === 'dark' ? 'dark' : 'light';
      setThemeMode(normalized);
      if (isAuthenticated && profileService.isBackendConfigured()) {
        try {
          const res = await profileService.saveProfileAsync({
            ...profile,
            id: profile.id,
            themePreference: normalized,
          });
          setProfile(res.data);
        } catch {
          // Local storage theme persistence still holds even if request fails
        }
      }
    },
    [isAuthenticated, profile, setThemeMode]
  );

  const saveAddress = useCallback(
    async (addressInput) => {
      const res = await profileService.saveAddressAsync({
        ...addressInput,
        profileId: profile.id || 'guest-default',
      });
      const saved = res.data;
      setAddresses((prev) => {
        const exists = prev.some((a) => a.id === saved.id);
        const makeDefault = Boolean(saved.isDefault) || prev.length === 0;
        const baseList = prev.map((a) => (makeDefault ? { ...a, isDefault: false } : a));
        if (exists) {
          return baseList.map((a) =>
            a.id === saved.id ? { ...a, ...saved, isDefault: makeDefault || a.isDefault } : a
          );
        }
        return [{ ...saved, isDefault: makeDefault }, ...baseList];
      });
      return saved;
    },
    [profile.id]
  );

  const setDefaultAddress = useCallback(
    async (addressId) => {
      const target = addresses.find((a) => a.id === addressId);
      if (!target) return;
      await profileService.saveAddressAsync({
        ...target,
        isDefault: true,
        profileId: profile.id || 'guest-default',
      });
      setAddresses((prev) =>
        prev.map((a) => ({ ...a, isDefault: a.id === addressId }))
      );
    },
    [addresses, profile.id]
  );

  const deleteAddress = useCallback(async (addressId) => {
    await profileService.deleteAddressAsync(addressId);
    setAddresses((prev) => {
      const remaining = prev.filter((a) => a.id !== addressId);
      if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
        remaining[0] = { ...remaining[0], isDefault: true };
      }
      return remaining;
    });
  }, []);

  const recordPreparedOrder = useCallback(
    async (orderInput) => {
      const res = await profileService.prepareOrderAsync({
        ...orderInput,
        profileId: profile.id || 'guest-default',
      });
      const created = res.data;
      setOrders((prev) => [created, ...prev]);
      return created;
    },
    [profile.id]
  );

  const logoutSession = useCallback(async () => {
    await profileService.logoutAsync();
    setIsAuthenticated(false);
    setProfile(DEFAULT_GUEST_PROFILE);
    setAddresses([]);
    setOrders([]);
    if (profileService.isBackendConfigured()) {
      await loadSessionOrGuest();
    }
  }, [loadSessionOrGuest]);

  const value = useMemo(
    () => ({
      profile,
      addresses,
      defaultAddress,
      orders,
      isAuthenticated,
      isLoading,
      backendConnected,
      profileError,
      registerCustomer,
      loginCustomer,
      refreshProfile: loadSessionOrGuest,
      updateProfile,
      persistThemePreference,
      saveAddress,
      setDefaultAddress,
      deleteAddress,
      recordPreparedOrder,
      logoutSession,
    }),
    [
      profile,
      addresses,
      defaultAddress,
      orders,
      isAuthenticated,
      isLoading,
      backendConnected,
      profileError,
      registerCustomer,
      loginCustomer,
      loadSessionOrGuest,
      updateProfile,
      persistThemePreference,
      saveAddress,
      setDefaultAddress,
      deleteAddress,
      recordPreparedOrder,
      logoutSession,
    ]
  );

  return <UserProfileContext.Provider value={value}>{children}</UserProfileContext.Provider>;
}

export function useUserProfile() {
  const ctx = useContext(UserProfileContext);
  if (!ctx) {
    throw new Error('useUserProfile must be used within a UserProfileProvider');
  }
  return ctx;
}

export default UserProfileContext;
