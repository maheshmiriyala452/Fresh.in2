import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
  Image,
  Switch,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useCatalog } from '../context/CatalogContext';
import { useUserProfile } from '../context/UserProfileContext';
import { useTheme } from '../context/ThemeContext';
import ProduceVisualCard from '../components/cards/ProduceVisualCard';
import {
  validateDeliveryAddress,
  sanitizePinCodeInput,
  assessMarketAddressCompatibility,
  detectCurrentLocationAsync,
} from '../services/checkoutService';
import {
  validateProfileDetails,
  validatePaymentPreference,
  validateRegistration,
  validateLogin,
  partitionOrdersByStatus,
  formatOrderStatusLabel,
} from '../services/profileService';

function getInitials(name) {
  const parts = String(name || 'Fresh User')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'GU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ProfileScreen({ onNavigateTab, onNotify }) {
  const { width: windowWidth } = useWindowDimensions();
  const isWideLayout = windowWidth >= 780;
  const isFourColDash = windowWidth >= 660;
  const scrollViewRef = useRef(null);
  const ordersYRef = useRef(0);
  const addressesYRef = useRef(0);

  const { colors, isDark } = useTheme();
  const { totalItems, addToCart, clearCart } = useCart();
  const { wishlistItems, wishlistCount, clearWishlist } = useWishlist();
  const {
    selectedLocation,
    availableLocations,
    setLocationById,
    products,
    getProductById,
    catalogMeta,
  } = useCatalog();
  const {
    profile,
    addresses,
    defaultAddress,
    orders,
    isAuthenticated,
    backendConnected,
    registerCustomer,
    loginCustomer,
    updateProfile,
    persistThemePreference,
    saveAddress,
    setDefaultAddress,
    deleteAddress,
    logoutSession,
  } = useUserProfile();

  // Fallback Auth Modal state (used when standalone Profile is mounted without onNavigateTab)
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({
    fullName: '',
    email: '',
    mobile: '',
    identifier: '',
    password: '',
  });
  const [authErrors, setAuthErrors] = useState({});
  const [authServerError, setAuthServerError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Edit Profile Modal state
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [profileForm, setProfileForm] = useState({
    fullName: profile.fullName || '',
    email: profile.email || '',
    mobile: profile.mobile || '',
  });
  const [profileFormErrors, setProfileFormErrors] = useState({});

  // Address Form Modal state
  const [addressModalVisible, setAddressModalVisible] = useState(false);
  const [addressForm, setAddressForm] = useState({
    id: null,
    label: 'Home',
    fullName: '',
    mobileNumber: '',
    houseNo: '',
    streetArea: '',
    city: selectedLocation?.city || '',
    state: selectedLocation?.state || '',
    pinCode: '',
    instructions: '',
    isDefault: false,
  });
  const [addressErrors, setAddressErrors] = useState({});
  const [detectingAddrGps, setDetectingAddrGps] = useState(false);
  const [addrGpsNote, setAddrGpsNote] = useState(null);

  const updateAddressField = (key, value) => {
    setAddressForm((a) => ({ ...a, [key]: value }));
    if (addressErrors[key]) {
      setAddressErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const addressCompatibility = useMemo(
    () =>
      assessMarketAddressCompatibility({
        address: addressForm,
        selectedLocation,
        availableLocations,
        backendConnected: Boolean(catalogMeta?.backendConnected),
      }),
    [addressForm, selectedLocation, availableLocations, catalogMeta?.backendConnected]
  );

  // Payment Preference inline editor
  const [paymentMethod, setPaymentMethod] = useState(profile.preferredPaymentMethod || 'UPI');
  const [upiId, setUpiId] = useState(profile.upiId || '');
  const [paymentError, setPaymentError] = useState(null);

  // My Orders Present / Previous segmentation + expanded order + logout confirm
  const [orderTab, setOrderTab] = useState('present'); // 'present' | 'previous'
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [logoutConfirmVisible, setLogoutConfirmVisible] = useState(false);

  useEffect(() => {
    setPaymentMethod(profile.preferredPaymentMethod || 'UPI');
    setUpiId(profile.upiId || '');
  }, [profile.preferredPaymentMethod, profile.upiId]);

  const { present: presentOrders, previous: previousOrders } = useMemo(
    () => partitionOrdersByStatus(orders),
    [orders]
  );

  const visibleOrders = orderTab === 'present' ? presentOrders : previousOrders;
  const isVerifiedAccount = Boolean(isAuthenticated && profile?.isRegistered);

  const scrollToOffset = (y) => {
    if (scrollViewRef.current && typeof scrollViewRef.current.scrollTo === 'function') {
      scrollViewRef.current.scrollTo({ y: Math.max(0, y - 12), animated: true });
    }
  };

  const openAuthModal = (mode = 'login') => {
    setAuthMode(mode);
    setAuthForm({
      fullName: '',
      email: '',
      mobile: '',
      identifier: '',
      password: '',
    });
    setAuthErrors({});
    setAuthServerError('');
    setAuthModalVisible(true);
  };

  const handleAuthSubmit = async () => {
    setAuthServerError('');
    if (authMode === 'register') {
      const check = validateRegistration(authForm);
      setAuthErrors(check.errors);
      if (!check.isValid) return;

      try {
        setAuthSubmitting(true);
        const created = await registerCustomer({
          fullName: authForm.fullName.trim(),
          email: authForm.email.trim(),
          mobile: authForm.mobile.trim(),
          password: authForm.password,
          preferredMarketId: selectedLocation.id,
        });
        setAuthModalVisible(false);
        if (onNotify) onNotify(`Welcome to Fresh.in, ${created.fullName}`);
      } catch (err) {
        setAuthServerError(err.message || 'Registration failed');
      } finally {
        setAuthSubmitting(false);
      }
      return;
    }

    const check = validateLogin({
      identifier: authForm.identifier,
      password: authForm.password,
    });
    setAuthErrors(check.errors);
    if (!check.isValid) return;

    try {
      setAuthSubmitting(true);
      const user = await loginCustomer({
        identifier: authForm.identifier.trim(),
        password: authForm.password,
      });
      setAuthModalVisible(false);
      if (user?.preferredMarketId && setLocationById) {
        setLocationById(user.preferredMarketId);
      }
      if (onNotify) onNotify(`Signed in as ${user.fullName}`);
    } catch (err) {
      setAuthServerError(err.message || 'Sign in failed');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const openEditProfile = () => {
    setProfileForm({
      fullName: profile.isGuest ? '' : profile.fullName || '',
      email: profile.email || '',
      mobile: profile.mobile || '',
    });
    setProfileFormErrors({});
    setEditModalVisible(true);
  };

  const handleSaveProfile = async () => {
    const check = validateProfileDetails(profileForm);
    setProfileFormErrors(check.errors);
    if (!check.isValid) return;

    try {
      await updateProfile({
        fullName: profileForm.fullName.trim(),
        email: profileForm.email.trim(),
        mobile: profileForm.mobile.trim(),
        preferredMarketId: selectedLocation.id,
      });
      setEditModalVisible(false);
      if (onNotify) onNotify('Profile details updated');
    } catch (err) {
      setProfileFormErrors({ fullName: err.message || 'Failed to update profile' });
    }
  };

  const openAddAddress = () => {
    setAddressForm({
      id: null,
      label: addresses.length === 0 ? 'Home' : 'Work',
      fullName: profile.isGuest ? '' : profile.fullName || '',
      mobileNumber: profile.mobile || '',
      houseNo: '',
      streetArea: '',
      city: selectedLocation?.city || '',
      state: selectedLocation?.state || '',
      pinCode: '',
      instructions: '',
      isDefault: addresses.length === 0,
    });
    setAddressErrors({});
    setAddrGpsNote(null);
    setAddressModalVisible(true);
  };

  const openEditAddress = (addr) => {
    setAddressForm({ ...addr });
    setAddressErrors({});
    setAddrGpsNote(null);
    setAddressModalVisible(true);
  };

  const handleDetectAddressGps = async () => {
    setDetectingAddrGps(true);
    setAddrGpsNote(null);
    const result = await detectCurrentLocationAsync();
    setDetectingAddrGps(false);

    const hasActualCoords =
      result?.ok &&
      Number.isFinite(result?.coords?.latitude) &&
      Number.isFinite(result?.coords?.longitude);

    if (hasActualCoords) {
      const det = result.detectedAddress || {};
      setAddressForm((prev) => ({
        ...prev,
        streetArea: det.streetArea || prev.streetArea,
        city: det.city || prev.city || selectedLocation?.city || '',
        state: det.state || prev.state || selectedLocation?.state || '',
        pinCode: det.pinCode || prev.pinCode,
      }));
      setAddressErrors((prev) => {
        const next = { ...prev };
        delete next.streetArea;
        if (det.city) delete next.city;
        if (det.state) delete next.state;
        if (det.pinCode) delete next.pinCode;
        return next;
      });
      setAddrGpsNote({
        ok: true,
        text: `GPS coordinates detected (${Number(result.coords.latitude).toFixed(4)}, ${Number(
          result.coords.longitude
        ).toFixed(4)}).`,
        instructions: null,
      });
    } else {
      setAddrGpsNote({
        ok: false,
        text: result?.error || 'Could not detect GPS location. Enter fields manually.',
        instructions: result?.instructions || null,
      });
    }
  };

  const handleSaveAddress = async () => {
    const check = validateDeliveryAddress(addressForm);
    setAddressErrors(check.errors);
    if (!check.isValid) return;

    try {
      await saveAddress(addressForm);
      setAddressModalVisible(false);
      if (onNotify) onNotify(addressForm.id ? 'Address updated' : 'Delivery address saved');
    } catch (err) {
      setAddressErrors({ fullName: err.message || 'Unable to save address' });
    }
  };

  const handleSavePaymentPreference = async () => {
    const check = validatePaymentPreference({
      preferredPaymentMethod: paymentMethod,
      upiId,
    });
    if (!check.isValid) {
      setPaymentError(check.errors.upiId || check.errors.preferredPaymentMethod);
      return;
    }
    setPaymentError(null);
    try {
      await updateProfile({
        preferredPaymentMethod: paymentMethod,
        upiId: paymentMethod === 'UPI' ? upiId.trim() : '',
      });
      if (onNotify) onNotify('Payment preference saved');
    } catch (err) {
      setPaymentError(err.message || 'Unable to save payment preference');
    }
  };

  const handleReorder = (order) => {
    const items = Array.isArray(order?.items) ? order.items : [];
    if (items.length === 0) return;

    let addedCount = 0;
    let skippedCount = 0;

    for (const item of items) {
      const liveProduct = getProductById ? getProductById(item.id) : null;
      if (liveProduct) {
        addToCart(liveProduct, Number(item.quantity || 1));
        addedCount += 1;
      } else {
        skippedCount += 1;
      }
    }

    if (addedCount > 0) {
      const suffix =
        skippedCount > 0 ? ` (${skippedCount} unavailable in ${selectedLocation.city})` : '';
      if (onNotify) onNotify(`Added ${addedCount} item(s) to cart for reorder${suffix}`);
      if (onNavigateTab) onNavigateTab('Cart');
    } else if (onNotify) {
      onNotify(`None of those items are currently in stock in ${selectedLocation.city}`);
    }
  };

  const handleConfirmLogout = async () => {
    await logoutSession();
    clearCart();
    clearWishlist();
    setLogoutConfirmVisible(false);
    if (onNotify) onNotify('Logged out — Guest Mode active');
  };

  const getOrderBadgeColors = (status) => {
    const st = String(status || '').toLowerCase();
    if (st === 'cancelled') {
      return { bg: colors.dangerBg, text: colors.dangerText, stripe: colors.dangerText };
    }
    if (st === 'delivered' || st === 'completed') {
      return { bg: colors.successBg, text: colors.successText, stripe: '#1b7a22' };
    }
    if (st === 'out_for_delivery' || st === 'packed' || st === 'processing') {
      return { bg: colors.warningBg, text: colors.warningText, stripe: '#e5a812' };
    }
    return { bg: colors.brandTintStrong, text: colors.primaryMedium, stripe: '#2e8b34' };
  };

  const renderHeroIdentityCard = () => (
    <View style={styles.heroOuter}>
      {/* Editorial Top Bar */}
      <View style={styles.editorialTopRow}>
        <View style={[styles.conceptBadge, { backgroundColor: '#d2fb64' }]}>
          <Ionicons name="leaf" size={12} color="#0d3c0e" style={{ marginRight: 5 }} />
          <Text style={styles.conceptBadgeText}>MY FRESH LIFESTYLE</Text>
        </View>
        <View
          style={[
            styles.hubMicroPill,
            {
              backgroundColor: isDark ? colors.surface : '#ffffff',
              borderColor: isDark ? colors.border : '#d7ead1',
            },
          ]}
        >
          <View style={styles.liveDot} />
          <Text style={[styles.hubMicroText, { color: colors.textHeading }]}>
            {selectedLocation.label}
          </Text>
        </View>
      </View>

      {/* Deep Forest Green Gradient-Style Identity Surface */}
      <View
        style={[
          styles.heroCard,
          {
            backgroundColor: isDark ? '#0e2d15' : '#0d3c0e',
            borderColor: isDark ? '#254a2e' : '#1b5a28',
          },
        ]}
      >
        {/* Subtle Decorative Botanical Orbs & Leaf Watermarks */}
        <View pointerEvents="none" style={styles.decorOrbTopRight} />
        <View pointerEvents="none" style={styles.decorOrbBottomLeft} />
        <View pointerEvents="none" style={styles.decorLeafWatermark}>
          <Ionicons name="leaf-outline" size={128} color="rgba(210, 251, 100, 0.11)" />
        </View>
        <View pointerEvents="none" style={styles.decorCitrusWatermark}>
          <Ionicons name="nutrition-outline" size={64} color="rgba(255, 255, 255, 0.08)" />
        </View>

        <View style={styles.heroMainRow}>
          {/* Large Avatar with Lime Halo Ring */}
          <View
            style={[
              styles.avatarHalo,
              {
                borderColor: isAuthenticated ? '#d2fb64' : 'rgba(210, 251, 100, 0.55)',
                backgroundColor: isAuthenticated ? '#1b5e28' : '#154a21',
              },
            ]}
          >
            {profile?.avatarUrl ? (
              <Image source={{ uri: profile.avatarUrl }} style={styles.avatarImage} />
            ) : isAuthenticated ? (
              <Text style={styles.heroInitials}>{getInitials(profile.fullName)}</Text>
            ) : (
              <Ionicons name="person-outline" size={34} color="#d2fb64" />
            )}
          </View>

          <View style={styles.heroIdentityCol}>
            <View style={styles.heroBadgesRow}>
              <View
                style={[
                  styles.membershipPill,
                  {
                    backgroundColor: isAuthenticated ? '#d2fb64' : 'rgba(255, 255, 255, 0.14)',
                  },
                ]}
              >
                <Ionicons
                  name={isAuthenticated ? 'sparkles' : 'person-circle-outline'}
                  size={12}
                  color={isAuthenticated ? '#0d3c0e' : '#e6f5ea'}
                  style={{ marginRight: 4 }}
                />
                <Text
                  style={[
                    styles.membershipPillText,
                    { color: isAuthenticated ? '#0d3c0e' : '#eef7eb' },
                  ]}
                >
                  {isAuthenticated ? 'Fresh Member' : 'Guest Mode'}
                </Text>
              </View>

              {isVerifiedAccount ? (
                <View style={styles.verifiedBadge}>
                  <Ionicons name="checkmark-circle" size={12} color="#86efac" style={{ marginRight: 4 }} />
                  <Text style={styles.verifiedBadgeText}>Verified Account</Text>
                </View>
              ) : null}
            </View>

            <Text style={styles.heroName} numberOfLines={1}>
              {profile.fullName || 'Guest Customer'}
            </Text>

            <Text style={styles.heroContactLine} numberOfLines={1}>
              {isAuthenticated
                ? `${profile.email || 'Email not set'} • ${profile.mobile || 'Mobile not set'}`
                : 'Guest Account • Sign in to save & sync your produce lifestyle'}
            </Text>

            <Text style={styles.heroSubMeta}>
              {selectedLocation.hubName} • {products.length} fresh items available
            </Text>
          </View>

          {isAuthenticated ? (
            <TouchableOpacity
              style={styles.heroEditBtn}
              onPress={openEditProfile}
              activeOpacity={0.8}
              accessibilityLabel="Edit Profile"
            >
              <Ionicons name="create-outline" size={15} color="#0d3c0e" />
              <Text style={styles.heroEditBtnText}>Edit Profile</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Bottom Dock Inside Hero Card */}
        {!isAuthenticated ? (
          <View style={styles.heroGuestDock}>
            <View style={styles.heroGuestCopy}>
              <Text style={styles.heroDockTitle}>Unlock personalised farm-fresh benefits</Text>
              <Text style={styles.heroDockSub}>
                Faster address selection, synced wishlist, and private order history.
              </Text>
            </View>
            <View style={styles.heroGuestActions}>
              <TouchableOpacity
                style={styles.heroSignInBtn}
                onPress={() => (onNavigateTab ? onNavigateTab('Login') : openAuthModal('login'))}
                activeOpacity={0.85}
                accessibilityLabel="Sign In"
              >
                <Text style={styles.heroSignInText}>Sign In</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.heroCreateBtn}
                onPress={() => (onNavigateTab ? onNavigateTab('Register') : openAuthModal('register'))}
                activeOpacity={0.85}
                accessibilityLabel="Create Account"
              >
                <Text style={styles.heroCreateText}>Create Account</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.heroMemberStatusBar}>
            <View style={styles.heroMemberItem}>
              <Ionicons name="shield-checkmark-outline" size={15} color="#d2fb64" style={{ marginRight: 6 }} />
              <Text style={styles.heroMemberBarText}>
                Account Status: Active {backendConnected ? '• Synced' : ''}
              </Text>
            </View>
            <View style={styles.heroMemberItem}>
              <Ionicons name="card-outline" size={15} color="#d2fb64" style={{ marginRight: 6 }} />
              <Text style={styles.heroMemberBarText}>
                Preferred Pay: {profile.preferredPaymentMethod || 'UPI'}
              </Text>
            </View>
          </View>
        )}
      </View>
    </View>
  );

  const renderDashboardGrid = () => {
    const metrics = [
      {
        key: 'orders',
        title: 'My Orders',
        value: orders.length,
        caption: orders.length === 1 ? '1 order placed' : 'Full history',
        icon: 'receipt-outline',
        medallionBg: isDark ? '#1a3622' : '#eaf7e6',
        medallionColor: isDark ? '#86efac' : '#176527',
        onPress: () => scrollToOffset(ordersYRef.current),
      },
      {
        key: 'active',
        title: 'Active Orders',
        value: presentOrders.length,
        caption: presentOrders.length > 0 ? 'Track progress' : 'No active orders',
        icon: 'bicycle-outline',
        medallionBg: isDark ? '#322610' : '#fef5db',
        medallionColor: isDark ? '#fcd34d' : '#b45309',
        onPress: () => {
          setOrderTab('present');
          scrollToOffset(ordersYRef.current);
        },
      },
      {
        key: 'wishlist',
        title: 'Wishlist',
        value: wishlistCount,
        caption: wishlistCount > 0 ? 'Saved produce' : 'Tap hearts to save',
        icon: 'heart-outline',
        medallionBg: isDark ? '#3a1a22' : '#fde8ee',
        medallionColor: isDark ? '#fda4af' : '#be123c',
        onPress: () => onNavigateTab && onNavigateTab('Wishlist'),
      },
      {
        key: 'addresses',
        title: 'Saved Addresses',
        value: addresses.length,
        caption: defaultAddress ? `${defaultAddress.label} default` : 'Add location',
        icon: 'location-outline',
        medallionBg: isDark ? '#162f2c' : '#e4f5f1',
        medallionColor: isDark ? '#5eead4' : '#0f766e',
        onPress: () => {
          if (addresses.length === 0) {
            openAddAddress();
          } else {
            scrollToOffset(addressesYRef.current);
          }
        },
      },
    ];

    return (
      <View style={styles.dashboardBlock}>
        <View style={styles.dashboardHeaderRow}>
          <Text style={[styles.dashboardHeading, { color: colors.textHeading }]}>
            Your Fresh Dashboard
          </Text>
          {totalItems > 0 ? (
            <TouchableOpacity
              style={[
                styles.cartShortcutChip,
                { backgroundColor: isDark ? '#1d3624' : '#e7f6e2', borderColor: colors.border },
              ]}
              onPress={() => onNavigateTab && onNavigateTab('Cart')}
              activeOpacity={0.8}
            >
              <Ionicons name="cart-outline" size={14} color={colors.primaryMedium} style={{ marginRight: 5 }} />
              <Text style={[styles.cartShortcutText, { color: colors.primaryMedium }]}>
                Cart ({totalItems}) →
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.metricGrid}>
          {metrics.map((m) => (
            <TouchableOpacity
              key={m.key}
              style={[
                styles.metricCard,
                isFourColDash ? styles.metricCardQuarter : styles.metricCardHalf,
                {
                  backgroundColor: colors.cardBg,
                  borderColor: isDark ? colors.cardBorder : '#e0eedb',
                },
              ]}
              onPress={m.onPress}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel={`Dashboard ${m.title}`}
            >
              <View style={styles.metricTopRow}>
                <View style={[styles.metricMedallion, { backgroundColor: m.medallionBg }]}>
                  <Ionicons name={m.icon} size={20} color={m.medallionColor} />
                </View>
                <Ionicons name="chevron-forward" size={15} color={colors.textMuted} />
              </View>
              <Text style={[styles.metricValue, { color: colors.textHeading }]}>{m.value}</Text>
              <Text style={[styles.metricTitle, { color: colors.textPrimary }]}>{m.title}</Text>
              <Text style={[styles.metricCaption, { color: colors.textMuted }]} numberOfLines={1}>
                {m.caption}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  };

  const renderSettingsCard = () => (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.cardBg, borderColor: isDark ? colors.cardBorder : '#e0eedb' },
      ]}
    >
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          <View style={[styles.sectionIconPill, { backgroundColor: colors.brandTint }]}>
            <Ionicons name="sparkles-outline" size={16} color={colors.primaryMedium} />
          </View>
          <Text style={[styles.sectionTitle, { color: colors.textHeading }]}>
            Lifestyle Preferences & Market
          </Text>
        </View>
      </View>

      {/* Dark / Light Theme Switcher */}
      <View
        style={[
          styles.settingRow,
          { backgroundColor: isDark ? colors.surfaceAlt : '#f5fbf3', borderColor: colors.border },
        ]}
      >
        <View style={styles.settingInfo}>
          <Ionicons
            name={isDark ? 'moon' : 'sunny'}
            size={20}
            color={isDark ? colors.limeGreen : colors.starYellow}
            style={styles.sectionIcon}
          />
          <View style={styles.settingTextCol}>
            <Text style={[styles.settingTitle, { color: colors.textPrimary }]}>
              Appearance Theme ({isDark ? 'Dark Mode' : 'Light Mode'})
            </Text>
            <Text style={[styles.settingDesc, { color: colors.textSecondary }]}>
              Switch across Home, Explore, Cart, Wishlist, Checkout & Profile
            </Text>
          </View>
        </View>
        <View style={styles.themeToggleControls}>
          <TouchableOpacity
            style={[
              styles.themePillBtn,
              { backgroundColor: !isDark ? '#1c5228' : colors.surface, borderColor: colors.border },
            ]}
            onPress={() => persistThemePreference('light')}
            accessibilityLabel="Switch to Light Theme"
          >
            <Text style={[styles.themePillText, { color: !isDark ? '#ffffff' : colors.textPrimary }]}>
              Light
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.themePillBtn,
              { backgroundColor: isDark ? '#1c5228' : colors.surface, borderColor: colors.border },
            ]}
            onPress={() => persistThemePreference('dark')}
            accessibilityLabel="Switch to Dark Theme"
          >
            <Text style={[styles.themePillText, { color: isDark ? '#ffffff' : colors.textPrimary }]}>
              Dark
            </Text>
          </TouchableOpacity>
          <Switch
            value={isDark}
            onValueChange={(val) => persistThemePreference(val ? 'dark' : 'light')}
            trackColor={{ false: '#cbd5e1', true: '#2e8b34' }}
            thumbColor={isDark ? colors.limeGreen : '#ffffff'}
            accessibilityLabel="Theme Switch"
          />
        </View>
      </View>

      {/* Preferred Market Hub Selector */}
      <Text style={[styles.subLabel, { color: colors.textSecondary, marginTop: 14 }]}>
        Default Delivery Market Hub
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {availableLocations.map((loc) => {
          const active = loc.id === selectedLocation.id;
          return (
            <TouchableOpacity
              key={loc.id}
              style={[
                styles.marketChip,
                { backgroundColor: isDark ? colors.surfaceAlt : '#f5fbf3', borderColor: colors.border },
                active && { backgroundColor: '#1c5228', borderColor: '#1c5228' },
              ]}
              onPress={() => {
                setLocationById && setLocationById(loc.id);
                if (isAuthenticated) {
                  updateProfile({ preferredMarketId: loc.id }).catch(() => {});
                }
                if (onNotify) onNotify(`Delivery hub switched to ${loc.label}`);
              }}
              activeOpacity={0.8}
            >
              <Ionicons
                name={active ? 'location' : 'location-outline'}
                size={13}
                color={active ? '#d2fb64' : colors.primaryMedium}
                style={{ marginRight: 5 }}
              />
              <Text
                style={[
                  styles.marketChipText,
                  { color: active ? '#ffffff' : colors.textPrimary },
                ]}
              >
                {loc.city}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  const renderAddressesSection = () => (
    <View
      onLayout={(e) => {
        addressesYRef.current = e.nativeEvent.layout.y;
      }}
      style={[
        styles.card,
        { backgroundColor: colors.cardBg, borderColor: isDark ? colors.cardBorder : '#e0eedb' },
      ]}
    >
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          <View style={[styles.sectionIconPill, { backgroundColor: colors.brandTint }]}>
            <Ionicons name="location-outline" size={16} color={colors.primaryMedium} />
          </View>
          <Text style={[styles.sectionTitle, { color: colors.textHeading }]}>
            Saved Delivery Addresses ({addresses.length})
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.smallPrimaryBtn, { backgroundColor: '#1c5228' }]}
          onPress={openAddAddress}
          activeOpacity={0.8}
          accessibilityLabel="Add Delivery Address"
        >
          <Ionicons name="add" size={15} color="#ffffff" />
          <Text style={styles.smallPrimaryBtnText}>Add New</Text>
        </TouchableOpacity>
      </View>

      {addresses.length === 0 ? (
        <View
          style={[
            styles.emptyInlineBox,
            { backgroundColor: isDark ? colors.surfaceAlt : '#f6fbf4', borderColor: colors.border },
          ]}
        >
          <Ionicons name="map-outline" size={22} color={colors.primaryMedium} style={{ marginBottom: 6 }} />
          <Text style={[styles.emptySectionText, { color: colors.textSecondary, textAlign: 'center' }]}>
            No saved delivery addresses yet. Add a manual address or detect with GPS for one-tap checkout.
          </Text>
        </View>
      ) : (
        addresses.map((addr) => (
          <View
            key={addr.id}
            style={[
              styles.subCard,
              { backgroundColor: isDark ? colors.surfaceAlt : '#f9fcf8', borderColor: colors.border },
              addr.isDefault && {
                borderColor: colors.primaryMedium,
                backgroundColor: isDark ? '#182f1f' : '#eef8ea',
              },
            ]}
          >
            <View style={styles.addrTopRow}>
              <View style={styles.addrTagRow}>
                <View style={[styles.addrLabelPill, { backgroundColor: colors.brandTintStrong }]}>
                  <Ionicons
                    name={addr.label === 'Work' ? 'briefcase-outline' : 'home-outline'}
                    size={12}
                    color={colors.textHeading}
                    style={{ marginRight: 4 }}
                  />
                  <Text style={[styles.addrLabelText, { color: colors.textHeading }]}>{addr.label}</Text>
                </View>
                {addr.isDefault && (
                  <View style={[styles.defaultPill, { backgroundColor: '#d2fb64' }]}>
                    <Text style={styles.defaultPillTextDark}>Default</Text>
                  </View>
                )}
              </View>

              <View style={styles.addrActions}>
                {!addr.isDefault && (
                  <TouchableOpacity
                    onPress={() => {
                      setDefaultAddress(addr.id);
                      if (onNotify) onNotify(`${addr.label} set as default address`);
                    }}
                    style={styles.textLinkBtn}
                  >
                    <Text style={[styles.textLink, { color: colors.primaryMedium }]}>Set Default</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={() => openEditAddress(addr)}
                  style={styles.iconActionBtn}
                  accessibilityLabel={`Edit ${addr.label} address`}
                >
                  <Ionicons name="create-outline" size={16} color={colors.primaryMedium} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    deleteAddress(addr.id);
                    if (onNotify) onNotify('Address removed');
                  }}
                  style={styles.iconActionBtn}
                  accessibilityLabel={`Delete ${addr.label} address`}
                >
                  <Ionicons name="trash-outline" size={16} color={colors.dangerText} />
                </TouchableOpacity>
              </View>
            </View>

            <Text style={[styles.addrName, { color: colors.textPrimary }]}>
              {addr.fullName} • {addr.mobileNumber}
            </Text>
            <Text style={[styles.addrBody, { color: colors.textSecondary }]}>
              {addr.houseNo}, {addr.streetArea}, {addr.city}, {addr.state} - {addr.pinCode}
            </Text>
          </View>
        ))
      )}
    </View>
  );

  const renderOrdersSection = () => (
    <View
      onLayout={(e) => {
        ordersYRef.current = e.nativeEvent.layout.y;
      }}
      style={[
        styles.card,
        { backgroundColor: colors.cardBg, borderColor: isDark ? colors.cardBorder : '#e0eedb' },
      ]}
    >
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          <View style={[styles.sectionIconPill, { backgroundColor: colors.brandTint }]}>
            <Ionicons name="receipt-outline" size={16} color={colors.primaryMedium} />
          </View>
          <Text style={[styles.sectionTitle, { color: colors.textHeading }]}>
            My Orders ({orders.length})
          </Text>
        </View>
      </View>

      {/* Segmented Present vs Previous Orders Switch */}
      <View
        style={[
          styles.orderTabsBar,
          { backgroundColor: isDark ? colors.surfaceAlt : '#f2f8ef', borderColor: colors.border },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.orderTabBtn,
            orderTab === 'present' && { backgroundColor: '#1c5228' },
          ]}
          onPress={() => setOrderTab('present')}
          activeOpacity={0.8}
          accessibilityLabel="Present Orders Tab"
        >
          <Text
            style={[
              styles.orderTabText,
              { color: orderTab === 'present' ? '#ffffff' : colors.textPrimary },
            ]}
          >
            Present Orders ({presentOrders.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.orderTabBtn,
            orderTab === 'previous' && { backgroundColor: '#1c5228' },
          ]}
          onPress={() => setOrderTab('previous')}
          activeOpacity={0.8}
          accessibilityLabel="Previous Orders Tab"
        >
          <Text
            style={[
              styles.orderTabText,
              { color: orderTab === 'previous' ? '#ffffff' : colors.textPrimary },
            ]}
          >
            Previous Orders ({previousOrders.length})
          </Text>
        </TouchableOpacity>
      </View>

      {visibleOrders.length === 0 ? (
        <View
          style={[
            styles.emptyInlineBox,
            { backgroundColor: isDark ? colors.surfaceAlt : '#f6fbf4', borderColor: colors.border },
          ]}
        >
          <Ionicons name="bag-handle-outline" size={22} color={colors.primaryMedium} style={{ marginBottom: 6 }} />
          <Text style={[styles.emptySectionText, { color: colors.textSecondary, textAlign: 'center', marginBottom: 10 }]}>
            {orderTab === 'present'
              ? 'No active orders right now. Explore fresh seasonal produce to place a new order.'
              : 'No completed or past orders yet.'}
          </Text>
          <TouchableOpacity
            style={[styles.outlineBtn, { backgroundColor: colors.surface, borderColor: colors.primaryMedium }]}
            onPress={() => onNavigateTab && onNavigateTab('Explore')}
            activeOpacity={0.8}
          >
            <Text style={[styles.outlineBtnText, { color: colors.primaryMedium }]}>
              Explore Produce
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        visibleOrders.map((order) => {
          const isOpen = expandedOrderId === order.id;
          const badgeColors = getOrderBadgeColors(order.orderStatus);
          return (
            <View
              key={order.id}
              style={[
                styles.subCard,
                {
                  backgroundColor: isDark ? colors.surfaceAlt : '#f9fcf8',
                  borderColor: colors.border,
                  borderLeftWidth: 4,
                  borderLeftColor: badgeColors.stripe,
                },
              ]}
            >
              <TouchableOpacity
                style={styles.orderTopRow}
                onPress={() => setExpandedOrderId(isOpen ? null : order.id)}
                activeOpacity={0.75}
              >
                <View style={styles.orderInfo}>
                  <Text style={[styles.orderId, { color: colors.textHeading }]}>{order.id}</Text>
                  <Text style={[styles.orderMeta, { color: colors.textSecondary }]}>
                    {new Date(order.createdAt).toLocaleDateString()} • {order.items?.length || 0}{' '}
                    items • {order.paymentMethod}
                  </Text>
                </View>
                <View style={styles.orderRight}>
                  <Text style={[styles.orderTotal, { color: colors.textHeading }]}>
                    ₹{order.totalPayable}
                  </Text>
                  <View style={[styles.orderStatusBadge, { backgroundColor: badgeColors.bg }]}>
                    <Text style={[styles.orderStatusBadgeText, { color: badgeColors.text }]}>
                      {formatOrderStatusLabel(order.orderStatus)}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>

              <View style={styles.orderActionStrip}>
                <TouchableOpacity
                  onPress={() => setExpandedOrderId(isOpen ? null : order.id)}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.textLink, { color: colors.primaryMedium }]}>
                    {isOpen ? 'Hide Items ▲' : 'View Details ▼'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.reorderBtn, { backgroundColor: '#1b7a22' }]}
                  onPress={() => handleReorder(order)}
                  activeOpacity={0.8}
                  accessibilityLabel={`Reorder ${order.id}`}
                >
                  <Ionicons name="refresh-outline" size={14} color="#ffffff" style={{ marginRight: 4 }} />
                  <Text style={styles.reorderBtnText}>Reorder</Text>
                </TouchableOpacity>
              </View>

              {isOpen && (
                <View style={[styles.orderDetails, { borderTopColor: colors.border }]}>
                  {(order.items || []).map((it, idx) => (
                    <Text
                      key={`${order.id}-${idx}`}
                      style={[styles.orderItemLine, { color: colors.textPrimary }]}
                    >
                      • {it.name} × {it.quantity} — ₹{it.lineTotal}
                    </Text>
                  ))}
                  {order.couponCode ? (
                    <Text style={[styles.orderDiscountLine, { color: colors.successText }]}>
                      Coupon {order.couponCode}: -₹{order.couponDiscount}
                    </Text>
                  ) : null}
                  {order.address?.houseNo ? (
                    <Text style={[styles.orderAddrLine, { color: colors.textSecondary }]}>
                      Deliver to: {order.address.houseNo}, {order.address.streetArea},{' '}
                      {order.address.city} - {order.address.pinCode}
                    </Text>
                  ) : null}
                </View>
              )}
            </View>
          );
        })
      )}
    </View>
  );

  const renderWishlistCard = () => (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.cardBg, borderColor: isDark ? colors.cardBorder : '#e0eedb' },
      ]}
    >
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          <View style={[styles.sectionIconPill, { backgroundColor: isDark ? '#3a1a22' : '#fde8ee' }]}>
            <Ionicons name="heart-outline" size={16} color={isDark ? '#fda4af' : '#be123c'} />
          </View>
          <Text style={[styles.sectionTitle, { color: colors.textHeading }]}>
            Fresh Picks Wishlist ({wishlistCount})
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => onNavigateTab && onNavigateTab('Wishlist')}
          activeOpacity={0.75}
        >
          <Text style={[styles.textLink, { color: colors.primaryMedium }]}>View All →</Text>
        </TouchableOpacity>
      </View>

      {wishlistItems.length === 0 ? (
        <View
          style={[
            styles.emptyInlineBox,
            { backgroundColor: isDark ? colors.surfaceAlt : '#f6fbf4', borderColor: colors.border },
          ]}
        >
          <Text style={[styles.emptySectionText, { color: colors.textSecondary, textAlign: 'center' }]}>
            Your wishlist is empty. Tap the heart icon on any fruit or vegetable to curate your favourites here.
          </Text>
        </View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {wishlistItems.slice(0, 8).map((wishRaw) => {
            const item = getProductById(wishRaw.id) || wishRaw;
            return (
              <View
                key={item.id}
                style={[
                  styles.wishPreviewCard,
                  { backgroundColor: isDark ? colors.surfaceAlt : '#f7fcf5', borderColor: colors.border },
                ]}
              >
                <View style={[styles.wishImgBox, { backgroundColor: colors.surface }]}>
                  {item.image ? (
                    <Image
                      source={typeof item.image === 'string' ? { uri: item.image } : item.image}
                      style={styles.wishImg}
                      resizeMode="contain"
                    />
                  ) : (
                    <ProduceVisualCard item={item} variant="thumb" />
                  )}
                </View>
                <Text style={[styles.wishName, { color: colors.textPrimary }]} numberOfLines={1}>
                  {item.name || item.title}
                </Text>
                <Text style={[styles.wishPrice, { color: colors.textHeading }]}>{item.price}</Text>
                <TouchableOpacity
                  style={[styles.wishAddBtn, { backgroundColor: '#1b7a22' }]}
                  onPress={() => {
                    addToCart(item, 1);
                    if (onNotify) onNotify(`Added ${item.name} to cart`);
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.wishAddBtnText}>Add to Cart</Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );

  const renderPaymentDetailsSection = () => (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.cardBg, borderColor: isDark ? colors.cardBorder : '#e0eedb' },
      ]}
    >
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          <View style={[styles.sectionIconPill, { backgroundColor: colors.brandTint }]}>
            <Ionicons name="card-outline" size={16} color={colors.primaryMedium} />
          </View>
          <Text style={[styles.sectionTitle, { color: colors.textHeading }]}>
            Payment Details & Preferences
          </Text>
        </View>
      </View>

      <Text style={[styles.subLabel, { color: colors.textSecondary }]}>Preferred Checkout Method</Text>
      <View style={styles.paymentRow}>
        {[
          { key: 'UPI', icon: 'flash-outline' },
          { key: 'Card', icon: 'card-outline' },
          { key: 'Cash on Delivery', icon: 'cash-outline' },
        ].map((method) => {
          const active = paymentMethod === method.key;
          return (
            <TouchableOpacity
              key={method.key}
              style={[
                styles.payChip,
                { backgroundColor: isDark ? colors.surfaceAlt : '#f5fbf3', borderColor: colors.border },
                active && { backgroundColor: '#1c5228', borderColor: '#1c5228' },
              ]}
              onPress={() => {
                setPaymentMethod(method.key);
                setPaymentError(null);
              }}
              activeOpacity={0.8}
            >
              <Ionicons
                name={method.icon}
                size={14}
                color={active ? '#d2fb64' : colors.primaryMedium}
                style={{ marginRight: 5 }}
              />
              <Text
                style={[
                  styles.payChipText,
                  { color: active ? '#ffffff' : colors.textPrimary },
                ]}
              >
                {method.key}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {paymentMethod === 'UPI' && (
        <View style={styles.inputGroup}>
          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
            Saved UPI ID (Optional)
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: colors.inputBg,
                borderColor: colors.border,
                color: colors.textPrimary,
              },
            ]}
            placeholder="e.g. ananya@oksbi"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            value={upiId}
            onChangeText={setUpiId}
          />
        </View>
      )}

      {paymentError ? (
        <Text style={[styles.errorText, { color: colors.dangerText }]}>{paymentError}</Text>
      ) : null}

      <View style={styles.paymentFooter}>
        <Text style={[styles.gatewayNote, { color: colors.textMuted }]}>
          Payment gateway billing is not active. Card numbers and CVV are never stored.
        </Text>
        <TouchableOpacity
          style={[styles.smallPrimaryBtn, { backgroundColor: '#1c5228' }]}
          onPress={handleSavePaymentPreference}
          activeOpacity={0.8}
          accessibilityLabel="Save Payment Preference"
        >
          <Text style={styles.smallPrimaryBtnText}>Save Preference</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderAccountActions = () => (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.cardBg, borderColor: isDark ? colors.cardBorder : '#e0eedb' },
      ]}
    >
      {logoutConfirmVisible ? (
        <View style={styles.logoutConfirmBox}>
          <Text style={[styles.logoutConfirmTitle, { color: colors.textPrimary }]}>
            Sign out of this account and clear current session cart & wishlist?
          </Text>
          <View style={styles.logoutConfirmBtns}>
            <TouchableOpacity
              style={[
                styles.cancelConfirmBtn,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
              onPress={() => setLogoutConfirmVisible(false)}
              activeOpacity={0.8}
            >
              <Text style={[styles.cancelConfirmText, { color: colors.textHeading }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.confirmLogoutBtn}
              onPress={handleConfirmLogout}
              activeOpacity={0.8}
              accessibilityLabel="Confirm Logout"
            >
              <Text style={styles.confirmLogoutText}>Confirm Logout</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={styles.accountFooterRow}>
          <TouchableOpacity
            style={[
              styles.outlineBtn,
              { backgroundColor: colors.brandTint, borderColor: colors.border },
            ]}
            onPress={() => onNavigateTab && onNavigateTab('Home')}
            activeOpacity={0.8}
          >
            <Text style={[styles.outlineBtnText, { color: colors.primaryMedium }]}>
              Return to Home
            </Text>
          </TouchableOpacity>

          {isAuthenticated ? (
            <TouchableOpacity
              style={[
                styles.logoutBtn,
                { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
              ]}
              onPress={() => setLogoutConfirmVisible(true)}
              activeOpacity={0.8}
              accessibilityLabel="Logout"
            >
              <Ionicons
                name="log-out-outline"
                size={17}
                color={colors.dangerText}
                style={styles.sectionIcon}
              />
              <Text style={[styles.logoutBtnText, { color: colors.dangerText }]}>Logout</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[
                styles.smallPrimaryBtn,
                { backgroundColor: '#1c5228', paddingVertical: 10, paddingHorizontal: 16 },
              ]}
              onPress={() => (onNavigateTab ? onNavigateTab('Login') : openAuthModal('login'))}
              activeOpacity={0.8}
            >
              <Text style={styles.smallPrimaryBtnText}>Sign In / Register</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: isDark ? colors.background : '#eef7eb' }]}>
      <ScrollView
        ref={scrollViewRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, isWideLayout && styles.scrollContentWide]}
      >
        {renderHeroIdentityCard()}
        {renderDashboardGrid()}

        {isWideLayout ? (
          <View style={styles.wideColumns}>
            <View style={styles.colLeft}>
              {renderSettingsCard()}
              {renderAddressesSection()}
              {renderPaymentDetailsSection()}
            </View>
            <View style={styles.colRight}>
              {renderOrdersSection()}
              {renderWishlistCard()}
            </View>
          </View>
        ) : (
          <>
            {renderSettingsCard()}
            {renderOrdersSection()}
            {renderAddressesSection()}
            {renderWishlistCard()}
            {renderPaymentDetailsSection()}
          </>
        )}

        {renderAccountActions()}
      </ScrollView>

      {/* Fallback Customer Sign In / Create Account Modal */}
      <Modal
        visible={authModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAuthModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalBackdrop, { backgroundColor: colors.modalBackdrop }]}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.cardBg, borderWidth: isDark ? 1 : 0, borderColor: colors.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textHeading }]}>
                {authMode === 'login' ? 'Customer Sign In' : 'Create Fresh.in Account'}
              </Text>
              <TouchableOpacity
                onPress={() => setAuthModalVisible(false)}
                accessibilityLabel="Close authentication modal"
              >
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.orderTabsBar,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border, marginBottom: 12 },
              ]}
            >
              <TouchableOpacity
                style={[styles.orderTabBtn, authMode === 'login' && { backgroundColor: '#1c5228' }]}
                onPress={() => {
                  setAuthMode('login');
                  setAuthErrors({});
                  setAuthServerError('');
                }}
              >
                <Text
                  style={[
                    styles.orderTabText,
                    { color: authMode === 'login' ? '#ffffff' : colors.textPrimary },
                  ]}
                >
                  Sign In
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.orderTabBtn, authMode === 'register' && { backgroundColor: '#1c5228' }]}
                onPress={() => {
                  setAuthMode('register');
                  setAuthErrors({});
                  setAuthServerError('');
                }}
              >
                <Text
                  style={[
                    styles.orderTabText,
                    { color: authMode === 'register' ? '#ffffff' : colors.textPrimary },
                  ]}
                >
                  Create Account
                </Text>
              </TouchableOpacity>
            </View>

            {authServerError ? (
              <View
                style={[
                  styles.inlineAlert,
                  { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
                ]}
              >
                <Text style={[styles.errorText, { color: colors.dangerText, marginTop: 0 }]}>
                  {authServerError}
                </Text>
              </View>
            ) : null}

            <ScrollView
              style={styles.modalScroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {authMode === 'register' ? (
                <>
                  <View style={styles.inputGroup}>
                    <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Full Name *</Text>
                    <TextInput
                      style={[
                        styles.input,
                        { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                        authErrors.fullName && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
                      ]}
                      placeholder="e.g. Ananya Rao"
                      placeholderTextColor={colors.textMuted}
                      value={authForm.fullName}
                      onChangeText={(v) => setAuthForm((f) => ({ ...f, fullName: v }))}
                    />
                    {authErrors.fullName ? (
                      <Text style={[styles.errorText, { color: colors.dangerText }]}>{authErrors.fullName}</Text>
                    ) : null}
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Email Address *</Text>
                    <TextInput
                      style={[
                        styles.input,
                        { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                        authErrors.email && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
                      ]}
                      placeholder="name@example.com"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      value={authForm.email}
                      onChangeText={(v) => setAuthForm((f) => ({ ...f, email: v }))}
                    />
                    {authErrors.email ? (
                      <Text style={[styles.errorText, { color: colors.dangerText }]}>{authErrors.email}</Text>
                    ) : null}
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Mobile Number *</Text>
                    <TextInput
                      style={[
                        styles.input,
                        { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                        authErrors.mobile && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
                      ]}
                      placeholder="10-digit Indian mobile"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="phone-pad"
                      maxLength={10}
                      value={authForm.mobile}
                      onChangeText={(v) => setAuthForm((f) => ({ ...f, mobile: v.replace(/[^\d]/g, '') }))}
                    />
                    {authErrors.mobile ? (
                      <Text style={[styles.errorText, { color: colors.dangerText }]}>{authErrors.mobile}</Text>
                    ) : null}
                  </View>
                </>
              ) : (
                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                    Email or Mobile Number *
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                      authErrors.identifier && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
                    ]}
                    placeholder="name@example.com or 9876543210"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    value={authForm.identifier}
                    onChangeText={(v) => setAuthForm((f) => ({ ...f, identifier: v }))}
                  />
                  {authErrors.identifier ? (
                    <Text style={[styles.errorText, { color: colors.dangerText }]}>{authErrors.identifier}</Text>
                  ) : null}
                </View>
              )}

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Password *</Text>
                <TextInput
                  style={[
                    styles.input,
                    { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                    authErrors.password && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
                  ]}
                  placeholder="Minimum 6 characters"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry
                  value={authForm.password}
                  onChangeText={(v) => setAuthForm((f) => ({ ...f, password: v }))}
                />
                {authErrors.password ? (
                  <Text style={[styles.errorText, { color: colors.dangerText }]}>{authErrors.password}</Text>
                ) : null}
              </View>
            </ScrollView>

            <View style={styles.modalBtnsRow}>
              <TouchableOpacity
                style={[
                  styles.cancelConfirmBtn,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
                onPress={() => setAuthModalVisible(false)}
              >
                <Text style={[styles.cancelConfirmText, { color: colors.textHeading }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveModalBtn}
                disabled={authSubmitting}
                onPress={handleAuthSubmit}
                accessibilityLabel={authMode === 'login' ? 'Submit Sign In' : 'Submit Registration'}
              >
                <Text style={styles.saveModalBtnText}>
                  {authSubmitting
                    ? 'Please wait...'
                    : authMode === 'login'
                      ? 'Sign In'
                      : 'Create Account'}
                </Text>
              </TouchableOpacity>
            </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit Profile Modal */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalBackdrop, { backgroundColor: colors.modalBackdrop }]}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.cardBg, borderWidth: isDark ? 1 : 0, borderColor: colors.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textHeading }]}>Edit Profile</Text>
              <TouchableOpacity
                onPress={() => setEditModalVisible(false)}
                accessibilityLabel="Close edit profile"
              >
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Full Name *</Text>
              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                  profileFormErrors.fullName && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
                ]}
                placeholder="Enter full name"
                placeholderTextColor={colors.textMuted}
                value={profileForm.fullName}
                onChangeText={(v) => setProfileForm((p) => ({ ...p, fullName: v }))}
              />
              {profileFormErrors.fullName ? (
                <Text style={[styles.errorText, { color: colors.dangerText }]}>{profileFormErrors.fullName}</Text>
              ) : null}
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Email Address</Text>
              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                  profileFormErrors.email && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
                ]}
                placeholder="name@example.com"
                placeholderTextColor={colors.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                value={profileForm.email}
                onChangeText={(v) => setProfileForm((p) => ({ ...p, email: v }))}
              />
              {profileFormErrors.email ? (
                <Text style={[styles.errorText, { color: colors.dangerText }]}>{profileFormErrors.email}</Text>
              ) : null}
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Mobile Number</Text>
              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                  profileFormErrors.mobile && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
                ]}
                placeholder="10-digit mobile number"
                placeholderTextColor={colors.textMuted}
                keyboardType="phone-pad"
                maxLength={10}
                value={profileForm.mobile}
                onChangeText={(v) =>
                  setProfileForm((p) => ({ ...p, mobile: v.replace(/[^\d]/g, '') }))
                }
              />
              {profileFormErrors.mobile ? (
                <Text style={[styles.errorText, { color: colors.dangerText }]}>{profileFormErrors.mobile}</Text>
              ) : null}
            </View>

            <View style={styles.modalBtnsRow}>
              <TouchableOpacity
                style={[
                  styles.cancelConfirmBtn,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
                onPress={() => setEditModalVisible(false)}
              >
                <Text style={[styles.cancelConfirmText, { color: colors.textHeading }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveModalBtn}
                onPress={handleSaveProfile}
                accessibilityLabel="Save Profile"
              >
                <Text style={styles.saveModalBtnText}>Save Changes</Text>
              </TouchableOpacity>
            </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add / Edit Delivery Address Modal (with GPS Auto-Fill & Retry) */}
      <Modal
        visible={addressModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAddressModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalBackdrop, { backgroundColor: colors.modalBackdrop }]}>
            <View
              style={[
                styles.modalCard,
                { backgroundColor: colors.cardBg, borderWidth: isDark ? 1 : 0, borderColor: colors.border },
              ]}
            >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textHeading }]}>
                {addressForm.id ? 'Edit Delivery Address' : 'Add Delivery Address'}
              </Text>
              <TouchableOpacity
                onPress={() => setAddressModalVisible(false)}
                accessibilityLabel="Close address modal"
              >
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[
                styles.gpsAddrBtn,
                { backgroundColor: colors.brandTint, borderColor: colors.border },
              ]}
              onPress={handleDetectAddressGps}
              disabled={detectingAddrGps}
              activeOpacity={0.8}
              accessibilityLabel="Detect Address Using GPS"
            >
              {detectingAddrGps ? (
                <ActivityIndicator size="small" color={colors.primaryMedium} style={styles.sectionIcon} />
              ) : (
                <Ionicons name="navigate-outline" size={16} color={colors.primaryMedium} style={styles.sectionIcon} />
              )}
              <Text style={[styles.gpsAddrBtnText, { color: colors.textHeading }]}>
                {detectingAddrGps ? 'Detecting GPS location...' : 'Auto-fill Area with GPS'}
              </Text>
            </TouchableOpacity>

            {addrGpsNote ? (
              <View
                style={[
                  styles.inlineAlert,
                  {
                    backgroundColor: addrGpsNote.ok ? colors.successBg : colors.dangerBg,
                    borderColor: addrGpsNote.ok ? colors.successBorder : colors.dangerBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.errorText,
                    { color: addrGpsNote.ok ? colors.successText : colors.dangerText, marginTop: 0 },
                  ]}
                >
                  {addrGpsNote.text}
                </Text>
                {!addrGpsNote.ok && addrGpsNote.instructions ? (
                  <Text selectable style={[styles.errorText, { color: colors.textSecondary, marginTop: 4 }]}>
                    {addrGpsNote.instructions}
                  </Text>
                ) : null}
                {!addrGpsNote.ok ? (
                  <TouchableOpacity
                    style={[styles.gpsAddrRetryBtn, { backgroundColor: '#1c5228' }]}
                    onPress={handleDetectAddressGps}
                    disabled={detectingAddrGps}
                    activeOpacity={0.8}
                    accessibilityLabel="Retry Address GPS"
                  >
                    <Ionicons name="refresh-outline" size={13} color="#ffffff" style={{ marginRight: 4 }} />
                    <Text style={styles.gpsAddrRetryText}>Retry Location</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}

            <ScrollView
              style={styles.modalScroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.paymentRow}>
                {['Home', 'Work', 'Other'].map((lbl) => (
                  <TouchableOpacity
                    key={lbl}
                    style={[
                      styles.payChip,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                      addressForm.label === lbl && { backgroundColor: '#1c5228', borderColor: '#1c5228' },
                    ]}
                    onPress={() => setAddressForm((a) => ({ ...a, label: lbl }))}
                  >
                    <Text
                      style={[
                        styles.payChipText,
                        { color: addressForm.label === lbl ? '#ffffff' : colors.textPrimary },
                      ]}
                    >
                      {lbl}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Recipient Name *</Text>
                <TextInput
                  style={[
                    styles.input,
                    { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                    addressErrors.fullName && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
                  ]}
                  placeholder="Recipient full name"
                  placeholderTextColor={colors.textMuted}
                  value={addressForm.fullName}
                  onChangeText={(v) => updateAddressField('fullName', v)}
                />
                {addressErrors.fullName ? (
                  <Text style={[styles.errorText, { color: colors.dangerText }]}>{addressErrors.fullName}</Text>
                ) : null}
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Mobile Number *</Text>
                <TextInput
                  style={[
                    styles.input,
                    { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                    addressErrors.mobileNumber && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
                  ]}
                  placeholder="10-digit recipient mobile"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="phone-pad"
                  maxLength={10}
                  value={addressForm.mobileNumber}
                  onChangeText={(v) =>
                    updateAddressField('mobileNumber', v.replace(/[^\d]/g, ''))
                  }
                />
                {addressErrors.mobileNumber ? (
                  <Text style={[styles.errorText, { color: colors.dangerText }]}>{addressErrors.mobileNumber}</Text>
                ) : null}
              </View>

              <View style={styles.twoCol}>
                <View style={[styles.inputGroup, styles.halfLeft]}>
                  <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>House / Flat *</Text>
                  <TextInput
                    style={[
                      styles.input,
                      { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                      addressErrors.houseNo && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
                    ]}
                    placeholder="Flat / House No."
                    placeholderTextColor={colors.textMuted}
                    value={addressForm.houseNo}
                    onChangeText={(v) => updateAddressField('houseNo', v)}
                  />
                  {addressErrors.houseNo ? (
                    <Text style={[styles.errorText, { color: colors.dangerText }]}>{addressErrors.houseNo}</Text>
                  ) : null}
                </View>
                <View style={[styles.inputGroup, styles.halfRight]}>
                  <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>PIN Code *</Text>
                  <TextInput
                    style={[
                      styles.input,
                      { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                      addressErrors.pinCode && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
                    ]}
                    placeholder="6-digit PIN"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="number-pad"
                    maxLength={6}
                    value={addressForm.pinCode}
                    onChangeText={(v) => updateAddressField('pinCode', sanitizePinCodeInput(v))}
                    accessibilityLabel="Saved Address PIN Code"
                  />
                  {addressErrors.pinCode ? (
                    <Text style={[styles.errorText, { color: colors.dangerText }]}>{addressErrors.pinCode}</Text>
                  ) : /^\d{6}$/.test(String(addressForm.pinCode || '').trim()) ? (
                    <Text style={[styles.pinFormatHint, { color: colors.textSecondary }]}>
                      6-digit format valid • Serviceability unverified
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Street / Area *</Text>
                <TextInput
                  style={[
                    styles.input,
                    { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                    addressErrors.streetArea && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
                  ]}
                  placeholder="Road / Colony / Landmark"
                  placeholderTextColor={colors.textMuted}
                  value={addressForm.streetArea}
                  onChangeText={(v) => updateAddressField('streetArea', v)}
                />
                {addressErrors.streetArea ? (
                  <Text style={[styles.errorText, { color: colors.dangerText }]}>{addressErrors.streetArea}</Text>
                ) : null}
              </View>

              <View style={styles.twoCol}>
                <View style={[styles.inputGroup, styles.halfLeft]}>
                  <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>City *</Text>
                  <TextInput
                    style={[
                      styles.input,
                      { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                      addressErrors.city && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
                    ]}
                    placeholder="Address city"
                    placeholderTextColor={colors.textMuted}
                    value={addressForm.city}
                    onChangeText={(v) => updateAddressField('city', v)}
                  />
                  {addressErrors.city ? (
                    <Text style={[styles.errorText, { color: colors.dangerText }]}>{addressErrors.city}</Text>
                  ) : null}
                </View>
                <View style={[styles.inputGroup, styles.halfRight]}>
                  <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>State *</Text>
                  <TextInput
                    style={[
                      styles.input,
                      { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                      addressErrors.state && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
                    ]}
                    placeholder="Address state"
                    placeholderTextColor={colors.textMuted}
                    value={addressForm.state}
                    onChangeText={(v) => updateAddressField('state', v)}
                  />
                  {addressErrors.state ? (
                    <Text style={[styles.errorText, { color: colors.dangerText }]}>{addressErrors.state}</Text>
                  ) : null}
                </View>
              </View>

              {/* Market Alignment Indicator */}
              <View
                style={[
                  styles.inlineAlert,
                  addressCompatibility.status === 'mismatch'
                    ? { backgroundColor: colors.warningBg, borderColor: colors.warningBorder }
                    : { backgroundColor: colors.brandTint, borderColor: colors.border },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: '800',
                    color:
                      addressCompatibility.status === 'mismatch'
                        ? colors.warningText
                        : colors.textHeading,
                  }}
                >
                  {addressCompatibility.badgeText}
                </Text>
                <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>
                  {addressCompatibility.message}
                </Text>
              </View>
            </ScrollView>

            <View style={styles.modalBtnsRow}>
              <TouchableOpacity
                style={[
                  styles.cancelConfirmBtn,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
                onPress={() => setAddressModalVisible(false)}
              >
                <Text style={[styles.cancelConfirmText, { color: colors.textHeading }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveModalBtn}
                onPress={handleSaveAddress}
                accessibilityLabel="Save Delivery Address"
              >
                <Text style={styles.saveModalBtnText}>Save Address</Text>
              </TouchableOpacity>
            </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 32,
  },
  scrollContentWide: {
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 20,
  },
  heroOuter: {
    marginBottom: 18,
  },
  editorialTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  conceptBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  conceptBadgeText: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1,
    color: '#0d3c0e',
  },
  hubMicroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 4,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#22c55e',
    marginRight: 6,
  },
  hubMicroText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  heroCard: {
    borderRadius: 26,
    padding: 20,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#0d3c0e',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 6,
  },
  decorOrbTopRight: {
    position: 'absolute',
    top: -48,
    right: -32,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(210, 251, 100, 0.14)',
  },
  decorOrbBottomLeft: {
    position: 'absolute',
    bottom: -55,
    left: -30,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(46, 139, 52, 0.25)',
  },
  decorLeafWatermark: {
    position: 'absolute',
    right: -12,
    bottom: -20,
    transform: [{ rotate: '-18deg' }],
  },
  decorCitrusWatermark: {
    position: 'absolute',
    right: 84,
    top: -12,
  },
  heroMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  avatarHalo: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 2.5,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  heroInitials: {
    color: '#ffffff',
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  heroIdentityCol: {
    flex: 1,
    minWidth: 185,
    paddingRight: 8,
  },
  heroBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginBottom: 6,
  },
  membershipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginRight: 7,
    marginBottom: 3,
  },
  membershipPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(134, 239, 172, 0.16)',
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 3,
    marginBottom: 3,
  },
  verifiedBadgeText: {
    color: '#bbf7d0',
    fontSize: 10.5,
    fontWeight: '700',
  },
  heroName: {
    fontSize: 22,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: -0.4,
  },
  heroContactLine: {
    fontSize: 12.5,
    color: '#d8eed3',
    marginTop: 3,
    fontWeight: '500',
  },
  heroSubMeta: {
    fontSize: 11.5,
    color: 'rgba(210, 251, 100, 0.85)',
    marginTop: 4,
    fontWeight: '600',
  },
  heroEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#d2fb64',
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 8,
    marginTop: 8,
  },
  heroEditBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0d3c0e',
    marginLeft: 5,
  },
  heroGuestDock: {
    marginTop: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(210, 251, 100, 0.24)',
    padding: 14,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroGuestCopy: {
    flex: 1,
    minWidth: 200,
    paddingRight: 12,
  },
  heroDockTitle: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },
  heroDockSub: {
    color: '#cfe7ca',
    fontSize: 11.5,
    marginTop: 2,
    lineHeight: 16,
  },
  heroGuestActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  heroSignInBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginRight: 8,
  },
  heroSignInText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
  heroCreateBtn: {
    backgroundColor: '#d2fb64',
    borderRadius: 14,
    paddingHorizontal: 15,
    paddingVertical: 9,
  },
  heroCreateText: {
    color: '#0d3c0e',
    fontSize: 12.5,
    fontWeight: '900',
  },
  heroMemberStatusBar: {
    marginTop: 15,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.14)',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  heroMemberItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 2,
  },
  heroMemberBarText: {
    color: '#e6f5ea',
    fontSize: 11.5,
    fontWeight: '600',
  },
  dashboardBlock: {
    marginBottom: 16,
  },
  dashboardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  dashboardHeading: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  cartShortcutChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  cartShortcutText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  metricCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
    shadowColor: '#0d3c0e',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  metricCardHalf: {
    width: '48.6%',
  },
  metricCardQuarter: {
    width: '23.8%',
  },
  metricTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  metricMedallion: {
    width: 40,
    height: 40,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  metricValue: {
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  metricTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  metricCaption: {
    fontSize: 11,
    marginTop: 2,
    fontWeight: '500',
  },
  wideColumns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  colLeft: {
    flex: 1,
    marginRight: 9,
  },
  colRight: {
    flex: 1,
    marginLeft: 9,
  },
  card: {
    borderRadius: 22,
    padding: 17,
    marginBottom: 16,
    borderWidth: 1,
    shadowColor: '#0d3c0e',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 8,
  },
  sectionIconPill: {
    width: 30,
    height: 30,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 9,
  },
  sectionIcon: {
    marginRight: 7,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  settingRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  settingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 190,
    paddingRight: 8,
  },
  settingTextCol: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  settingDesc: {
    fontSize: 11,
    marginTop: 2,
  },
  themeToggleControls: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  themePillBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginRight: 6,
  },
  themePillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  marketChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
  },
  marketChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  smallPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  smallPrimaryBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 2,
  },
  emptyInlineBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
  },
  emptySectionText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  subCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
    marginBottom: 10,
  },
  addrTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  addrTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  addrLabelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: 6,
  },
  addrLabelText: {
    fontSize: 11,
    fontWeight: '800',
  },
  defaultPill: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  defaultPillTextDark: {
    color: '#0d3c0e',
    fontSize: 10,
    fontWeight: '800',
  },
  addrActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  textLinkBtn: {
    marginRight: 8,
  },
  textLink: {
    fontSize: 12,
    fontWeight: '700',
  },
  iconActionBtn: {
    padding: 4,
    marginLeft: 4,
  },
  addrName: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  addrBody: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
  orderTabsBar: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    marginBottom: 12,
  },
  orderTabBtn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  orderTabText: {
    fontSize: 12,
    fontWeight: '700',
  },
  orderTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderInfo: {
    flex: 1,
    paddingRight: 8,
  },
  orderId: {
    fontSize: 13,
    fontWeight: '800',
  },
  orderMeta: {
    fontSize: 11.5,
    marginTop: 2,
  },
  orderRight: {
    alignItems: 'flex-end',
  },
  orderTotal: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  orderStatusBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 3,
  },
  orderStatusBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  orderActionStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 9,
  },
  reorderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  reorderBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '700',
  },
  orderDetails: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  orderItemLine: {
    fontSize: 12,
    marginBottom: 2,
  },
  orderDiscountLine: {
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 3,
  },
  orderAddrLine: {
    fontSize: 11.5,
    marginTop: 3,
  },
  wishPreviewCard: {
    width: 126,
    borderRadius: 16,
    borderWidth: 1,
    padding: 9,
    marginRight: 10,
  },
  wishImgBox: {
    width: '100%',
    height: 64,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  wishImg: {
    width: '85%',
    height: '85%',
  },
  wishName: {
    fontSize: 12,
    fontWeight: '700',
  },
  wishPrice: {
    fontSize: 13,
    fontWeight: '800',
    marginVertical: 3,
  },
  wishAddBtn: {
    borderRadius: 10,
    paddingVertical: 6,
    alignItems: 'center',
  },
  wishAddBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  subLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    marginBottom: 7,
  },
  paymentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 10,
  },
  payChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    marginBottom: 6,
  },
  payChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  inputGroup: {
    marginBottom: 10,
  },
  inputLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  errorText: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 3,
  },
  paymentFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  gatewayNote: {
    flex: 1,
    fontSize: 11,
    paddingRight: 10,
  },
  outlineBtn: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  outlineBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  accountFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  logoutBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  logoutConfirmBox: {
    alignItems: 'center',
  },
  logoutConfirmTitle: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 10,
  },
  logoutConfirmBtns: {
    flexDirection: 'row',
  },
  cancelConfirmBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 10,
  },
  cancelConfirmText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  confirmLogoutBtn: {
    backgroundColor: '#dc2626',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  confirmLogoutText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '88%',
    borderRadius: 22,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 17.5,
    fontWeight: '800',
  },
  modalScroll: {
    maxHeight: 360,
  },
  twoCol: {
    flexDirection: 'row',
  },
  halfLeft: {
    flex: 1,
    marginRight: 6,
  },
  halfRight: {
    flex: 1,
    marginLeft: 6,
  },
  modalBtnsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 14,
  },
  saveModalBtn: {
    backgroundColor: '#1c5228',
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  saveModalBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '700',
  },
  inlineAlert: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 8,
    marginBottom: 10,
  },
  gpsAddrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  gpsAddrBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  gpsAddrRetryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 7,
  },
  gpsAddrRetryText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  pinFormatHint: {
    fontSize: 10.5,
    marginTop: 4,
    fontWeight: '600',
  },
});
