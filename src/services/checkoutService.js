import { Platform, PermissionsAndroid } from 'react-native';
import { parsePriceValue } from '../context/CartContext';

export const FREE_DELIVERY_THRESHOLD = 499;
export const STANDARD_DELIVERY_FEE = 30;

export const AVAILABLE_COUPONS = [
  {
    code: 'FRESH50',
    title: '₹50 Off on Orders ₹299+',
    description: 'Flat ₹50 discount on fresh fruits & vegetables above ₹299',
    type: 'flat',
    value: 50,
    minOrder: 299,
    maxDiscount: 50,
    requiresOrganic: false,
  },
  {
    code: 'GREENS15',
    title: '15% Off up to ₹100',
    description: 'Save 15% (max ₹100) on orders ₹199 and above',
    type: 'percent',
    value: 15,
    minOrder: 199,
    maxDiscount: 100,
    requiresOrganic: false,
  },
  {
    code: 'FREEDEL',
    title: 'Free Delivery on ₹99+',
    description: 'Waives ₹30 delivery fee on orders ₹99 and above',
    type: 'delivery',
    value: STANDARD_DELIVERY_FEE,
    minOrder: 99,
    maxDiscount: STANDARD_DELIVERY_FEE,
    requiresOrganic: false,
  },
  {
    code: 'ORGANIC20',
    title: '20% Off Organic Produce',
    description: '20% off (max ₹120) on orders ₹249+ with any Organic item',
    type: 'percent',
    value: 20,
    minOrder: 249,
    maxDiscount: 120,
    requiresOrganic: true,
  },
];

/**
 * Keep only digits and limit PIN code input to 6 digits cleanly.
 */
export function sanitizePinCodeInput(rawPin) {
  return String(rawPin || '').replace(/[^\d]/g, '').slice(0, 6);
}

/**
 * Validate manual delivery address fields and return field-level errors.
 */
export function validateDeliveryAddress(address) {
  const errors = {};
  const fullName = String(address?.fullName || '').trim();
  const mobile = String(address?.mobileNumber || '').replace(/\s+/g, '');
  const houseNo = String(address?.houseNo || '').trim();
  const streetArea = String(address?.streetArea || '').trim();
  const city = String(address?.city || '').trim();
  const state = String(address?.state || '').trim();
  const rawPin = String(address?.pinCode ?? '').trim();

  if (fullName.length < 2) {
    errors.fullName = 'Full name is required (min 2 characters).';
  }
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    errors.mobileNumber = 'Enter a valid 10-digit Indian mobile number.';
  }
  if (!houseNo) {
    errors.houseNo = 'House / Flat number is required.';
  }
  if (streetArea.length < 3) {
    errors.streetArea = 'Street / Area is required.';
  }
  if (city.length < 2) {
    errors.city = 'City is required.';
  }
  if (state.length < 2) {
    errors.state = 'State is required.';
  }
  if (!rawPin) {
    errors.pinCode = 'PIN code is required (6 numeric digits).';
  } else if (!/^\d{6}$/.test(rawPin)) {
    errors.pinCode = 'Enter a valid 6-digit numeric PIN code.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

function normalizeCityToken(value) {
  const clean = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z\s]/g, '')
    .replace(/\s+/g, ' ');
  if (clean === 'bangalore') return 'bengaluru';
  if (clean === 'delhi') return 'new delhi';
  return clean;
}

/**
 * Compare customer address city/state/PIN format against selected catalog market
 * without claiming backend PIN serviceability verification when offline.
 */
export function assessMarketAddressCompatibility({
  address = {},
  selectedLocation = null,
  availableLocations = MARKET_HUB_COORDS,
  backendConnected = false,
} = {}) {
  const cleanCity = String(address?.city || '').trim();
  const cleanState = String(address?.state || '').trim();
  const cleanPin = String(address?.pinCode || '').trim();
  const cityToken = normalizeCityToken(cleanCity);
  const marketCityToken = normalizeCityToken(selectedLocation?.city || '');

  if (!cleanCity && !cleanState && !cleanPin) {
    return {
      status: 'checking',
      matchedMarket: null,
      badgeText: 'Checking delivery availability',
      message: 'Enter your delivery city, state, and 6-digit PIN code to review market compatibility.',
    };
  }

  const markets = Array.isArray(availableLocations) && availableLocations.length > 0
    ? availableLocations
    : MARKET_HUB_COORDS;

  const matchedOtherMarket =
    cityToken &&
    markets.find(
      (m) => m.id !== selectedLocation?.id && normalizeCityToken(m.city) === cityToken
    );

  const cityDiffers =
    Boolean(cityToken) &&
    Boolean(marketCityToken) &&
    cityToken !== marketCityToken &&
    !cityToken.includes(marketCityToken) &&
    !marketCityToken.includes(cityToken);

  if (matchedOtherMarket || cityDiffers) {
    const targetLabel = selectedLocation?.label || selectedLocation?.city || 'Selected Market';
    return {
      status: 'mismatch',
      matchedMarket: matchedOtherMarket || null,
      badgeText: 'Address may not match the selected market',
      message: `Entered city "${cleanCity || cleanState}" differs from your selected market "${targetLabel}". Switch markets to match or confirm actual serviceability once backend verification is connected.`,
    };
  }

  if (!/^\d{6}$/.test(cleanPin)) {
    return {
      status: 'unverified',
      matchedMarket: selectedLocation || null,
      badgeText: 'Delivery availability could not be verified',
      message:
        'Enter a valid 6-digit PIN code. Live PIN delivery serviceability requires backend verification.',
    };
  }

  if (backendConnected) {
    return {
      status: 'aligned',
      matchedMarket: selectedLocation || null,
      badgeText: 'Address available for the selected market',
      message: `City aligns with ${selectedLocation?.label || 'selected market'} and 6-digit PIN format is valid. Final dispatch availability confirms on checkout submission.`,
    };
  }

  return {
    status: 'unverified',
    matchedMarket: selectedLocation || null,
    badgeText: 'Delivery availability could not be verified',
    message: `City aligns with ${selectedLocation?.label || 'selected market'} and 6-digit PIN format is valid, but actual PIN serviceability is not verified without backend APIs.`,
  };
}

/**
 * Validate and compute discount details for a coupon code against the current cart & subtotal.
 */
export function validateCouponCode(rawCode, { subtotal = 0, cartItems = [] } = {}) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) {
    return { valid: false, error: 'Please enter a coupon code.' };
  }

  const coupon = AVAILABLE_COUPONS.find((c) => c.code === code);
  if (!coupon) {
    return {
      valid: false,
      error: `Invalid coupon "${code}". Check available offers above.`,
    };
  }

  if (subtotal < coupon.minOrder) {
    return {
      valid: false,
      error: `Minimum order of ₹${coupon.minOrder} required for ${coupon.code}.`,
    };
  }

  if (coupon.requiresOrganic) {
    const hasOrganic = cartItems.some((item) => Boolean(item?.isOrganic));
    if (!hasOrganic) {
      return {
        valid: false,
        error: `Add at least 1 Organic fruit or vegetable to use ${coupon.code}.`,
      };
    }
  }

  return { valid: true, coupon, error: null };
}

/**
 * Resolve cart items against current market catalog pricing & availability.
 */
export function resolveCartItemsWithCatalog(cartItems = [], getProductById) {
  return cartItems.map((item) => {
    const liveItem = typeof getProductById === 'function' ? getProductById(item.id) : null;
    if (!liveItem) {
      return { ...item, availableInMarket: false };
    }
    const matchedVendor =
      item.supplierId && Array.isArray(liveItem.vendors)
        ? liveItem.vendors.find((v) => v.supplierId === item.supplierId)
        : null;
    return {
      ...liveItem,
      ...matchedVendor,
      quantity: item.quantity,
      availableInMarket: true,
    };
  });
}

/**
 * Compute authoritative checkout order breakdown from resolved cart items & applied coupon.
 */
export function calculateCheckoutSummary({ resolvedCartItems = [], appliedCouponCode = null } = {}) {
  let subtotal = 0;
  let totalQuantity = 0;
  let unavailableCount = 0;

  const lineItems = resolvedCartItems.map((item) => {
    const unitPrice = parsePriceValue(item.price);
    const qty = Number(item.quantity || 0);
    const lineTotal = unitPrice * qty;
    subtotal += lineTotal;
    totalQuantity += qty;
    if (item.availableInMarket === false) {
      unavailableCount += 1;
    }
    return {
      ...item,
      unitPrice,
      lineTotal,
    };
  });

  const baseDeliveryFee =
    subtotal === 0 || subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : STANDARD_DELIVERY_FEE;

  let couponResult = { valid: false, coupon: null, error: null };
  let deliveryFee = baseDeliveryFee;
  let couponDiscount = 0;

  if (appliedCouponCode) {
    couponResult = validateCouponCode(appliedCouponCode, {
      subtotal,
      cartItems: lineItems,
    });
    if (couponResult.valid && couponResult.coupon) {
      const c = couponResult.coupon;
      if (c.type === 'delivery') {
        couponDiscount = baseDeliveryFee;
        deliveryFee = baseDeliveryFee;
      } else if (c.type === 'flat') {
        couponDiscount = Math.min(c.value, subtotal);
      } else if (c.type === 'percent') {
        const rawPct = Math.round((subtotal * c.value) / 100);
        couponDiscount = Math.min(rawPct, c.maxDiscount || rawPct, subtotal);
      }
    }
  }

  const finalPayable = Math.max(0, subtotal + deliveryFee - couponDiscount);

  return {
    lineItems,
    totalQuantity,
    subtotal,
    deliveryFee,
    baseDeliveryFee,
    couponDiscount,
    appliedCoupon: couponResult.valid ? couponResult.coupon : null,
    couponValidationError: appliedCouponCode && !couponResult.valid ? couponResult.error : null,
    finalPayable,
    hasUnavailableItems: unavailableCount > 0,
    unavailableCount,
    freeDeliveryRemaining: Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal),
  };
}

const MARKET_HUB_COORDS = [
  { id: 'hyd', city: 'Hyderabad', state: 'TS', pinCode: '500033', lat: 17.385, lon: 78.4867 },
  { id: 'blr', city: 'Bengaluru', state: 'KA', pinCode: '560001', lat: 12.9716, lon: 77.5946 },
  { id: 'mum', city: 'Mumbai', state: 'MH', pinCode: '400703', lat: 19.076, lon: 72.8777 },
  { id: 'del', city: 'New Delhi', state: 'DL', pinCode: '110033', lat: 28.6139, lon: 77.209 },
  { id: 'chn', city: 'Chennai', state: 'TN', pinCode: '600107', lat: 13.0827, lon: 80.2707 },
];

function distanceKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function matchNearestMarketFromCoords(latitude, longitude) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  let best = null;
  for (const hub of MARKET_HUB_COORDS) {
    const km = distanceKm(lat, lon, hub.lat, hub.lon);
    if (!best || km < best.distanceKm) {
      best = { ...hub, distanceKm: Math.round(km * 10) / 10 };
    }
  }
  return best;
}

function getCurrentPositionAsync(geo, options) {
  return new Promise((resolve, reject) => {
    geo.getCurrentPosition(resolve, reject, options);
  });
}

export function isSecureOriginForGeolocation(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return true;
  const host = String(win.location?.hostname || '').toLowerCase();
  const isLocalhost = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  if (isLocalhost) return true;
  return win.isSecureContext !== false;
}

export function getBrowserLocationSettingsInstructions(
  userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : ''
) {
  const ua = String(userAgent || '');
  const isAndroidUa = /android/i.test(ua);
  const isEdgeUa = /\bEdg(?:A|iOS)?\//i.test(ua);

  if (isEdgeUa) {
    if (isAndroidUa) {
      return 'Microsoft Edge Android: Tap the lock icon in the address bar -> Permissions -> Location -> Allow (or Site settings -> Location, with device GPS enabled), then tap Retry Location.';
    }
    return 'Microsoft Edge: Open edge://settings/content/location in a new tab (or click the lock/tune icon in the address bar -> Permissions for this site -> Location -> Allow), remove this site from Block, and ensure Windows Location access is enabled. Then click Retry Location or enter your address manually.';
  }

  if (isAndroidUa) {
    return 'Chrome Android: Tap the lock or tune icon in the address bar -> Permissions -> Location -> Allow (also ensure device GPS is enabled), then tap Retry Location.';
  }
  return 'Chrome Desktop: Click the tune or lock icon on the left side of the address bar -> Site settings -> set Location to Allow -> reload if prompted, then click Retry Location.';
}

export const getChromeSiteSettingsInstructions = getBrowserLocationSettingsInstructions;

export async function queryBrowserGeolocationPermissionAsync(
  nav = typeof navigator !== 'undefined' ? navigator : null
) {
  if (!nav || !nav.permissions || typeof nav.permissions.query !== 'function') {
    return 'unsupported';
  }
  try {
    const status = await nav.permissions.query({ name: 'geolocation' });
    const state = status?.state;
    if (state === 'granted' || state === 'denied' || state === 'prompt') {
      return state;
    }
  } catch {
    // permissions.query({ name: 'geolocation' }) is unsupported in some WebViews/browsers
  }
  return 'unsupported';
}

function buildDeniedResult(customMessage, permissionState = 'denied') {
  return {
    ok: false,
    permissionDenied: true,
    permissionState,
    errorType: 'denied',
    error:
      customMessage ||
      'Location access is blocked in your browser settings. Enable permission or enter your delivery address manually.',
    instructions: getBrowserLocationSettingsInstructions(),
  };
}

/**
 * Detect current coordinates with explicit permission handling across Web and Android/iOS.
 * Handles denied/prompt/granted states, HTTPS/localhost secure contexts, timeouts, and missing coordinates safely.
 */
export async function detectCurrentLocationAsync({ onStatusChange } = {}) {
  const notifyStatus = (phase, message) => {
    if (typeof onStatusChange === 'function') {
      onStatusChange({ phase, message });
    }
  };

  if (Platform.OS === 'android') {
    notifyStatus('checking', 'Checking Android location permission...');
    const finePerm = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
    const coarsePerm = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION;

    let alreadyGranted = false;
    try {
      alreadyGranted =
        (await PermissionsAndroid.check(finePerm)) ||
        (coarsePerm ? await PermissionsAndroid.check(coarsePerm) : false);
    } catch {
      alreadyGranted = false;
    }

    if (!alreadyGranted) {
      notifyStatus('prompt', 'Requesting Android location permission...');
      const granted = await PermissionsAndroid.request(finePerm, {
        title: 'Fresh.in Location Permission',
        message: 'Allow Fresh.in to detect your delivery location for accurate address fill.',
        buttonPositive: 'Allow',
        buttonNegative: 'Deny',
      });
      if (granted === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
        return {
          ok: false,
          permissionDenied: true,
          neverAskAgain: true,
          permissionState: 'denied',
          errorType: 'denied',
          error:
            'Location permission is permanently denied in Android Settings. Enable Location for Fresh.in or enter your address manually.',
          instructions:
            'Open Android Settings -> Apps -> Fresh.in -> Permissions -> Location -> Allow, then tap Retry Location.',
        };
      }
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        return buildDeniedResult(
          'Location permission denied on Android. Enable permission or enter your delivery address manually.',
          'denied'
        );
      }
    }
  }

  if (Platform.OS === 'web' && !isSecureOriginForGeolocation()) {
    return {
      ok: false,
      permissionDenied: false,
      insecureContext: true,
      permissionState: 'insecure_context',
      errorType: 'insecure_context',
      error:
        'Browser location requires HTTPS or http://localhost. Current non-HTTPS page cannot access GPS — enter your delivery address manually.',
      instructions:
        'Open Fresh.in over HTTPS or http://localhost (Chrome blocks geolocation on plain HTTP LAN IP addresses), or use Manual Address Entry below.',
    };
  }

  const geo = typeof navigator !== 'undefined' ? navigator.geolocation : null;
  if (!geo || typeof geo.getCurrentPosition !== 'function') {
    return {
      ok: false,
      permissionDenied: false,
      permissionState: 'unsupported',
      errorType: 'unsupported',
      error: 'Geolocation is unavailable in this browser/device. Please enter your address manually.',
      instructions: 'Switch to Enter Location Manually below to complete your delivery address.',
    };
  }

  let webPermState = 'unsupported';
  if (Platform.OS === 'web') {
    notifyStatus('checking', 'Checking browser location permission...');
    webPermState = await queryBrowserGeolocationPermissionAsync();
    if (webPermState === 'denied') {
      return buildDeniedResult(
        'Location access is blocked in your browser settings. Enable permission or enter your delivery address manually.',
        'denied'
      );
    }
    if (webPermState === 'prompt') {
      notifyStatus('prompt', 'Allow location access in the browser permission prompt...');
    } else {
      notifyStatus('acquiring', 'Permission granted. Acquiring current coordinates...');
    }
  } else {
    notifyStatus('acquiring', 'Acquiring GPS coordinates...');
  }

  let pos = null;
  try {
    pos = await getCurrentPositionAsync(geo, {
      enableHighAccuracy: true,
      timeout: 7000,
      maximumAge: 15000,
    });
  } catch (err) {
    if (err && err.code === 1) {
      return buildDeniedResult(
        'Location access is blocked or denied in your browser. Enable permission or enter your delivery address manually.',
        'denied'
      );
    }
    notifyStatus('acquiring', 'High-accuracy GPS timed out. Retrying with network location...');
    try {
      pos = await getCurrentPositionAsync(geo, {
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 60000,
      });
    } catch (retryErr) {
      const denied = retryErr && retryErr.code === 1;
      if (denied) {
        return buildDeniedResult(
          'Location access is blocked or denied in your browser. Enable permission or enter your delivery address manually.',
          'denied'
        );
      }
      const isTimeout = retryErr && retryErr.code === 3;
      return {
        ok: false,
        permissionDenied: false,
        permissionState: webPermState,
        errorCode: retryErr?.code ?? null,
        errorType: isTimeout ? 'timeout' : 'unavailable',
        error: isTimeout
          ? 'Location request timed out before GPS coordinates were received. Tap Retry Location or enter your address manually.'
          : retryErr?.message ||
            'Unable to retrieve GPS coordinates right now. Tap Retry Location or enter manually.',
        instructions:
          'Check that device GPS/Location Services and Wi-Fi are turned on, then tap Retry Location.',
      };
    }
  }

  const rawLat = pos?.coords?.latitude;
  const rawLon = pos?.coords?.longitude;
  const latitude =
    rawLat === null || rawLat === undefined || rawLat === '' ? NaN : Number(rawLat);
  const longitude =
    rawLon === null || rawLon === undefined || rawLon === '' ? NaN : Number(rawLon);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return {
      ok: false,
      permissionDenied: false,
      permissionState: webPermState,
      errorType: 'invalid_coords',
      error:
        'Actual GPS coordinates were not received. Tap Retry Location or enter your delivery address manually.',
      instructions:
        'Ensure browser Location is set to Allow and device location is enabled, then tap Retry Location.',
    };
  }

  const nearestMarket = matchNearestMarketFromCoords(latitude, longitude);
  let streetArea = '';
  let city = '';
  let state = '';
  let pinCode = '';

  // Best-effort reverse geocode with short timeout; fallback cleanly to nearest Fresh.in hub if within 120km
  try {
    if (typeof fetch === 'function' && typeof AbortController !== 'undefined') {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2200);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
          latitude
        )}&lon=${encodeURIComponent(longitude)}`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        const addr = data?.address || {};
        streetArea = [addr.road, addr.suburb, addr.neighbourhood].filter(Boolean).join(', ');
        city = addr.city || addr.town || addr.village || addr.state_district || '';
        state = addr.state || '';
        pinCode = addr.postcode ? String(addr.postcode).replace(/\D/g, '').slice(0, 6) : '';
      }
    }
  } catch {
    // Offline or reverse-geocode timeout — actual GPS coordinates still succeeded
  }

  if (!city && nearestMarket && nearestMarket.distanceKm <= 120) {
    city = nearestMarket.city;
    state = state || nearestMarket.state;
    pinCode = pinCode || nearestMarket.pinCode;
  }

  return {
    ok: true,
    permissionDenied: false,
    permissionState: 'granted',
    coords: { latitude, longitude },
    nearestMarket,
    detectedAddress: {
      streetArea: streetArea || `GPS (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`,
      city,
      state,
      pinCode,
    },
  };
}
