/**
 * Fresh.in Centralized Payment Service (Backend Gateway Integration Readiness).
 *
 * Security & Architecture Boundaries:
 * - Backend team handles payment gateway APIs, gateway order creation, webhook verification, and settlements.
 * - Do NOT invent, hardcode, or guess backend payment endpoints or gateway credentials here.
 * - NEVER collect, log, or store Debit/Credit Card numbers, expiry dates, CVV, or PINs in app storage.
 * - NEVER mark an online payment successful on the client without verified backend confirmation.
 */

export const PAYMENT_STATES = {
  SELECTION: 'selection',
  PROCESSING: 'processing',
  SUCCESS: 'success',
  FAILED: 'failed',
  PENDING: 'pending',
};

export const PAYMENT_METHODS = {
  UPI: 'UPI',
  CARD: 'Card',
  COD: 'Cash on Delivery',
};

export const SUPPORTED_UPI_APPS = [
  {
    id: 'gpay',
    name: 'Google Pay',
    shortLabel: 'GPay',
    accentColor: '#1a73e8',
    tagline: 'Instant UPI App Intent / ID',
  },
  {
    id: 'phonepe',
    name: 'PhonePe',
    shortLabel: 'PhonePe',
    accentColor: '#5f259f',
    tagline: 'UPI Auto & One-Tap Pay',
  },
  {
    id: 'paytm',
    name: 'Paytm',
    shortLabel: 'Paytm',
    accentColor: '#00baf2',
    tagline: 'Paytm UPI / Wallet linked',
  },
];

export const PAYMENT_GATEWAY_CONFIG = {
  baseUrl: (process.env.EXPO_PUBLIC_PAYMENT_API_URL || '').trim(),
  // BACKEND INTEGRATION POINTS: Populate exact endpoint paths once shared by the backend team.
  endpoints: {
    createPaymentOrder: null,
    initiatePayment: null,
    verifyPayment: null,
    getPaymentStatus: null,
  },
  hostedCheckoutMode: 'PENDING_BACKEND_CONTRACT',
};

export function isPaymentEndpointConfigured(endpointKey, config = PAYMENT_GATEWAY_CONFIG) {
  const baseUrl = String(config?.baseUrl || '').trim();
  const endpointPath = config?.endpoints?.[endpointKey];
  return Boolean(
    baseUrl &&
      (baseUrl.startsWith('https://') || baseUrl.startsWith('http://')) &&
      typeof endpointPath === 'string' &&
      endpointPath.trim().length > 0
  );
}

export function buildPaymentUrl(endpointKey, config = PAYMENT_GATEWAY_CONFIG) {
  if (!isPaymentEndpointConfigured(endpointKey, config)) return null;
  const base = String(config.baseUrl).replace(/\/$/, '');
  const path = String(config.endpoints[endpointKey]).trim();
  return path.startsWith('/') ? `${base}${path}` : `${base}/${path}`;
}

export function isValidUpiId(upiId) {
  const clean = String(upiId || '').trim();
  if (!clean) return false;
  return /^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/.test(clean);
}

export function validatePaymentInitiationInput({
  paymentMethod,
  upiApp,
  upiId,
  amount,
  items,
  address,
}) {
  const errors = {};
  const allowedMethods = [PAYMENT_METHODS.UPI, PAYMENT_METHODS.CARD, PAYMENT_METHODS.COD];
  if (!allowedMethods.includes(paymentMethod)) {
    errors.paymentMethod = 'Select a valid payment method.';
  }

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    errors.amount = 'A valid payable amount greater than ₹0 is required.';
  }

  if (!Array.isArray(items) || items.length === 0) {
    errors.items = 'Order summary items cannot be empty.';
  }

  if (!address || !address.fullName || !address.mobileNumber || !address.pinCode) {
    errors.address = 'Verified delivery address is required before payment.';
  }

  if (paymentMethod === PAYMENT_METHODS.UPI) {
    const cleanUpi = String(upiId || '').trim();
    const hasAppSelection = SUPPORTED_UPI_APPS.some((app) => app.id === upiApp);
    if (cleanUpi && !isValidUpiId(cleanUpi)) {
      errors.upiId = 'Enter a valid UPI ID (for example: name@oksbi).';
    } else if (!cleanUpi && !hasAppSelection) {
      errors.upiApp = 'Choose Google Pay, PhonePe, Paytm, or enter a valid UPI ID.';
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

function buildPendingIntegrationResult(actionName, extra = {}) {
  return {
    ok: false,
    verified: false,
    state: PAYMENT_STATES.PENDING,
    pendingBackendIntegration: true,
    error: `Payment gateway "${actionName}" endpoint is pending backend team integration. No payment was processed or charged.`,
    ...extra,
  };
}

export function createPaymentService({
  config = PAYMENT_GATEWAY_CONFIG,
  fetchImpl = typeof fetch === 'function' ? fetch : null,
} = {}) {
  async function invokeConfiguredEndpoint(endpointKey, actionLabel, { method = 'POST', body = null, query = null, headers = {} } = {}) {
    if (!isPaymentEndpointConfigured(endpointKey, config)) {
      return buildPendingIntegrationResult(actionLabel, {
        endpointConfigured: false,
      });
    }

    if (typeof fetchImpl !== 'function') {
      return {
        ok: false,
        verified: false,
        state: PAYMENT_STATES.FAILED,
        error: 'Network client is unavailable to reach the payment gateway.',
      };
    }

    let url = buildPaymentUrl(endpointKey, config);
    if (query && typeof query === 'object') {
      const params = new URLSearchParams();
      Object.entries(query).forEach(([k, v]) => {
        if (v !== undefined && v !== null && String(v) !== '') {
          params.append(k, String(v));
        }
      });
      const qs = params.toString();
      if (qs) {
        url += (url.includes('?') ? '&' : '?') + qs;
      }
    }

    try {
      const response = await fetchImpl(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        ...(body !== null && method !== 'GET' ? { body: JSON.stringify(body) } : {}),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        return {
          ok: false,
          verified: false,
          state: PAYMENT_STATES.FAILED,
          httpStatus: response.status,
          error: payload.error || payload.message || `Payment request failed (HTTP ${response.status}).`,
          data: payload.data || payload,
        };
      }

      const data = payload.data || payload;
      const normalizedStatus = String(data?.status || payload?.status || '').toLowerCase();
      const verified = Boolean(data?.verified === true || payload?.verified === true);

      if (normalizedStatus === 'failed' || normalizedStatus === 'declined' || normalizedStatus === 'cancelled') {
        return {
          ok: false,
          verified: false,
          state: PAYMENT_STATES.FAILED,
          error: data?.failureReason || payload?.error || 'Payment failed at gateway.',
          data,
        };
      }

      if (verified || normalizedStatus === 'paid' || normalizedStatus === 'captured' || normalizedStatus === 'success') {
        return {
          ok: true,
          verified: Boolean(verified || normalizedStatus === 'paid' || normalizedStatus === 'captured'),
          state: Boolean(verified || normalizedStatus === 'paid' || normalizedStatus === 'captured')
            ? PAYMENT_STATES.SUCCESS
            : PAYMENT_STATES.PENDING,
          data,
        };
      }

      return {
        ok: true,
        verified: false,
        state: PAYMENT_STATES.PENDING,
        data,
      };
    } catch (err) {
      return {
        ok: false,
        verified: false,
        state: PAYMENT_STATES.FAILED,
        error: err?.message || 'Network error while communicating with payment gateway.',
      };
    }
  }

  return {
    getConfig: () => config,

    isGatewayReady: (actionKey = 'createPaymentOrder') =>
      isPaymentEndpointConfigured(actionKey, config),

    /**
     * BACKEND INTEGRATION POINT: Create Payment Order
     * Calls the backend payment order creation API when configured.
     */
    createPaymentOrder: async ({
      marketId,
      address,
      items,
      subtotal,
      deliveryFee,
      couponCode = null,
      couponDiscount = 0,
      amount,
      currency = 'INR',
      paymentMethod,
      headers = {},
    } = {}) => {
      const check = validatePaymentInitiationInput({
        paymentMethod,
        upiApp: paymentMethod === PAYMENT_METHODS.UPI ? SUPPORTED_UPI_APPS[0].id : null,
        upiId: null,
        amount,
        items,
        address,
      });

      if (!check.isValid) {
        return {
          ok: false,
          verified: false,
          state: PAYMENT_STATES.FAILED,
          validationErrors: check.errors,
          error: Object.values(check.errors)[0] || 'Invalid payment order details.',
        };
      }

      return invokeConfiguredEndpoint('createPaymentOrder', 'createPaymentOrder', {
        method: 'POST',
        headers,
        body: {
          marketId,
          address,
          items,
          subtotal,
          deliveryFee,
          couponCode,
          couponDiscount,
          amount,
          currency,
          paymentMethod,
        },
      });
    },

    /**
     * BACKEND INTEGRATION POINT: Initiate Payment
     * Prepares UPI SDK intent or secure hosted gateway Card checkout session.
     * Note: Card numbers and CVV are NEVER sent through or stored by this client.
     */
    initiatePayment: async ({
      paymentOrderId,
      paymentMethod,
      upiApp = null,
      upiId = '',
      amount,
      returnUrl = null,
      headers = {},
    } = {}) => {
      if (paymentMethod === PAYMENT_METHODS.UPI) {
        const cleanUpi = String(upiId || '').trim();
        if (cleanUpi && !isValidUpiId(cleanUpi)) {
          return {
            ok: false,
            verified: false,
            state: PAYMENT_STATES.FAILED,
            error: 'Enter a valid UPI ID (for example: name@oksbi).',
          };
        }
      }

      return invokeConfiguredEndpoint('initiatePayment', 'initiatePayment', {
        method: 'POST',
        headers,
        body: {
          paymentOrderId,
          paymentMethod,
          ...(paymentMethod === PAYMENT_METHODS.UPI
            ? { upiApp: upiApp || null, upiId: String(upiId || '').trim() || null }
            : {}),
          ...(paymentMethod === PAYMENT_METHODS.CARD ? { checkoutMode: 'hosted_gateway', returnUrl } : {}),
          amount,
        },
      });
    },

    /**
     * BACKEND INTEGRATION POINT: Verify Payment
     * Never mark a transaction successful until the backend verification API confirms `verified: true`.
     */
    verifyPayment: async ({
      paymentOrderId,
      gatewayPaymentId,
      gatewaySignature,
      headers = {},
    } = {}) => {
      if (!isPaymentEndpointConfigured('verifyPayment', config)) {
        return buildPendingIntegrationResult('verifyPayment');
      }
      if (!paymentOrderId) {
        return {
          ok: false,
          verified: false,
          state: PAYMENT_STATES.FAILED,
          error: 'Payment order reference is missing for verification.',
        };
      }
      return invokeConfiguredEndpoint('verifyPayment', 'verifyPayment', {
        method: 'POST',
        headers,
        body: {
          paymentOrderId,
          gatewayPaymentId,
          gatewaySignature,
        },
      });
    },

    /**
     * BACKEND INTEGRATION POINT: Get Payment Status
     * Polls backend webhook/gateway settlement status for pending transactions.
     */
    getPaymentStatus: async ({ paymentOrderId, headers = {} } = {}) => {
      if (!isPaymentEndpointConfigured('getPaymentStatus', config)) {
        return buildPendingIntegrationResult('getPaymentStatus', {
          paymentOrderId: paymentOrderId || null,
        });
      }
      if (!paymentOrderId) {
        return {
          ok: false,
          verified: false,
          state: PAYMENT_STATES.PENDING,
          error: 'Payment reference ID is required to check status.',
        };
      }
      return invokeConfiguredEndpoint('getPaymentStatus', 'getPaymentStatus', {
        method: 'GET',
        headers,
        query: { paymentOrderId },
      });
    },
  };
}

export const paymentService = createPaymentService();
export const createPaymentOrder = (...args) => paymentService.createPaymentOrder(...args);
export const initiatePayment = (...args) => paymentService.initiatePayment(...args);
export const verifyPayment = (...args) => paymentService.verifyPayment(...args);
export const getPaymentStatus = (...args) => paymentService.getPaymentStatus(...args);

export default paymentService;
