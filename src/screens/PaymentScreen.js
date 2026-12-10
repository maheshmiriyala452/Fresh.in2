import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useCart } from '../context/CartContext';
import { useUserProfile } from '../context/UserProfileContext';
import { useTheme } from '../context/ThemeContext';
import {
  PAYMENT_STATES,
  PAYMENT_METHODS,
  SUPPORTED_UPI_APPS,
  paymentService,
  validatePaymentInitiationInput,
} from '../services/paymentService';

function normalizeInitialMethod(preferred) {
  if (
    preferred === PAYMENT_METHODS.UPI ||
    preferred === PAYMENT_METHODS.CARD ||
    preferred === PAYMENT_METHODS.COD
  ) {
    return preferred;
  }
  return PAYMENT_METHODS.UPI;
}

export default function PaymentScreen({
  checkoutData,
  onBackToCheckout,
  onOrderConfirmed,
  onContinueShopping,
  onNotify,
  paymentClient = paymentService,
}) {
  const { width: windowWidth } = useWindowDimensions();
  const isWideLayout = windowWidth >= 780;
  const { colors, isDark } = useTheme();
  const { clearCart } = useCart();
  const { profile, addresses, saveAddress, recordPreparedOrder } = useUserProfile();

  const [confirmedSnapshot, setConfirmedSnapshot] = useState(null);
  const activeSummary = confirmedSnapshot || checkoutData || null;

  const [selectedMethod, setSelectedMethod] = useState(() =>
    normalizeInitialMethod(profile?.preferredPaymentMethod)
  );
  const [selectedUpiApp, setSelectedUpiApp] = useState(SUPPORTED_UPI_APPS[0].id);
  const [upiId, setUpiId] = useState(() => String(profile?.upiId || ''));
  const [upiError, setUpiError] = useState('');

  const [paymentState, setPaymentState] = useState(PAYMENT_STATES.SELECTION);
  const [processingMessage, setProcessingMessage] = useState('Securing checkout session...');
  const [paymentFeedback, setPaymentFeedback] = useState(null);
  const [checkingStatus, setCheckingStatus] = useState(false);

  const lineItems = useMemo(
    () => (Array.isArray(activeSummary?.lineItems) ? activeSummary.lineItems : []),
    [activeSummary]
  );

  const totalUnits = useMemo(
    () => lineItems.reduce((sum, item) => sum + Number(item?.quantity || 0), 0),
    [lineItems]
  );

  const subtotalAmount = Number(activeSummary?.subtotal || 0);
  const deliveryCharges = Number(activeSummary?.deliveryFee || 0);
  const couponDiscount = Number(activeSummary?.couponDiscount || 0);
  const finalPayable = Number(activeSummary?.finalPayable || 0);
  const couponCode = activeSummary?.couponCode || null;
  const deliveryAddress = activeSummary?.address || null;
  const marketLabel = activeSummary?.marketLabel || 'Fresh.in Market';

  const gatewayReady = paymentClient.isGatewayReady('createPaymentOrder');

  const finalizeVerifiedOrder = async ({
    method,
    paymentOrderId = null,
    transactionId = null,
  }) => {
    if (!activeSummary || !deliveryAddress) return;

    await saveAddress({
      ...deliveryAddress,
      label: deliveryAddress.label || 'Delivery',
      isDefault: addresses.length === 0,
    });

    const createdOrder = await recordPreparedOrder({
      marketId: activeSummary.marketId,
      address: deliveryAddress,
      items: lineItems.map((i) => ({
        id: i.id,
        name: i.name || i.title,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        lineTotal: i.lineTotal,
        unit: i.unit,
        supplier: i.supplier,
      })),
      subtotal: subtotalAmount,
      deliveryFee: deliveryCharges,
      couponCode,
      couponDiscount,
      totalPayable: finalPayable,
      paymentMethod: method,
      paymentOrderId,
      transactionId,
    });

    const snapshot = {
      ...activeSummary,
      confirmedOrder: createdOrder,
      confirmedMethod: method,
      paymentOrderId,
      transactionId,
    };

    setConfirmedSnapshot(snapshot);
    clearCart();
    setPaymentFeedback({
      paymentOrderId,
      transactionId,
      orderId: createdOrder?.id || null,
      method,
    });
    setPaymentState(PAYMENT_STATES.SUCCESS);

    if (onNotify) {
      onNotify(
        method === PAYMENT_METHODS.COD
          ? 'Cash on Delivery order confirmed'
          : 'Payment confirmed & order placed'
      );
    }
  };

  const executePaymentAttempt = async (overrideMethod = selectedMethod) => {
    if (!activeSummary || lineItems.length === 0) return;

    const method = overrideMethod;
    setSelectedMethod(method);
    setUpiError('');

    const validation = validatePaymentInitiationInput({
      paymentMethod: method,
      upiApp: selectedUpiApp,
      upiId,
      amount: finalPayable,
      items: lineItems,
      address: deliveryAddress,
    });

    if (!validation.isValid) {
      if (validation.errors.upiId) setUpiError(validation.errors.upiId);
      setPaymentFeedback({
        error: Object.values(validation.errors)[0] || 'Please verify payment details.',
      });
      if (validation.errors.upiId || validation.errors.upiApp) {
        setPaymentState(PAYMENT_STATES.SELECTION);
      } else {
        setPaymentState(PAYMENT_STATES.FAILED);
      }
      return;
    }

    setPaymentState(PAYMENT_STATES.PROCESSING);

    if (method === PAYMENT_METHODS.COD) {
      if (!activeSummary?.backendConnected && !gatewayReady) {
        setPaymentFeedback({
          message:
            'Cash on Delivery order placement requires the backend order API to be connected. Your frontend selection is valid and no simulated order has been placed.',
          pendingBackendIntegration: true,
        });
        setPaymentState(PAYMENT_STATES.PENDING);
        if (onNotify) onNotify('Order placement requires backend integration');
        return;
      }

      setProcessingMessage('Confirming Cash on Delivery order with Fresh.in...');
      try {
        await finalizeVerifiedOrder({ method: PAYMENT_METHODS.COD });
      } catch (err) {
        setPaymentFeedback({
          error: err?.message || 'Unable to confirm Cash on Delivery order right now.',
        });
        setPaymentState(PAYMENT_STATES.FAILED);
        if (onNotify) onNotify('Order confirmation failed');
      }
      return;
    }

    // Online payment methods (UPI / Card): requires confirmed backend gateway integration.
    setProcessingMessage(
      method === PAYMENT_METHODS.UPI
        ? 'Creating gateway payment order for UPI...'
        : 'Creating secure gateway-hosted Card session...'
    );

    const createRes = await paymentClient.createPaymentOrder({
      marketId: activeSummary.marketId,
      address: deliveryAddress,
      items: lineItems.map((i) => ({
        id: i.id,
        name: i.name || i.title,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        lineTotal: i.lineTotal,
      })),
      subtotal: subtotalAmount,
      deliveryFee: deliveryCharges,
      couponCode,
      couponDiscount,
      amount: finalPayable,
      currency: 'INR',
      paymentMethod: method,
    });

    if (!createRes.ok) {
      if (createRes.state === PAYMENT_STATES.FAILED) {
        setPaymentFeedback({
          error: createRes.error || 'Could not create payment order.',
        });
        setPaymentState(PAYMENT_STATES.FAILED);
        if (onNotify) onNotify('Payment initiation failed');
      } else {
        setPaymentFeedback({
          message:
            createRes.error ||
            'Online payment gateway integration is pending backend team API setup. No payment has been charged.',
          pendingBackendIntegration: Boolean(createRes.pendingBackendIntegration),
          paymentOrderId: createRes.data?.paymentOrderId || null,
        });
        setPaymentState(PAYMENT_STATES.PENDING);
        if (onNotify) onNotify('Payment pending gateway integration');
      }
      return;
    }

    const paymentOrderId = createRes.data?.paymentOrderId || createRes.data?.id || null;
    setProcessingMessage(
      method === PAYMENT_METHODS.UPI
        ? `Initiating ${SUPPORTED_UPI_APPS.find((a) => a.id === selectedUpiApp)?.name || 'UPI'} gateway request...`
        : 'Opening secure gateway-hosted card checkout...'
    );

    const initRes = await paymentClient.initiatePayment({
      paymentOrderId,
      paymentMethod: method,
      upiApp: selectedUpiApp,
      upiId: String(upiId || '').trim(),
      amount: finalPayable,
    });

    if (!initRes.ok) {
      setPaymentFeedback({
        error: initRes.error,
        message: initRes.error,
        pendingBackendIntegration: Boolean(initRes.pendingBackendIntegration),
        paymentOrderId,
      });
      setPaymentState(
        initRes.state === PAYMENT_STATES.FAILED ? PAYMENT_STATES.FAILED : PAYMENT_STATES.PENDING
      );
      return;
    }

    setProcessingMessage('Verifying transaction status with backend...');
    const verifyRes = await paymentClient.verifyPayment({
      paymentOrderId,
      gatewayPaymentId: initRes.data?.gatewayPaymentId || null,
      gatewaySignature: initRes.data?.gatewaySignature || null,
    });

    if (verifyRes.ok && verifyRes.verified === true) {
      try {
        await finalizeVerifiedOrder({
          method,
          paymentOrderId,
          transactionId: verifyRes.data?.transactionId || initRes.data?.gatewayPaymentId || null,
        });
      } catch (err) {
        setPaymentFeedback({
          error: err?.message || 'Payment verified, but saving Fresh.in order failed.',
          paymentOrderId,
        });
        setPaymentState(PAYMENT_STATES.FAILED);
      }
      return;
    }

    if (verifyRes.state === PAYMENT_STATES.FAILED) {
      setPaymentFeedback({
        error: verifyRes.error || 'Payment verification failed at the gateway.',
        paymentOrderId,
      });
      setPaymentState(PAYMENT_STATES.FAILED);
      if (onNotify) onNotify('Payment failed');
      return;
    }

    setPaymentFeedback({
      message:
        verifyRes.error ||
        verifyRes.data?.message ||
        'Awaiting transaction confirmation from payment gateway.',
      pendingBackendIntegration: Boolean(verifyRes.pendingBackendIntegration),
      paymentOrderId,
    });
    setPaymentState(PAYMENT_STATES.PENDING);
  };

  const handleCheckPendingStatus = async () => {
    setCheckingStatus(true);
    try {
      const statusRes = await paymentClient.getPaymentStatus({
        paymentOrderId: paymentFeedback?.paymentOrderId || null,
      });

      if (statusRes.ok && statusRes.verified === true) {
        await finalizeVerifiedOrder({
          method: selectedMethod,
          paymentOrderId: paymentFeedback?.paymentOrderId || statusRes.data?.paymentOrderId || null,
          transactionId: statusRes.data?.transactionId || null,
        });
        return;
      }

      if (statusRes.state === PAYMENT_STATES.FAILED) {
        setPaymentFeedback({
          error: statusRes.error || 'Gateway reported that this payment was declined or expired.',
          paymentOrderId: paymentFeedback?.paymentOrderId || null,
        });
        setPaymentState(PAYMENT_STATES.FAILED);
        return;
      }

      setPaymentFeedback({
        message:
          statusRes.error ||
          statusRes.data?.message ||
          'Transaction is still pending gateway settlement.',
        pendingBackendIntegration: Boolean(statusRes.pendingBackendIntegration),
        paymentOrderId: paymentFeedback?.paymentOrderId || statusRes.data?.paymentOrderId || null,
      });
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleSwitchMethodSelection = () => {
    setPaymentFeedback(null);
    setPaymentState(PAYMENT_STATES.SELECTION);
  };

  const handleRetryPayment = () => {
    executePaymentAttempt(selectedMethod);
  };

  if (!activeSummary || lineItems.length === 0) {
    return (
      <View style={[styles.emptyContainer, { backgroundColor: colors.background }]}>
        <View style={[styles.emptyIconCircle, { backgroundColor: colors.brandTint }]}>
          <Ionicons name="shield-checkmark-outline" size={40} color={colors.primaryMedium} />
        </View>
        <Text style={[styles.emptyTitle, { color: colors.textHeading }]}>
          No Active Checkout Order
        </Text>
        <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
          Complete your delivery address and review cart items in Checkout before choosing a payment
          method.
        </Text>
        <View style={styles.emptyActionsRow}>
          {onBackToCheckout && (
            <TouchableOpacity
              style={[styles.primaryPillBtn, { backgroundColor: '#1c5228' }]}
              onPress={onBackToCheckout}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryPillBtnText}>Go to Checkout</Text>
            </TouchableOpacity>
          )}
          {onContinueShopping && (
            <TouchableOpacity
              style={[
                styles.secondaryPillBtn,
                { backgroundColor: colors.brandTint, borderColor: colors.border },
              ]}
              onPress={onContinueShopping}
              activeOpacity={0.85}
            >
              <Text style={[styles.secondaryPillBtnText, { color: colors.primaryMedium }]}>
                Explore Produce
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  const renderOrderSummaryCard = () => (
    <View style={[styles.cardSection, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
      <View style={styles.sectionHeaderRow}>
        <View style={[styles.sectionIconBadge, { backgroundColor: colors.brandTint }]}>
          <Ionicons name="receipt-outline" size={17} color={colors.primaryMedium} />
        </View>
        <View style={styles.sectionHeaderTextCol}>
          <Text style={[styles.sectionTitle, { color: colors.textHeading }]}>
            Order Summary ({totalUnits} {totalUnits === 1 ? 'unit' : 'units'})
          </Text>
          <Text style={[styles.sectionSubText, { color: colors.textMuted }]}>
            {marketLabel} • Actual checkout totals
          </Text>
        </View>
      </View>

      {deliveryAddress && (
        <View
          style={[
            styles.addressSummaryBox,
            { backgroundColor: isDark ? '#16281b' : '#f4faf1', borderColor: colors.border },
          ]}
        >
          <View style={styles.addressHeaderRow}>
            <Ionicons name="location-sharp" size={15} color={colors.primaryMedium} />
            <Text style={[styles.addressLabel, { color: colors.textHeading }]}>
              Delivering to {deliveryAddress.fullName}
            </Text>
          </View>
          <Text style={[styles.addressText, { color: colors.textSecondary }]}>
            {deliveryAddress.houseNo}, {deliveryAddress.streetArea}, {deliveryAddress.city},{' '}
            {deliveryAddress.state} - {deliveryAddress.pinCode} • {deliveryAddress.mobileNumber}
          </Text>
        </View>
      )}

      {/* Actual Line Items */}
      <View style={styles.itemsListBlock}>
        {lineItems.map((item) => (
          <View key={item.id} style={[styles.itemRow, { borderBottomColor: colors.divider }]}>
            <View style={styles.itemLeftCol}>
              <Text style={[styles.itemName, { color: colors.textPrimary }]} numberOfLines={1}>
                {item.name || item.title}
              </Text>
              <Text style={[styles.itemQtyMeta, { color: colors.textSecondary }]}>
                Qty: {item.quantity} × ₹{item.unitPrice} {item.unit ? `(${item.unit})` : ''}
              </Text>
            </View>
            <Text style={[styles.itemLineTotal, { color: colors.textHeading }]}>
              ₹{item.lineTotal}
            </Text>
          </View>
        ))}
      </View>

      {/* Financial Totals */}
      <View style={styles.totalsBlock}>
        <View style={styles.calcRow}>
          <Text style={[styles.calcLabel, { color: colors.textSecondary }]}>Item Subtotal</Text>
          <Text style={[styles.calcValue, { color: colors.textPrimary }]}>₹{subtotalAmount}</Text>
        </View>

        <View style={styles.calcRow}>
          <Text style={[styles.calcLabel, { color: colors.textSecondary }]}>Delivery Charges</Text>
          <Text
            style={[
              styles.calcValue,
              { color: deliveryCharges === 0 ? colors.successText : colors.textPrimary },
            ]}
          >
            {deliveryCharges === 0 ? 'FREE' : `₹${deliveryCharges}`}
          </Text>
        </View>

        {couponDiscount > 0 && (
          <View style={styles.calcRow}>
            <Text style={[styles.discountLabel, { color: colors.successText }]}>
              Coupon Discount{couponCode ? ` (${couponCode})` : ''}
            </Text>
            <Text style={[styles.discountValue, { color: colors.successText }]}>
              -₹{couponDiscount}
            </Text>
          </View>
        )}

        <View style={[styles.payableRow, { borderTopColor: colors.divider }]}>
          <Text style={[styles.payableLabel, { color: colors.textHeading }]}>
            Final Payable Amount
          </Text>
          <Text style={[styles.payableValue, { color: colors.textHeading }]}>
            ₹{finalPayable}
          </Text>
        </View>
      </View>
    </View>
  );

  const renderPaymentSelectionCard = () => (
    <View style={styles.leftStack}>
      {/* Hero Banner */}
      <View style={[styles.heroPaymentBanner, { backgroundColor: '#0d3c0e' }]}>
        <View style={styles.heroBannerTop}>
          <View style={styles.heroLimePill}>
            <Ionicons name="lock-closed" size={12} color="#0d3c0e" style={{ marginRight: 5 }} />
            <Text style={styles.heroLimePillText}>SECURE FRESH.IN CHECKOUT</Text>
          </View>
          <Text style={styles.heroAmountTag}>₹{finalPayable}</Text>
        </View>
        <Text style={styles.heroHeading}>Choose Payment Method</Text>
        <Text style={styles.heroSubtext}>
          Pay conveniently with UPI, secure gateway-hosted Card checkout, or Cash on Delivery.
        </Text>
      </View>

      {/* Option A: UPI */}
      <TouchableOpacity
        style={[
          styles.methodCard,
          {
            backgroundColor: colors.cardBg,
            borderColor:
              selectedMethod === PAYMENT_METHODS.UPI ? '#1c5228' : colors.cardBorder,
          },
          selectedMethod === PAYMENT_METHODS.UPI && styles.methodCardActive,
        ]}
        onPress={() => {
          setSelectedMethod(PAYMENT_METHODS.UPI);
          setUpiError('');
        }}
        activeOpacity={0.9}
        accessibilityLabel="Select UPI Payment Option"
      >
        <View style={styles.methodHeaderRow}>
          <View style={styles.methodTitleWrap}>
            <View
              style={[
                styles.methodIconCircle,
                {
                  backgroundColor:
                    selectedMethod === PAYMENT_METHODS.UPI ? '#d2fb64' : colors.brandTint,
                },
              ]}
            >
              <Ionicons
                name="phone-portrait-outline"
                size={20}
                color={selectedMethod === PAYMENT_METHODS.UPI ? '#0d3c0e' : colors.primaryMedium}
              />
            </View>
            <View style={styles.methodCopy}>
              <View style={styles.methodTitleLine}>
                <Text style={[styles.methodTitle, { color: colors.textHeading }]}>
                  UPI Instant Pay
                </Text>
                <View style={styles.recommendedBadge}>
                  <Text style={styles.recommendedBadgeText}>FASTEST</Text>
                </View>
              </View>
              <Text style={[styles.methodDesc, { color: colors.textSecondary }]}>
                Google Pay, PhonePe, Paytm or any UPI ID
              </Text>
            </View>
          </View>
          <View
            style={[
              styles.radioOuter,
              {
                borderColor:
                  selectedMethod === PAYMENT_METHODS.UPI ? '#1c5228' : colors.border,
              },
            ]}
          >
            {selectedMethod === PAYMENT_METHODS.UPI && <View style={styles.radioInner} />}
          </View>
        </View>

        {selectedMethod === PAYMENT_METHODS.UPI && (
          <View style={[styles.methodExpandedBody, { borderTopColor: colors.divider }]}>
            <Text style={[styles.fieldSubTitle, { color: colors.textSecondary }]}>
              {Platform.OS === 'web'
                ? 'Select UPI App (Gateway SDK / QR on Checkout)'
                : 'Select UPI App (Instant Intent Supported)'}
            </Text>

            <View style={styles.upiAppsGrid}>
              {SUPPORTED_UPI_APPS.map((app) => {
                const isSelectedApp = selectedUpiApp === app.id;
                return (
                  <TouchableOpacity
                    key={app.id}
                    style={[
                      styles.upiAppPill,
                      {
                        backgroundColor: isSelectedApp
                          ? isDark
                            ? '#193521'
                            : '#f0f7e6'
                          : colors.surfaceAlt,
                        borderColor: isSelectedApp ? '#1c5228' : colors.border,
                      },
                    ]}
                    onPress={() => setSelectedUpiApp(app.id)}
                    activeOpacity={0.8}
                    accessibilityLabel={`Select ${app.name}`}
                  >
                    <View style={[styles.upiAppDot, { backgroundColor: app.accentColor }]}>
                      <Text style={styles.upiAppDotText}>{app.shortLabel[0]}</Text>
                    </View>
                    <View style={styles.upiAppTextCol}>
                      <Text style={[styles.upiAppName, { color: colors.textHeading }]}>
                        {app.name}
                      </Text>
                      <Text style={[styles.upiAppTag, { color: colors.textMuted }]} numberOfLines={1}>
                        {app.tagline}
                      </Text>
                    </View>
                    {isSelectedApp && (
                      <Ionicons name="checkmark-circle" size={17} color="#1b7a22" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.upiInputBlock}>
              <Text style={[styles.fieldSubTitle, { color: colors.textSecondary }]}>
                Or Enter UPI ID (Optional)
              </Text>
              <TextInput
                style={[
                  styles.upiInput,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: upiError ? colors.dangerText : colors.border,
                    color: colors.textPrimary,
                  },
                ]}
                placeholder="e.g. ananya@oksbi or 9876543210@ybl"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                value={upiId}
                onChangeText={(text) => {
                  setUpiId(text);
                  if (upiError) setUpiError('');
                }}
              />
              {upiError ? (
                <Text style={[styles.inlineError, { color: colors.dangerText }]}>{upiError}</Text>
              ) : null}
            </View>

            <View
              style={[
                styles.sdkNoticeBox,
                { backgroundColor: colors.brandTint, borderColor: colors.border },
              ]}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={16}
                color={colors.primaryMedium}
                style={styles.noticeIcon}
              />
              <Text style={[styles.sdkNoticeText, { color: colors.textSecondary }]}>
                {gatewayReady
                  ? 'Connected to Fresh.in payment gateway. Your order will only confirm after verified gateway confirmation.'
                  : 'Gateway SDK Ready: Live UPI collection connects once the backend payment APIs are deployed. Clicking Pay will query payment order initialization honestly without simulating payment.'}
              </Text>
            </View>
          </View>
        )}
      </TouchableOpacity>

      {/* Option B: Debit / Credit Card (Hosted Gateway Only - Zero Card Storage) */}
      <TouchableOpacity
        style={[
          styles.methodCard,
          {
            backgroundColor: colors.cardBg,
            borderColor:
              selectedMethod === PAYMENT_METHODS.CARD ? '#1c5228' : colors.cardBorder,
          },
          selectedMethod === PAYMENT_METHODS.CARD && styles.methodCardActive,
        ]}
        onPress={() => {
          setSelectedMethod(PAYMENT_METHODS.CARD);
          setUpiError('');
        }}
        activeOpacity={0.9}
        accessibilityLabel="Select Debit or Credit Card Payment Option"
      >
        <View style={styles.methodHeaderRow}>
          <View style={styles.methodTitleWrap}>
            <View
              style={[
                styles.methodIconCircle,
                {
                  backgroundColor:
                    selectedMethod === PAYMENT_METHODS.CARD ? '#d2fb64' : colors.brandTint,
                },
              ]}
            >
              <Ionicons
                name="card-outline"
                size={20}
                color={selectedMethod === PAYMENT_METHODS.CARD ? '#0d3c0e' : colors.primaryMedium}
              />
            </View>
            <View style={styles.methodCopy}>
              <Text style={[styles.methodTitle, { color: colors.textHeading }]}>
                Debit / Credit Card
              </Text>
              <Text style={[styles.methodDesc, { color: colors.textSecondary }]}>
                Visa, Mastercard, RuPay • Secure hosted checkout
              </Text>
            </View>
          </View>
          <View
            style={[
              styles.radioOuter,
              {
                borderColor:
                  selectedMethod === PAYMENT_METHODS.CARD ? '#1c5228' : colors.border,
              },
            ]}
          >
            {selectedMethod === PAYMENT_METHODS.CARD && <View style={styles.radioInner} />}
          </View>
        </View>

        {selectedMethod === PAYMENT_METHODS.CARD && (
          <View style={[styles.methodExpandedBody, { borderTopColor: colors.divider }]}>
            <View
              style={[
                styles.hostedCheckoutCard,
                {
                  backgroundColor: isDark ? '#14261a' : '#f4faf1',
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.hostedHeaderRow}>
                <Ionicons name="lock-closed-outline" size={18} color={colors.primaryMedium} />
                <Text style={[styles.hostedTitle, { color: colors.textHeading }]}>
                  PCI-DSS Gateway Hosted Checkout
                </Text>
              </View>
              <Text style={[styles.hostedDesc, { color: colors.textSecondary }]}>
                You will be redirected to the authorized payment gateway&apos;s encrypted card page
                with 3D Secure / OTP verification when you proceed.
              </Text>
              <View style={styles.cardSecurityRow}>
                <Ionicons name="shield-outline" size={14} color={colors.primaryMedium} />
                <Text style={[styles.cardSecurityText, { color: colors.primaryMedium }]}>
                  Fresh.in never collects or stores your card number, expiry date, or CVV.
                </Text>
              </View>
            </View>
          </View>
        )}
      </TouchableOpacity>

      {/* Option C: Cash on Delivery */}
      <TouchableOpacity
        style={[
          styles.methodCard,
          {
            backgroundColor: colors.cardBg,
            borderColor:
              selectedMethod === PAYMENT_METHODS.COD ? '#1c5228' : colors.cardBorder,
          },
          selectedMethod === PAYMENT_METHODS.COD && styles.methodCardActive,
        ]}
        onPress={() => {
          setSelectedMethod(PAYMENT_METHODS.COD);
          setUpiError('');
        }}
        activeOpacity={0.9}
        accessibilityLabel="Select Cash on Delivery Option"
      >
        <View style={styles.methodHeaderRow}>
          <View style={styles.methodTitleWrap}>
            <View
              style={[
                styles.methodIconCircle,
                {
                  backgroundColor:
                    selectedMethod === PAYMENT_METHODS.COD ? '#d2fb64' : colors.brandTint,
                },
              ]}
            >
              <Ionicons
                name="cash-outline"
                size={20}
                color={selectedMethod === PAYMENT_METHODS.COD ? '#0d3c0e' : colors.primaryMedium}
              />
            </View>
            <View style={styles.methodCopy}>
              <Text style={[styles.methodTitle, { color: colors.textHeading }]}>
                Cash on Delivery
              </Text>
              <Text style={[styles.methodDesc, { color: colors.textSecondary }]}>
                Pay in cash or scan doorstep UPI QR when produce is delivered
              </Text>
            </View>
          </View>
          <View
            style={[
              styles.radioOuter,
              {
                borderColor:
                  selectedMethod === PAYMENT_METHODS.COD ? '#1c5228' : colors.border,
              },
            ]}
          >
            {selectedMethod === PAYMENT_METHODS.COD && <View style={styles.radioInner} />}
          </View>
        </View>

        {selectedMethod === PAYMENT_METHODS.COD && (
          <View style={[styles.methodExpandedBody, { borderTopColor: colors.divider }]}>
            <View
              style={[
                styles.sdkNoticeBox,
                activeSummary?.backendConnected || gatewayReady
                  ? { backgroundColor: colors.successBg, borderColor: colors.successBorder }
                  : { backgroundColor: colors.brandTint, borderColor: colors.border },
              ]}
            >
              <Ionicons
                name={
                  activeSummary?.backendConnected || gatewayReady
                    ? 'checkmark-circle-outline'
                    : 'information-circle-outline'
                }
                size={16}
                color={
                  activeSummary?.backendConnected || gatewayReady
                    ? colors.successText
                    : colors.primaryMedium
                }
                style={styles.noticeIcon}
              />
              <Text
                style={[
                  styles.sdkNoticeText,
                  {
                    color:
                      activeSummary?.backendConnected || gatewayReady
                        ? colors.successText
                        : colors.textSecondary,
                  },
                ]}
              >
                {activeSummary?.backendConnected || gatewayReady
                  ? `Available now: Confirms your Fresh.in order immediately in My Orders. Keep ₹${finalPayable} ready upon doorstep delivery.`
                  : `Frontend Selection Ready: Placing a Cash on Delivery order requires the backend Order API to confirm. Keep ₹${finalPayable} as your estimated payable.`}
              </Text>
            </View>
          </View>
        )}
      </TouchableOpacity>

      {/* Primary CTA Button */}
      <TouchableOpacity
        style={[styles.primaryPayCta, { backgroundColor: '#1b7a22' }]}
        onPress={() => executePaymentAttempt(selectedMethod)}
        activeOpacity={0.88}
        accessibilityLabel={
          selectedMethod === PAYMENT_METHODS.COD
            ? `Confirm COD Order ₹${finalPayable}`
            : `Proceed to Pay ₹${finalPayable}`
        }
      >
        <Text style={styles.primaryPayCtaText}>
          {selectedMethod === PAYMENT_METHODS.COD
            ? `Place COD Order • ₹${finalPayable}`
            : selectedMethod === PAYMENT_METHODS.CARD
              ? `Continue to Hosted Card Checkout • ₹${finalPayable}`
              : `Pay ₹${finalPayable} with UPI`}
        </Text>
        <Ionicons name="arrow-forward" size={18} color="#ffffff" style={{ marginLeft: 8 }} />
      </TouchableOpacity>
    </View>
  );

  const renderProcessingState = () => (
    <View style={[styles.stateCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
      <View style={[styles.stateIconCircle, { backgroundColor: colors.brandTint }]}>
        <ActivityIndicator size="large" color={colors.primaryMedium} />
      </View>
      <Text style={[styles.stateTitle, { color: colors.textHeading }]}>Processing Payment</Text>
      <Text style={[styles.stateBody, { color: colors.textSecondary }]}>
        {processingMessage}
      </Text>
      <View
        style={[
          styles.stateMetaPill,
          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.stateMetaText, { color: colors.textHeading }]}>
          {selectedMethod} • Amount: ₹{finalPayable}
        </Text>
      </View>
      <Text style={[styles.stateFootnote, { color: colors.textMuted }]}>
        Please do not close the app or press Back while this request finishes.
      </Text>
    </View>
  );

  const renderSuccessState = () => {
    const isCod = paymentFeedback?.method === PAYMENT_METHODS.COD;
    return (
      <View
        style={[
          styles.stateCard,
          { backgroundColor: colors.cardBg, borderColor: colors.successBorder },
        ]}
      >
        <View style={[styles.stateIconCircle, { backgroundColor: colors.successBg }]}>
          <Ionicons name="checkmark-circle" size={44} color={colors.successText} />
        </View>
        <View style={[styles.statusBadge, { backgroundColor: colors.successBg }]}>
          <Text style={[styles.statusBadgeText, { color: colors.successText }]}>
            {isCod ? 'COD ORDER CONFIRMED' : 'PAYMENT SUCCESSFUL'}
          </Text>
        </View>
        <Text style={[styles.stateTitle, { color: colors.textHeading }]}>
          {isCod ? 'Order Confirmed!' : 'Payment Verified & Order Placed'}
        </Text>
        <Text style={[styles.stateBody, { color: colors.textSecondary }]}>
          {isCod
            ? `Your Fresh.in order has been scheduled for doorstep delivery. Please pay ₹${finalPayable} upon delivery.`
            : `Your payment of ₹${finalPayable} has been verified by the gateway and your Fresh.in order is confirmed.`}
        </Text>

        <View
          style={[
            styles.receiptMetaBox,
            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
          ]}
        >
          {paymentFeedback?.orderId ? (
            <View style={styles.receiptRow}>
              <Text style={[styles.receiptKey, { color: colors.textMuted }]}>Order Reference</Text>
              <Text style={[styles.receiptVal, { color: colors.textHeading }]}>
                {paymentFeedback.orderId}
              </Text>
            </View>
          ) : null}
          {paymentFeedback?.transactionId ? (
            <View style={styles.receiptRow}>
              <Text style={[styles.receiptKey, { color: colors.textMuted }]}>Transaction ID</Text>
              <Text style={[styles.receiptVal, { color: colors.textHeading }]}>
                {paymentFeedback.transactionId}
              </Text>
            </View>
          ) : null}
          <View style={styles.receiptRow}>
            <Text style={[styles.receiptKey, { color: colors.textMuted }]}>Payment Method</Text>
            <Text style={[styles.receiptVal, { color: colors.textHeading }]}>
              {paymentFeedback?.method || selectedMethod}
            </Text>
          </View>
          <View style={styles.receiptRow}>
            <Text style={[styles.receiptKey, { color: colors.textMuted }]}>
              {isCod ? 'Payable at Doorstep' : 'Amount Paid'}
            </Text>
            <Text style={[styles.receiptVal, { color: colors.successText }]}>₹{finalPayable}</Text>
          </View>
        </View>

        <View style={styles.stateActionsCol}>
          {onOrderConfirmed && (
            <TouchableOpacity
              style={[styles.primaryPayCta, { backgroundColor: '#1b7a22' }]}
              onPress={onOrderConfirmed}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryPayCtaText}>Track in My Orders</Text>
              <Ionicons name="arrow-forward" size={18} color="#ffffff" style={{ marginLeft: 8 }} />
            </TouchableOpacity>
          )}
          {onContinueShopping && (
            <TouchableOpacity
              style={[
                styles.secondaryActionBtn,
                { backgroundColor: colors.brandTint, borderColor: colors.border },
              ]}
              onPress={onContinueShopping}
              activeOpacity={0.85}
            >
              <Text style={[styles.secondaryActionText, { color: colors.primaryMedium }]}>
                Continue Shopping
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  const renderPendingState = () => (
    <View
      style={[
        styles.stateCard,
        { backgroundColor: colors.cardBg, borderColor: colors.warningBorder },
      ]}
    >
      <View style={[styles.stateIconCircle, { backgroundColor: colors.warningBg }]}>
        <Ionicons name="time-outline" size={42} color={colors.warningText} />
      </View>
      <View style={[styles.statusBadge, { backgroundColor: colors.warningBg }]}>
        <Text style={[styles.statusBadgeText, { color: colors.warningText }]}>
          PAYMENT PENDING
        </Text>
      </View>
      <Text style={[styles.stateTitle, { color: colors.textHeading }]}>
        {paymentFeedback?.pendingBackendIntegration
          ? 'Gateway Integration Pending'
          : 'Awaiting Payment Confirmation'}
      </Text>
      <Text style={[styles.stateBody, { color: colors.textSecondary }]}>
        {paymentFeedback?.message ||
          'We are awaiting confirmation from the payment gateway. No amount has been confirmed as paid.'}
      </Text>

      {paymentFeedback?.paymentOrderId ? (
        <View
          style={[
            styles.stateMetaPill,
            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.stateMetaText, { color: colors.textHeading }]}>
            Gateway Ref: {paymentFeedback.paymentOrderId}
          </Text>
        </View>
      ) : null}

      <View style={styles.stateActionsCol}>
        <TouchableOpacity
          style={[styles.primaryPayCta, { backgroundColor: '#1b7a22' }]}
          onPress={handleCheckPendingStatus}
          disabled={checkingStatus}
          activeOpacity={0.85}
          accessibilityLabel="Check Payment Status"
        >
          {checkingStatus ? (
            <ActivityIndicator size="small" color="#ffffff" style={{ marginRight: 8 }} />
          ) : (
            <Ionicons name="sync-outline" size={17} color="#ffffff" style={{ marginRight: 8 }} />
          )}
          <Text style={styles.primaryPayCtaText}>
            {checkingStatus ? 'Checking Status...' : 'Check Payment Status'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.secondaryActionBtn,
            { backgroundColor: '#d2fb64', borderColor: '#b7e746' },
          ]}
          onPress={() => executePaymentAttempt(PAYMENT_METHODS.COD)}
          activeOpacity={0.85}
          accessibilityLabel="Switch to Cash on Delivery"
        >
          <Text style={[styles.secondaryActionText, { color: '#0d3c0e' }]}>
            Switch to Cash on Delivery • ₹{finalPayable}
          </Text>
        </TouchableOpacity>

        <View style={styles.twoBtnRow}>
          <TouchableOpacity
            style={[
              styles.halfSecondaryBtn,
              { backgroundColor: colors.brandTint, borderColor: colors.border },
            ]}
            onPress={handleRetryPayment}
            activeOpacity={0.8}
            accessibilityLabel="Retry Payment"
          >
            <Ionicons
              name="refresh-outline"
              size={15}
              color={colors.primaryMedium}
              style={{ marginRight: 5 }}
            />
            <Text style={[styles.halfSecondaryText, { color: colors.primaryMedium }]}>
              Retry Payment
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.halfSecondaryBtn,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            ]}
            onPress={handleSwitchMethodSelection}
            activeOpacity={0.8}
          >
            <Text style={[styles.halfSecondaryText, { color: colors.textHeading }]}>
              Change Method
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  const renderFailedState = () => (
    <View
      style={[
        styles.stateCard,
        { backgroundColor: colors.cardBg, borderColor: colors.dangerBorder },
      ]}
    >
      <View style={[styles.stateIconCircle, { backgroundColor: colors.dangerBg }]}>
        <Ionicons name="close-circle" size={44} color={colors.dangerText} />
      </View>
      <View style={[styles.statusBadge, { backgroundColor: colors.dangerBg }]}>
        <Text style={[styles.statusBadgeText, { color: colors.dangerText }]}>PAYMENT FAILED</Text>
      </View>
      <Text style={[styles.stateTitle, { color: colors.textHeading }]}>
        Payment Could Not Be Completed
      </Text>
      <Text style={[styles.stateBody, { color: colors.textSecondary }]}>
        {paymentFeedback?.error ||
          'The payment request was declined or could not reach the gateway. Your cart is safe.'}
      </Text>

      <View style={styles.stateActionsCol}>
        <TouchableOpacity
          style={[styles.primaryPayCta, { backgroundColor: '#1b7a22' }]}
          onPress={handleRetryPayment}
          activeOpacity={0.85}
          accessibilityLabel="Retry Payment"
        >
          <Ionicons name="refresh-outline" size={18} color="#ffffff" style={{ marginRight: 8 }} />
          <Text style={styles.primaryPayCtaText}>Retry Payment</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.secondaryActionBtn,
            { backgroundColor: colors.brandTint, borderColor: colors.border },
          ]}
          onPress={handleSwitchMethodSelection}
          activeOpacity={0.85}
        >
          <Text style={[styles.secondaryActionText, { color: colors.primaryMedium }]}>
            Choose Another Payment Method
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderActiveStatePanel = () => {
    switch (paymentState) {
      case PAYMENT_STATES.PROCESSING:
        return renderProcessingState();
      case PAYMENT_STATES.SUCCESS:
        return renderSuccessState();
      case PAYMENT_STATES.FAILED:
        return renderFailedState();
      case PAYMENT_STATES.PENDING:
        return renderPendingState();
      case PAYMENT_STATES.SELECTION:
      default:
        return renderPaymentSelectionCard();
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: isDark ? colors.background : '#f5fbf3' }]}>
      {/* Top Bar */}
      <View style={[styles.topBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        {paymentState !== PAYMENT_STATES.SUCCESS && paymentState !== PAYMENT_STATES.PROCESSING ? (
          <TouchableOpacity
            style={[styles.backBtn, { backgroundColor: colors.brandTint }]}
            onPress={onBackToCheckout}
            activeOpacity={0.75}
            accessibilityLabel="Back to Checkout"
          >
            <Ionicons name="arrow-back" size={18} color={colors.primaryMedium} />
            <Text style={[styles.backText, { color: colors.primaryMedium }]}>Checkout</Text>
          </TouchableOpacity>
        ) : (
          <View style={[styles.securePill, { backgroundColor: colors.brandTint }]}>
            <Ionicons name="shield-checkmark" size={14} color={colors.primaryMedium} />
            <Text style={[styles.securePillText, { color: colors.primaryMedium }]}>Verified</Text>
          </View>
        )}

        <Text style={[styles.screenTitle, { color: colors.textHeading }]}>Payment</Text>

        <View style={[styles.securePill, { backgroundColor: colors.brandTintStrong }]}>
          <Ionicons name="lock-closed" size={13} color={colors.primaryMedium} />
          <Text style={[styles.securePillText, { color: colors.primaryMedium }]}>256-Bit SSL</Text>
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
              <View style={styles.leftColumn}>{renderActiveStatePanel()}</View>
              <View style={styles.rightColumn}>{renderOrderSummaryCard()}</View>
            </View>
          ) : (
            <>
              {renderActiveStatePanel()}
              <View style={styles.mobileSpacer} />
              {renderOrderSummaryCard()}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  backText: {
    fontSize: 12.5,
    fontWeight: '700',
    marginLeft: 4,
  },
  screenTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  securePill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  securePillText: {
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 4,
  },
  scrollContent: {
    padding: 12,
    paddingBottom: 32,
  },
  scrollContentWide: {
    maxWidth: 1020,
    width: '100%',
    alignSelf: 'center',
    padding: 18,
  },
  wideColumns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  leftColumn: {
    flex: 1.3,
    marginRight: 16,
  },
  rightColumn: {
    flex: 1,
  },
  leftStack: {
    width: '100%',
  },
  mobileSpacer: {
    height: 12,
  },
  heroPaymentBanner: {
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#0d3c0e',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 3,
  },
  heroBannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  heroLimePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#d2fb64',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroLimePillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0d3c0e',
    letterSpacing: 0.5,
  },
  heroAmountTag: {
    fontSize: 18,
    fontWeight: '900',
    color: '#d2fb64',
  },
  heroHeading: {
    fontSize: 20,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 4,
  },
  heroSubtext: {
    fontSize: 12.5,
    color: '#cce7cf',
    lineHeight: 18,
  },
  methodCard: {
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  methodCardActive: {
    shadowOpacity: 0.08,
    elevation: 2,
  },
  methodHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  methodTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 10,
  },
  methodIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  methodCopy: {
    flex: 1,
  },
  methodTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  methodTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginRight: 8,
  },
  recommendedBadge: {
    backgroundColor: '#d2fb64',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  recommendedBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#0d3c0e',
  },
  methodDesc: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#1c5228',
  },
  methodExpandedBody: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  fieldSubTitle: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
  },
  upiAppsGrid: {
    gap: 8,
    marginBottom: 12,
  },
  upiAppPill: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1.2,
  },
  upiAppDot: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  upiAppDotText: {
    color: '#ffffff',
    fontWeight: '900',
    fontSize: 13,
  },
  upiAppTextCol: {
    flex: 1,
    paddingRight: 8,
  },
  upiAppName: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  upiAppTag: {
    fontSize: 11,
    marginTop: 1,
  },
  upiInputBlock: {
    marginBottom: 10,
  },
  upiInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
  },
  inlineError: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 4,
  },
  sdkNoticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  noticeIcon: {
    marginRight: 8,
    marginTop: 1,
  },
  sdkNoticeText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16.5,
  },
  hostedCheckoutCard: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  hostedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  hostedTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    marginLeft: 6,
  },
  hostedDesc: {
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 8,
  },
  cardSecurityRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardSecurityText: {
    fontSize: 11.5,
    fontWeight: '700',
    marginLeft: 5,
    flex: 1,
  },
  primaryPayCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 18,
    marginTop: 4,
    shadowColor: '#0d3c0e',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 3,
  },
  primaryPayCtaText: {
    color: '#ffffff',
    fontSize: 14.5,
    fontWeight: '800',
  },
  cardSection: {
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  sectionHeaderTextCol: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  sectionSubText: {
    fontSize: 11.5,
    marginTop: 1,
  },
  addressSummaryBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    marginBottom: 12,
  },
  addressHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 3,
  },
  addressLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    marginLeft: 4,
  },
  addressText: {
    fontSize: 11.5,
    lineHeight: 16.5,
  },
  itemsListBlock: {
    marginBottom: 10,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  itemLeftCol: {
    flex: 1,
    paddingRight: 10,
  },
  itemName: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  itemQtyMeta: {
    fontSize: 11.5,
    marginTop: 2,
  },
  itemLineTotal: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  totalsBlock: {
    paddingTop: 4,
  },
  calcRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  calcLabel: {
    fontSize: 13,
  },
  calcValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  discountLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  discountValue: {
    fontSize: 13,
    fontWeight: '800',
  },
  payableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    marginTop: 6,
    borderTopWidth: 1,
  },
  payableLabel: {
    fontSize: 15,
    fontWeight: '800',
  },
  payableValue: {
    fontSize: 19,
    fontWeight: '900',
  },
  stateCard: {
    borderRadius: 20,
    padding: 20,
    borderWidth: 1.5,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  stateIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 8,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  stateTitle: {
    fontSize: 19,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 6,
  },
  stateBody: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 14,
  },
  stateMetaPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
  },
  stateMetaText: {
    fontSize: 12,
    fontWeight: '700',
  },
  stateFootnote: {
    fontSize: 11.5,
    textAlign: 'center',
  },
  receiptMetaBox: {
    width: '100%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginBottom: 16,
    gap: 8,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  receiptKey: {
    fontSize: 12,
  },
  receiptVal: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  stateActionsCol: {
    width: '100%',
    gap: 10,
  },
  secondaryActionBtn: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  twoBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  halfSecondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halfSecondaryText: {
    fontSize: 13,
    fontWeight: '800',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  emptyIconCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 6,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 320,
    marginBottom: 18,
  },
  emptyActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryPillBtn: {
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  primaryPillBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },
  secondaryPillBtn: {
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderWidth: 1,
  },
  secondaryPillBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
});
