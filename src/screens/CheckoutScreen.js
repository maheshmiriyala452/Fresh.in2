import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useCart } from '../context/CartContext';
import { useCatalog } from '../context/CatalogContext';
import { useUserProfile } from '../context/UserProfileContext';
import { useTheme } from '../context/ThemeContext';
import ProduceVisualCard from '../components/cards/ProduceVisualCard';
import {
  AVAILABLE_COUPONS,
  resolveCartItemsWithCatalog,
  validateDeliveryAddress,
  sanitizePinCodeInput,
  assessMarketAddressCompatibility,
  validateCouponCode,
  calculateCheckoutSummary,
  detectCurrentLocationAsync,
} from '../services/checkoutService';

export default function CheckoutScreen({
  onBackToCart,
  onOrderPlaced,
  onContinueToPayment,
  onContinueShopping,
  onNotify,
}) {
  const { width: windowWidth } = useWindowDimensions();
  const isWideLayout = windowWidth >= 760;
  const { colors, isDark } = useTheme();

  const { cartItems, totalItems } = useCart();
  const { selectedLocation, availableLocations, getProductById, catalogMeta, setLocationById } = useCatalog();
  const {
    profile,
    addresses,
    defaultAddress,
    saveAddress,
    recordPreparedOrder,
  } = useUserProfile();

  const [locationMode, setLocationMode] = useState('manual'); // 'detect' | 'manual'
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [detectingMessage, setDetectingMessage] = useState('Checking location permission...');
  const [gpsStatus, setGpsStatus] = useState(null); // { ok, message, instructions, coords }

  const [address, setAddress] = useState({
    fullName: defaultAddress?.fullName || (profile?.isGuest ? '' : profile?.fullName || ''),
    mobileNumber: defaultAddress?.mobileNumber || profile?.mobile || '',
    houseNo: defaultAddress?.houseNo || '',
    streetArea: defaultAddress?.streetArea || '',
    city: defaultAddress?.city || selectedLocation?.city || '',
    state: defaultAddress?.state || selectedLocation?.state || '',
    pinCode: defaultAddress?.pinCode || '',
    instructions: defaultAddress?.instructions || '',
  });
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (defaultAddress && !address.houseNo && !address.streetArea) {
      setAddress({
        fullName: defaultAddress.fullName || '',
        mobileNumber: defaultAddress.mobileNumber || '',
        houseNo: defaultAddress.houseNo || '',
        streetArea: defaultAddress.streetArea || '',
        city: defaultAddress.city || selectedLocation?.city || '',
        state: defaultAddress.state || selectedLocation?.state || '',
        pinCode: defaultAddress.pinCode || '',
        instructions: defaultAddress.instructions || '',
      });
    }
  }, [defaultAddress]);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState(null);
  const [couponFeedback, setCouponFeedback] = useState(null); // { type: 'success' | 'error', text }

  const [paymentReadyModal, setPaymentReadyModal] = useState(false);
  const [selectedPaymentPreview, setSelectedPaymentPreview] = useState(
    profile?.preferredPaymentMethod || 'UPI'
  );
  const [savingOrder, setSavingOrder] = useState(false);

  const resolvedCartItems = useMemo(
    () => resolveCartItemsWithCatalog(cartItems, getProductById),
    [cartItems, getProductById]
  );

  const summary = useMemo(
    () =>
      calculateCheckoutSummary({
        resolvedCartItems,
        appliedCouponCode,
      }),
    [resolvedCartItems, appliedCouponCode]
  );

  const marketCompatibility = useMemo(
    () =>
      assessMarketAddressCompatibility({
        address,
        selectedLocation,
        availableLocations,
        backendConnected: Boolean(catalogMeta?.backendConnected),
      }),
    [address, selectedLocation, availableLocations, catalogMeta?.backendConnected]
  );

  const updateField = (key, value) => {
    setAddress((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleDetectLocation = async () => {
    setLocationMode('detect');
    setDetectingLocation(true);
    setDetectingMessage('Checking browser location permission...');
    setGpsStatus(null);

    const result = await detectCurrentLocationAsync({
      onStatusChange: (status) => {
        if (status?.message) setDetectingMessage(status.message);
      },
    });
    setDetectingLocation(false);

    const hasActualCoords =
      result?.ok &&
      Number.isFinite(result?.coords?.latitude) &&
      Number.isFinite(result?.coords?.longitude);

    if (hasActualCoords) {
      const det = result.detectedAddress || {};
      setAddress((prev) => ({
        ...prev,
        streetArea: det.streetArea || prev.streetArea,
        city: det.city || prev.city || selectedLocation?.city || '',
        state: det.state || prev.state || selectedLocation?.state || '',
        pinCode: det.pinCode || prev.pinCode,
      }));
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.streetArea;
        if (det.city) delete next.city;
        if (det.state) delete next.state;
        if (det.pinCode) delete next.pinCode;
        return next;
      });
      setGpsStatus({
        ok: true,
        coords: result.coords,
        message: `Detected GPS (${Number(result.coords.latitude).toFixed(4)}, ${Number(
          result.coords.longitude
        ).toFixed(4)}). Confirm contact & house number below.`,
        instructions: null,
      });
      if (onNotify) onNotify('Current location detected');
    } else {
      setGpsStatus({
        ok: false,
        permissionDenied: Boolean(result?.permissionDenied),
        permissionState: result?.permissionState || 'error',
        errorType: result?.errorType || 'unavailable',
        message:
          result?.error ||
          'Unable to detect current location. Tap Retry Location or enter your address manually.',
        instructions: result?.instructions || null,
      });
      if (onNotify) onNotify(result?.permissionDenied ? 'Location permission denied' : 'GPS unavailable');
    }
  };

  const handleApplyCoupon = (rawCode) => {
    const code = String(rawCode !== undefined ? rawCode : couponInput).trim().toUpperCase();
    const check = validateCouponCode(code, {
      subtotal: summary.subtotal,
      cartItems: summary.lineItems,
    });

    if (!check.valid) {
      setCouponFeedback({ type: 'error', text: check.error });
      return;
    }

    setAppliedCouponCode(check.coupon.code);
    setCouponInput(check.coupon.code);
    const preview = calculateCheckoutSummary({
      resolvedCartItems,
      appliedCouponCode: check.coupon.code,
    });
    setCouponFeedback({
      type: 'success',
      text: `Applied ${check.coupon.code} — You save ₹${preview.couponDiscount}`,
    });
    if (onNotify) onNotify(`Coupon ${check.coupon.code} applied`);
  };

  const handleRemoveCoupon = () => {
    setAppliedCouponCode(null);
    setCouponInput('');
    setCouponFeedback(null);
    if (onNotify) onNotify('Coupon removed');
  };

  const handleContinueToPayment = () => {
    if (summary.hasUnavailableItems) {
      if (onNotify) {
        onNotify(`Remove unavailable items for ${selectedLocation.city} before continuing`);
      }
      return;
    }

    const { isValid, errors } = validateDeliveryAddress(address);
    setFieldErrors(errors);

    if (!isValid) {
      if (onNotify) onNotify('Please fill all required delivery address fields');
      return;
    }

    if (typeof onContinueToPayment === 'function') {
      onContinueToPayment({
        marketId: selectedLocation.id,
        marketLabel: selectedLocation.label,
        address: { ...address },
        lineItems: summary.lineItems,
        subtotal: summary.subtotal,
        deliveryFee: summary.deliveryFee,
        couponCode: summary.appliedCoupon?.code || null,
        couponDiscount: summary.couponDiscount,
        finalPayable: summary.finalPayable,
        backendConnected: Boolean(catalogMeta?.backendConnected),
      });
      return;
    }

    setPaymentReadyModal(true);
  };

  if (cartItems.length === 0) {
    return (
      <View style={[styles.emptyContainer, { backgroundColor: colors.background }]}>
        <View style={[styles.emptyIconCircle, { backgroundColor: colors.brandTint }]}>
          <Ionicons name="bag-check-outline" size={40} color={colors.primaryMedium} />
        </View>
        <Text style={[styles.emptyTitle, { color: colors.textHeading }]}>Nothing to Checkout</Text>
        <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
          Add fresh fruits or vegetables to your cart before proceeding to checkout.
        </Text>
        <TouchableOpacity
          style={[styles.primaryPillBtn, { backgroundColor: '#1c5228' }]}
          onPress={onContinueShopping}
          activeOpacity={0.8}
        >
          <Text style={styles.primaryPillBtnText}>Explore Produce</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const renderDeliverySection = () => (
    <View style={[styles.cardSection, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
      <View style={styles.sectionHeaderRow}>
        <Ionicons name="location-outline" size={19} color={colors.primaryMedium} style={styles.sectionIcon} />
        <Text style={[styles.sectionTitle, { color: colors.textHeading }]}>Delivery Location & Address</Text>
      </View>

      {/* Quick Select from Profile Saved Addresses */}
      {addresses.length > 0 && (
        <View style={styles.savedAddrBlock}>
          <Text style={[styles.subLabel, { color: colors.textSecondary }]}>Saved Delivery Addresses</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {addresses.map((saved) => (
              <TouchableOpacity
                key={saved.id}
                style={[styles.savedAddrChip, { backgroundColor: colors.brandTint, borderColor: colors.border }]}
                onPress={() => {
                  setLocationMode('manual');
                  setAddress({
                    fullName: saved.fullName,
                    mobileNumber: saved.mobileNumber,
                    houseNo: saved.houseNo,
                    streetArea: saved.streetArea,
                    city: saved.city,
                    state: saved.state,
                    pinCode: saved.pinCode,
                    instructions: saved.instructions || '',
                  });
                  setFieldErrors({});
                  if (onNotify) onNotify(`Selected ${saved.label} address`);
                }}
                activeOpacity={0.75}
              >
                <Text style={[styles.savedAddrTitle, { color: colors.textHeading }]}>
                  {saved.label} {saved.isDefault ? '• Default' : ''}
                </Text>
                <Text style={[styles.savedAddrDesc, { color: colors.textSecondary }]} numberOfLines={1}>
                  {saved.houseNo}, {saved.city}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Two Delivery-Location Options */}
      <View style={styles.modeToggleRow}>
        <TouchableOpacity
          style={[
            styles.modeBtn,
            { backgroundColor: colors.brandTint, borderColor: colors.border },
            locationMode === 'detect' && styles.modeBtnActive,
          ]}
          onPress={handleDetectLocation}
          activeOpacity={0.8}
          accessibilityLabel="Detect Current Location"
        >
          <Ionicons
            name="navigate-outline"
            size={16}
            color={locationMode === 'detect' ? '#ffffff' : colors.primaryMedium}
            style={styles.modeIcon}
          />
          <Text
            style={[
              styles.modeBtnText,
              { color: colors.primaryMedium },
              locationMode === 'detect' && styles.modeBtnTextActive,
            ]}
          >
            Detect Current Location
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.modeBtn,
            { backgroundColor: colors.brandTint, borderColor: colors.border },
            locationMode === 'manual' && styles.modeBtnActive,
          ]}
          onPress={() => setLocationMode('manual')}
          activeOpacity={0.8}
          accessibilityLabel="Enter Location Manually"
        >
          <Ionicons
            name="create-outline"
            size={16}
            color={locationMode === 'manual' ? '#ffffff' : colors.primaryMedium}
            style={styles.modeIcon}
          />
          <Text
            style={[
              styles.modeBtnText,
              { color: colors.primaryMedium },
              locationMode === 'manual' && styles.modeBtnTextActive,
            ]}
          >
            Enter Location Manually
          </Text>
        </TouchableOpacity>
      </View>

      {detectingLocation && (
        <View style={[styles.gpsBanner, { backgroundColor: colors.brandTint, borderColor: colors.border }]}>
          <ActivityIndicator size="small" color={colors.primaryMedium} style={styles.modeIcon} />
          <Text style={[styles.gpsText, { color: colors.textHeading }]}>{detectingMessage}</Text>
        </View>
      )}

      {gpsStatus && !detectingLocation && (
        <View
          style={[
            styles.gpsBannerColumn,
            {
              backgroundColor: gpsStatus.ok ? colors.successBg : colors.dangerBg,
              borderColor: gpsStatus.ok ? colors.successBorder : colors.dangerBorder,
            },
          ]}
        >
          <View style={styles.gpsBannerTop}>
            <Ionicons
              name={gpsStatus.ok ? 'checkmark-circle-outline' : 'alert-circle-outline'}
              size={17}
              color={gpsStatus.ok ? colors.successText : colors.dangerText}
              style={styles.modeIcon}
            />
            <Text
              style={[
                styles.gpsText,
                { color: gpsStatus.ok ? colors.successText : colors.dangerText },
              ]}
            >
              {gpsStatus.message}
            </Text>
          </View>

          {!gpsStatus.ok && gpsStatus.instructions ? (
            <Text selectable style={[styles.gpsInstructions, { color: colors.textSecondary }]}>
              {gpsStatus.instructions}
            </Text>
          ) : null}

          {!gpsStatus.ok ? (
            <View style={styles.gpsActionsRow}>
              <TouchableOpacity
                style={[styles.gpsRetryBtn, { backgroundColor: '#1c5228' }]}
                onPress={handleDetectLocation}
                activeOpacity={0.8}
                accessibilityLabel="Retry Location"
              >
                <Ionicons name="refresh-outline" size={14} color="#ffffff" style={{ marginRight: 4 }} />
                <Text style={styles.gpsRetryText}>Retry Location</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.gpsManualBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
                onPress={() => setLocationMode('manual')}
                activeOpacity={0.8}
                accessibilityLabel="Switch to Manual Address"
              >
                <Text style={[styles.gpsManualText, { color: colors.textHeading }]}>
                  Enter Address Manually
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      )}

      {/* Manual / Editable Address Form */}
      <View style={styles.formGrid}>
        <View style={styles.inputGroup}>
          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Full Name *</Text>
          <TextInput
            style={[
              styles.input,
              { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
              fieldErrors.fullName && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
            ]}
            placeholder="e.g. Ananya Rao"
            placeholderTextColor={colors.textMuted}
            value={address.fullName}
            onChangeText={(v) => updateField('fullName', v)}
          />
          {fieldErrors.fullName ? <Text style={[styles.errorText, { color: colors.dangerText }]}>{fieldErrors.fullName}</Text> : null}
        </View>

        <View style={styles.inputGroup}>
          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Mobile Number *</Text>
          <TextInput
            style={[
              styles.input,
              { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
              fieldErrors.mobileNumber && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
            ]}
            placeholder="10-digit mobile (e.g. 9876543210)"
            placeholderTextColor={colors.textMuted}
            keyboardType="phone-pad"
            maxLength={10}
            value={address.mobileNumber}
            onChangeText={(v) => updateField('mobileNumber', v.replace(/[^\d]/g, ''))}
          />
          {fieldErrors.mobileNumber ? (
            <Text style={[styles.errorText, { color: colors.dangerText }]}>{fieldErrors.mobileNumber}</Text>
          ) : null}
        </View>

        <View style={styles.twoColRow}>
          <View style={[styles.inputGroup, styles.halfColLeft]}>
            <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>House / Flat No. *</Text>
            <TextInput
              style={[
                styles.input,
                { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                fieldErrors.houseNo && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
              ]}
              placeholder="e.g. Flat 402, B-Block"
              placeholderTextColor={colors.textMuted}
              value={address.houseNo}
              onChangeText={(v) => updateField('houseNo', v)}
            />
            {fieldErrors.houseNo ? <Text style={[styles.errorText, { color: colors.dangerText }]}>{fieldErrors.houseNo}</Text> : null}
          </View>

          <View style={[styles.inputGroup, styles.halfColRight]}>
            <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>PIN Code *</Text>
            <TextInput
              style={[
                styles.input,
                { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                fieldErrors.pinCode && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
              ]}
              placeholder="6-digit PIN"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              maxLength={6}
              value={address.pinCode}
              onChangeText={(v) => updateField('pinCode', sanitizePinCodeInput(v))}
              accessibilityLabel="Delivery PIN Code"
            />
            {fieldErrors.pinCode ? (
              <Text style={[styles.errorText, { color: colors.dangerText }]}>{fieldErrors.pinCode}</Text>
            ) : /^\d{6}$/.test(String(address.pinCode || '').trim()) ? (
              <Text style={[styles.pinFormatHint, { color: colors.textSecondary }]}>
                6-digit format valid • Serviceability requires backend verification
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
              fieldErrors.streetArea && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
            ]}
            placeholder="Colony, Road, or Landmark"
            placeholderTextColor={colors.textMuted}
            value={address.streetArea}
            onChangeText={(v) => updateField('streetArea', v)}
          />
          {fieldErrors.streetArea ? (
            <Text style={[styles.errorText, { color: colors.dangerText }]}>{fieldErrors.streetArea}</Text>
          ) : null}
        </View>

        <View style={styles.twoColRow}>
          <View style={[styles.inputGroup, styles.halfColLeft]}>
            <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>City *</Text>
            <TextInput
              style={[
                styles.input,
                { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                fieldErrors.city && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
              ]}
              placeholder="City"
              placeholderTextColor={colors.textMuted}
              value={address.city}
              onChangeText={(v) => updateField('city', v)}
            />
            {fieldErrors.city ? <Text style={[styles.errorText, { color: colors.dangerText }]}>{fieldErrors.city}</Text> : null}
          </View>

          <View style={[styles.inputGroup, styles.halfColRight]}>
            <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>State *</Text>
            <TextInput
              style={[
                styles.input,
                { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
                fieldErrors.state && { borderColor: colors.dangerText, backgroundColor: colors.dangerBg },
              ]}
              placeholder="State"
              placeholderTextColor={colors.textMuted}
              value={address.state}
              onChangeText={(v) => updateField('state', v)}
            />
            {fieldErrors.state ? <Text style={[styles.errorText, { color: colors.dangerText }]}>{fieldErrors.state}</Text> : null}
          </View>
        </View>

        <View style={styles.inputGroup}>
          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Delivery Instructions (Optional)</Text>
          <TextInput
            style={[
              styles.input,
              styles.textArea,
              { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
            ]}
            placeholder="e.g. Call at gate or leave with security"
            placeholderTextColor={colors.textMuted}
            multiline
            numberOfLines={2}
            value={address.instructions}
            onChangeText={(v) => updateField('instructions', v)}
          />
        </View>

        {/* Market vs Address Alignment Indicator */}
        <View
          style={[
            styles.compatBanner,
            marketCompatibility.status === 'mismatch'
              ? { backgroundColor: colors.warningBg, borderColor: colors.warningBorder }
              : marketCompatibility.status === 'aligned'
                ? { backgroundColor: colors.successBg, borderColor: colors.successBorder }
                : { backgroundColor: colors.brandTint, borderColor: colors.border },
          ]}
        >
          <View style={styles.compatTopRow}>
            <Ionicons
              name={
                marketCompatibility.status === 'mismatch'
                  ? 'warning-outline'
                  : marketCompatibility.status === 'aligned'
                    ? 'checkmark-circle-outline'
                    : 'information-circle-outline'
              }
              size={17}
              color={
                marketCompatibility.status === 'mismatch'
                  ? colors.warningText
                  : marketCompatibility.status === 'aligned'
                    ? colors.successText
                    : colors.primaryMedium
              }
              style={styles.modeIcon}
            />
            <View style={styles.compatTextCol}>
              <Text
                style={[
                  styles.compatTitle,
                  {
                    color:
                      marketCompatibility.status === 'mismatch'
                        ? colors.warningText
                        : marketCompatibility.status === 'aligned'
                          ? colors.successText
                          : colors.textHeading,
                  },
                ]}
              >
                {marketCompatibility.badgeText}
              </Text>
              <Text style={[styles.compatDesc, { color: colors.textSecondary }]}>
                {marketCompatibility.message}
              </Text>
              {marketCompatibility.status === 'mismatch' &&
              marketCompatibility.matchedMarket?.id ? (
                <TouchableOpacity
                  style={[styles.switchMarketBtn, { backgroundColor: '#1c5228' }]}
                  onPress={() => {
                    setLocationById(marketCompatibility.matchedMarket.id);
                    if (onNotify) {
                      onNotify(`Market switched to ${marketCompatibility.matchedMarket.label}`);
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.switchMarketBtnText}>
                    Switch to {marketCompatibility.matchedMarket.city} Market
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        </View>
      </View>
    </View>
  );

  const renderCouponSection = () => (
    <View style={[styles.cardSection, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
      <View style={styles.sectionHeaderRow}>
        <Ionicons name="pricetags-outline" size={19} color={colors.primaryMedium} style={styles.sectionIcon} />
        <Text style={[styles.sectionTitle, { color: colors.textHeading }]}>Apply Coupon</Text>
      </View>

      {/* Manual Coupon Entry */}
      <View style={styles.couponEntryRow}>
        <TextInput
          style={[
            styles.couponInput,
            { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary },
          ]}
          placeholder="Enter coupon code (e.g. FRESH50)"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="characters"
          value={couponInput}
          onChangeText={setCouponInput}
        />
        {appliedCouponCode ? (
          <TouchableOpacity
            style={[styles.removeCouponBtn, { backgroundColor: colors.dangerBg }]}
            onPress={handleRemoveCoupon}
            activeOpacity={0.8}
          >
            <Text style={[styles.removeCouponText, { color: colors.dangerText }]}>Remove</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.applyCouponBtn, { backgroundColor: '#1c5228' }]}
            onPress={() => handleApplyCoupon()}
            activeOpacity={0.8}
          >
            <Text style={styles.applyCouponText}>Apply</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Validation / Discount Feedback */}
      {couponFeedback || summary.couponValidationError ? (
        <View
          style={[
            styles.couponMsgBox,
            couponFeedback?.type === 'success' && !summary.couponValidationError
              ? { backgroundColor: colors.successBg, borderColor: colors.successBorder, borderWidth: 1 }
              : { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder, borderWidth: 1 },
          ]}
        >
          <Text
            style={[
              styles.couponMsgText,
              couponFeedback?.type === 'success' && !summary.couponValidationError
                ? { color: colors.successText }
                : { color: colors.dangerText },
            ]}
          >
            {summary.couponValidationError || couponFeedback?.text}
          </Text>
        </View>
      ) : null}

      {/* Available Coupons List */}
      <Text style={[styles.subLabel, { color: colors.textSecondary }]}>Available Coupons</Text>
      <View style={styles.couponsList}>
        {AVAILABLE_COUPONS.map((c) => {
          const isApplied = appliedCouponCode === c.code && summary.appliedCoupon;
          return (
            <TouchableOpacity
              key={c.code}
              style={[
                styles.couponChipCard,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                isApplied && { borderColor: colors.primaryMedium, backgroundColor: colors.brandTint },
              ]}
              onPress={() => (isApplied ? handleRemoveCoupon() : handleApplyCoupon(c.code))}
              activeOpacity={0.8}
            >
              <View style={styles.couponCardTop}>
                <View style={[styles.couponBadge, { backgroundColor: '#1c5228' }]}>
                  <Text style={styles.couponBadgeText}>{c.code}</Text>
                </View>
                <Text style={[styles.couponActionTag, { color: colors.primaryMedium }]}>
                  {isApplied ? 'Applied ✓' : 'Tap to Apply'}
                </Text>
              </View>
              <Text style={[styles.couponCardTitle, { color: colors.textHeading }]}>{c.title}</Text>
              <Text style={[styles.couponCardDesc, { color: colors.textSecondary }]}>{c.description}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );

  const renderOrderSummarySection = () => (
    <View style={[styles.cardSection, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
      <View style={styles.sectionHeaderRow}>
        <Ionicons name="receipt-outline" size={19} color={colors.primaryMedium} style={styles.sectionIcon} />
        <Text style={[styles.sectionTitle, { color: colors.textHeading }]}>Order Summary ({summary.totalQuantity} items)</Text>
      </View>

      {summary.hasUnavailableItems && (
        <View
          style={[
            styles.unavailableBanner,
            { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
          ]}
        >
          <Ionicons name="warning-outline" size={17} color={colors.dangerText} style={styles.modeIcon} />
          <Text style={[styles.unavailableBannerText, { color: colors.dangerText }]}>
            {summary.unavailableCount} item(s) unavailable in {selectedLocation.city}. Please return to Cart to remove them.
          </Text>
        </View>
      )}

      {/* Selected Products List */}
      {summary.lineItems.map((item) => (
        <View key={item.id} style={[styles.summaryItemRow, { borderBottomColor: colors.divider }]}>
          <View style={[styles.thumbBox, { backgroundColor: colors.surfaceAlt }]}>
            {item.image ? (
              <Image
                source={typeof item.image === 'string' ? { uri: item.image } : item.image}
                style={styles.thumbImg}
                resizeMode="contain"
              />
            ) : (
              <ProduceVisualCard item={item} variant="thumb" />
            )}
          </View>
          <View style={styles.summaryItemInfo}>
            <Text style={[styles.summaryItemName, { color: colors.textPrimary }]} numberOfLines={1}>
              {item.name || item.title}
            </Text>
            <Text style={[styles.summaryItemMeta, { color: colors.textSecondary }]}>
              ₹{item.unitPrice} {item.unit} × {item.quantity}
              {item.supplier ? ` • ${item.supplier}` : ''}
              {!item.availableInMarket ? ` • Unavailable in ${selectedLocation.city}` : ''}
            </Text>
          </View>
          <Text style={[styles.summaryItemTotal, { color: colors.textHeading }]}>₹{item.lineTotal}</Text>
        </View>
      ))}

      {/* Price Breakdown */}
      <View style={[styles.totalsDivider, { backgroundColor: colors.divider }]} />
      <View style={styles.calcRow}>
        <Text style={[styles.calcLabel, { color: colors.textSecondary }]}>Item Subtotal</Text>
        <Text style={[styles.calcValue, { color: colors.textPrimary }]}>₹{summary.subtotal}</Text>
      </View>
      <View style={styles.calcRow}>
        <Text style={[styles.calcLabel, { color: colors.textSecondary }]}>Delivery Charges</Text>
        <Text style={[styles.calcValue, { color: colors.textPrimary }]}>
          {summary.deliveryFee === 0 ? 'FREE' : `₹${summary.deliveryFee}`}
        </Text>
      </View>
      {summary.freeDeliveryRemaining > 0 && summary.deliveryFee > 0 && !summary.appliedCoupon && (
        <Text style={[styles.freeDeliveryHint, { color: colors.primaryMedium }]}>
          Add ₹{summary.freeDeliveryRemaining} more for FREE delivery or apply code FREEDEL
        </Text>
      )}
      {summary.couponDiscount > 0 && (
        <View style={styles.calcRow}>
          <Text style={[styles.discountLabel, { color: colors.successText }]}>
            Coupon Discount ({summary.appliedCoupon?.code})
          </Text>
          <Text style={[styles.discountValue, { color: colors.successText }]}>-₹{summary.couponDiscount}</Text>
        </View>
      )}

      <View style={[styles.calcRow, styles.payableRow, { borderTopColor: colors.divider }]}>
        <Text style={[styles.payableLabel, { color: colors.textHeading }]}>Final Payable Amount</Text>
        <Text style={[styles.payableValue, { color: colors.textHeading }]}>₹{summary.finalPayable}</Text>
      </View>

      <Text style={[styles.sourceFootnote, { color: colors.textMuted }]}>
        Market: {selectedLocation.label} •{' '}
        {catalogMeta.backendConnected ? 'Connected Backend Pricing' : 'Dev Sample Fallback'}
      </Text>

      <TouchableOpacity
        style={[
          styles.payCtaBtn,
          { backgroundColor: '#1b7a22' },
          summary.hasUnavailableItems && { backgroundColor: isDark ? '#3a4b3d' : '#9ca3af' },
        ]}
        disabled={summary.hasUnavailableItems}
        onPress={handleContinueToPayment}
        activeOpacity={0.85}
        accessibilityLabel="Continue to Payment"
      >
        <Text style={styles.payCtaText}>Continue to Payment • ₹{summary.finalPayable}</Text>
        <Ionicons name="arrow-forward" size={18} color="#ffffff" style={styles.ctaArrow} />
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: isDark ? colors.background : '#f6faf4' }]}>
      {/* Top Bar */}
      <View style={[styles.topBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.brandTint }]}
          onPress={onBackToCart}
          activeOpacity={0.75}
          accessibilityLabel="Back to Cart"
        >
          <Ionicons name="arrow-back" size={18} color={colors.primaryMedium} />
          <Text style={[styles.backText, { color: colors.primaryMedium }]}>Cart</Text>
        </TouchableOpacity>
        <Text style={[styles.screenTitle, { color: colors.textHeading }]}>Checkout</Text>
        <View style={[styles.marketPill, { backgroundColor: colors.brandTintStrong }]}>
          <Text style={[styles.marketPillText, { color: colors.primaryMedium }]}>{selectedLocation.city}</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.scrollContent, isWideLayout && styles.scrollContentWide]}
        >
        {isWideLayout ? (
          <View style={styles.wideColumns}>
            <View style={styles.leftColumn}>
              {renderDeliverySection()}
              {renderCouponSection()}
            </View>
            <View style={styles.rightColumn}>{renderOrderSummarySection()}</View>
          </View>
        ) : (
          <>
            {renderDeliverySection()}
            {renderCouponSection()}
            {renderOrderSummarySection()}
          </>
        )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Prepared Payment Flow Modal (No Real Gateway Integration in This Phase) */}
      <Modal
        visible={paymentReadyModal}
        transparent
        animationType="fade"
        onRequestClose={() => setPaymentReadyModal(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: colors.modalBackdrop }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.cardBg, borderWidth: isDark ? 1 : 0, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textHeading }]}>Payment Flow Ready</Text>
              <TouchableOpacity
                onPress={() => setPaymentReadyModal(false)}
                accessibilityLabel="Close payment preview"
              >
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <View style={[styles.modalSummaryBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              <Text style={[styles.modalLabel, { color: colors.textMuted }]}>Delivering To</Text>
              <Text style={[styles.modalAddress, { color: colors.textPrimary }]}>
                {address.fullName} ({address.mobileNumber}){'\n'}
                {address.houseNo}, {address.streetArea}{'\n'}
                {address.city}, {address.state} - {address.pinCode}
              </Text>
              {address.instructions ? (
                <Text style={[styles.modalInstructions, { color: colors.textSecondary }]}>
                  Note: {address.instructions}
                </Text>
              ) : null}
            </View>

            <View style={[styles.modalTotalBar, { backgroundColor: colors.brandTint }]}>
              <Text style={[styles.modalTotalLabel, { color: colors.textHeading }]}>Payable Amount</Text>
              <Text style={[styles.modalTotalVal, { color: colors.textHeading }]}>₹{summary.finalPayable}</Text>
            </View>

            <Text style={[styles.modalLabel, { color: colors.textMuted }]}>Prepared Payment Options</Text>
            <View style={styles.paymentModesRow}>
              {['UPI', 'Card', 'Cash on Delivery'].map((method) => (
                <TouchableOpacity
                  key={method}
                  style={[
                    styles.paymentChip,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    selectedPaymentPreview === method && {
                      backgroundColor: '#1c5228',
                      borderColor: '#1c5228',
                    },
                  ]}
                  onPress={() => setSelectedPaymentPreview(method)}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.paymentChipText,
                      { color: colors.textPrimary },
                      selectedPaymentPreview === method && styles.paymentChipTextActive,
                    ]}
                  >
                    {method}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={[styles.gatewayAdvisory, { backgroundColor: colors.brandTint, borderColor: colors.border }]}>
              <Ionicons name="shield-checkmark-outline" size={18} color={colors.primaryMedium} style={styles.modeIcon} />
              <Text style={[styles.gatewayAdvisoryText, { color: colors.textSecondary }]}>
                Checkout validation succeeded ({selectedPaymentPreview} selected). Real payment gateway integration will be connected in the next phase — no payment has been charged.
              </Text>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[
                  styles.modalSecondaryBtn,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
                onPress={() => setPaymentReadyModal(false)}
                activeOpacity={0.8}
              >
                <Text style={[styles.modalSecondaryText, { color: colors.textHeading }]}>Edit Checkout</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalPrimaryBtn,
                  !catalogMeta.backendConnected && { backgroundColor: '#4b5563' },
                ]}
                disabled={savingOrder}
                onPress={async () => {
                  if (!catalogMeta.backendConnected) {
                    setPaymentReadyModal(false);
                    if (onNotify) {
                      onNotify(
                        'Frontend checkout preview verified. Order placement requires backend API integration.'
                      );
                    }
                    return;
                  }
                  try {
                    setSavingOrder(true);
                    await saveAddress({ ...address, label: 'Delivery', isDefault: addresses.length === 0 });
                    await recordPreparedOrder({
                      marketId: selectedLocation.id,
                      address,
                      items: summary.lineItems.map((i) => ({
                        id: i.id,
                        name: i.name || i.title,
                        quantity: i.quantity,
                        unitPrice: i.unitPrice,
                        lineTotal: i.lineTotal,
                        unit: i.unit,
                        supplier: i.supplier,
                      })),
                      subtotal: summary.subtotal,
                      deliveryFee: summary.deliveryFee,
                      couponCode: summary.appliedCoupon?.code || null,
                      couponDiscount: summary.couponDiscount,
                      totalPayable: summary.finalPayable,
                      paymentMethod: selectedPaymentPreview,
                    });
                    setPaymentReadyModal(false);
                    if (onNotify) {
                      onNotify('Order summary & address saved to Profile');
                    }
                    if (onOrderPlaced) {
                      onOrderPlaced();
                    } else if (onBackToCart) {
                      onBackToCart();
                    }
                  } catch (err) {
                    if (onNotify) onNotify(err.message || 'Unable to save order');
                  } finally {
                    setSavingOrder(false);
                  }
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.modalPrimaryText}>
                  {savingOrder
                    ? 'Saving...'
                    : catalogMeta.backendConnected
                      ? 'Save Order Draft'
                      : 'OK (Backend Pending)'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f6faf4',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5ebe4',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f7e6',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  backText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1c5228',
    marginLeft: 4,
  },
  screenTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0d3c0e',
  },
  marketPill: {
    backgroundColor: '#edf7ed',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  marketPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1b7a22',
  },
  scrollContent: {
    padding: 12,
    paddingBottom: 28,
  },
  scrollContentWide: {
    maxWidth: 980,
    width: '100%',
    alignSelf: 'center',
    padding: 18,
  },
  wideColumns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  leftColumn: {
    flex: 1.25,
    marginRight: 16,
  },
  rightColumn: {
    flex: 1,
  },
  cardSection: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e5ebe4',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionIcon: {
    marginRight: 6,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0d3c0e',
  },
  modeToggleRow: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  savedAddrBlock: {
    marginBottom: 10,
  },
  savedAddrChip: {
    backgroundColor: '#f0f7e6',
    borderWidth: 1,
    borderColor: '#cfe2c0',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 7,
    marginRight: 8,
    maxWidth: 190,
  },
  savedAddrTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0d3c0e',
  },
  savedAddrDesc: {
    fontSize: 10.5,
    color: '#4f5e52',
    marginTop: 1,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#cfe2c0',
    backgroundColor: '#f0f7e6',
    marginHorizontal: 3,
  },
  modeBtnActive: {
    backgroundColor: '#1c5228',
    borderColor: '#1c5228',
  },
  modeIcon: {
    marginRight: 5,
  },
  modeBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1c5228',
    textAlign: 'center',
  },
  modeBtnTextActive: {
    color: '#ffffff',
  },
  gpsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
  },
  gpsBannerColumn: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
  },
  gpsBannerTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  gpsInstructions: {
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 6,
  },
  gpsActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 8,
  },
  gpsRetryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 8,
    marginBottom: 4,
  },
  gpsRetryText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '700',
  },
  pinFormatHint: {
    fontSize: 10.5,
    marginTop: 4,
    fontWeight: '600',
  },
  compatBanner: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginTop: 4,
  },
  compatTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  compatTextCol: {
    flex: 1,
  },
  compatTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  compatDesc: {
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 2,
  },
  switchMarketBtn: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  switchMarketBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '700',
  },
  gpsManualBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 4,
  },
  gpsManualText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  gpsBannerError: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  gpsText: {
    flex: 1,
    fontSize: 11.5,
    color: '#166534',
    fontWeight: '600',
  },
  gpsTextError: {
    color: '#b91c1c',
  },
  formGrid: {
    marginTop: 2,
  },
  inputGroup: {
    marginBottom: 9,
  },
  inputLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#344237',
    marginBottom: 4,
  },
  input: {
    backgroundColor: '#f8faf7',
    borderWidth: 1,
    borderColor: '#dce6d9',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#111812',
  },
  inputError: {
    borderColor: '#dc2626',
    backgroundColor: '#fef2f2',
  },
  textArea: {
    minHeight: 54,
    textAlignVertical: 'top',
  },
  errorText: {
    fontSize: 11,
    color: '#dc2626',
    fontWeight: '600',
    marginTop: 3,
  },
  twoColRow: {
    flexDirection: 'row',
  },
  halfColLeft: {
    flex: 1,
    marginRight: 6,
  },
  halfColRight: {
    flex: 1,
    marginLeft: 6,
  },
  couponEntryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  couponInput: {
    flex: 1,
    backgroundColor: '#f8faf7',
    borderWidth: 1,
    borderColor: '#dce6d9',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    fontWeight: '700',
    color: '#111812',
    marginRight: 8,
  },
  applyCouponBtn: {
    backgroundColor: '#1c5228',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  applyCouponText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '700',
  },
  removeCouponBtn: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  removeCouponText: {
    color: '#dc2626',
    fontSize: 12.5,
    fontWeight: '700',
  },
  couponMsgBox: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  couponMsgSuccess: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  couponMsgError: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  couponMsgText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  couponMsgSuccessText: {
    color: '#15803d',
  },
  couponMsgErrorText: {
    color: '#b91c1c',
  },
  subLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#4f5e52',
    marginBottom: 6,
    marginTop: 2,
  },
  couponsList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  couponChipCard: {
    width: '49%',
    backgroundColor: '#f8faf7',
    borderWidth: 1,
    borderColor: '#dce6d9',
    borderRadius: 12,
    padding: 9,
    marginBottom: 8,
  },
  couponChipCardActive: {
    backgroundColor: '#edf7ed',
    borderColor: '#1c5228',
  },
  couponCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  couponBadge: {
    backgroundColor: '#1c5228',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  couponBadgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
  couponActionTag: {
    fontSize: 10,
    fontWeight: '700',
    color: '#1b7a22',
  },
  couponCardTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#111812',
  },
  couponCardDesc: {
    fontSize: 10,
    color: '#657267',
    marginTop: 2,
  },
  unavailableBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
  },
  unavailableBannerText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: '#b91c1c',
  },
  summaryItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5ef',
  },
  thumbBox: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#f8faf7',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  thumbImg: {
    width: 38,
    height: 38,
  },
  summaryItemInfo: {
    flex: 1,
    paddingRight: 8,
  },
  summaryItemName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111812',
  },
  summaryItemMeta: {
    fontSize: 11,
    color: '#657267',
    marginTop: 1,
  },
  summaryItemTotal: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0d3c0e',
  },
  totalsDivider: {
    height: 1,
    backgroundColor: '#e5ebe4',
    marginVertical: 10,
  },
  calcRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  calcLabel: {
    fontSize: 12.5,
    color: '#4f5e52',
    fontWeight: '600',
  },
  calcValue: {
    fontSize: 13,
    color: '#111812',
    fontWeight: '700',
  },
  freeDeliveryHint: {
    fontSize: 10.5,
    color: '#1b7a22',
    fontWeight: '600',
    marginBottom: 6,
  },
  discountLabel: {
    fontSize: 12.5,
    color: '#15803d',
    fontWeight: '700',
  },
  discountValue: {
    fontSize: 13,
    color: '#15803d',
    fontWeight: '800',
  },
  payableRow: {
    borderTopWidth: 1,
    borderTopColor: '#e5ebe4',
    paddingTop: 8,
    marginTop: 4,
    marginBottom: 6,
  },
  payableLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0d3c0e',
  },
  payableValue: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0d3c0e',
  },
  sourceFootnote: {
    fontSize: 10.5,
    color: '#657267',
    marginBottom: 12,
  },
  payCtaBtn: {
    backgroundColor: '#1b7a22',
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  payCtaBtnDisabled: {
    backgroundColor: '#9ca3af',
  },
  payCtaText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  ctaArrow: {
    marginLeft: 6,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
    backgroundColor: '#ffffff',
  },
  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#f0f7e6',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0d3c0e',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#4f5e52',
    textAlign: 'center',
    marginBottom: 20,
    maxWidth: 280,
  },
  primaryPillBtn: {
    backgroundColor: '#1c5228',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 22,
  },
  primaryPillBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 18, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: 22,
    padding: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0d3c0e',
  },
  modalSummaryBox: {
    backgroundColor: '#f8faf7',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e5ebe4',
    marginBottom: 10,
  },
  modalLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#4f5e52',
    marginBottom: 4,
  },
  modalAddress: {
    fontSize: 12.5,
    color: '#111812',
    lineHeight: 18,
    fontWeight: '600',
  },
  modalInstructions: {
    fontSize: 11,
    color: '#657267',
    marginTop: 4,
  },
  modalTotalBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#edf1ed',
    marginBottom: 10,
  },
  modalTotalLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0d3c0e',
  },
  modalTotalVal: {
    fontSize: 16,
    fontWeight: '900',
    color: '#1b7a22',
  },
  paymentModesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 12,
  },
  paymentChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cfe2c0',
    backgroundColor: '#f8faf7',
    marginRight: 8,
    marginBottom: 6,
  },
  paymentChipActive: {
    backgroundColor: '#1c5228',
    borderColor: '#1c5228',
  },
  paymentChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1c5228',
  },
  paymentChipTextActive: {
    color: '#ffffff',
  },
  gatewayAdvisory: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f7e6',
    borderRadius: 12,
    padding: 10,
    marginBottom: 14,
  },
  gatewayAdvisoryText: {
    flex: 1,
    fontSize: 11.5,
    color: '#1c5228',
    fontWeight: '600',
    lineHeight: 16,
  },
  modalActions: {
    flexDirection: 'row',
  },
  modalSecondaryBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#1c5228',
    borderRadius: 14,
    paddingVertical: 11,
    alignItems: 'center',
    marginRight: 6,
  },
  modalSecondaryText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1c5228',
  },
  modalPrimaryBtn: {
    flex: 1,
    backgroundColor: '#1c5228',
    borderRadius: 14,
    paddingVertical: 11,
    alignItems: 'center',
    marginLeft: 6,
  },
  modalPrimaryText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
});
