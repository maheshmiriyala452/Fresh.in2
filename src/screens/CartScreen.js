import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useCart, parsePriceValue } from '../context/CartContext';
import { useCatalog } from '../context/CatalogContext';
import { useTheme } from '../context/ThemeContext';
import ProduceVisualCard from '../components/cards/ProduceVisualCard';
import { resolveCartItemsWithCatalog } from '../services/checkoutService';

export default function CartScreen({ onContinueShopping, onProceedToCheckout, onNotify }) {
  const { colors, isDark } = useTheme();
  const {
    cartItems,
    totalItems,
    increaseQuantity,
    decreaseQuantity,
    removeFromCart,
    clearCart,
  } = useCart();
  const { selectedLocation, getProductById, catalogMeta } = useCatalog();

  const resolvedCartItems = resolveCartItemsWithCatalog(cartItems, getProductById);
  const hasUnavailableItems = resolvedCartItems.some((item) => !item.availableInMarket);

  const liveSubtotal = resolvedCartItems.reduce(
    (sum, item) => sum + parsePriceValue(item.price) * item.quantity,
    0
  );
  const liveSavings = resolvedCartItems.reduce((sum, item) => {
    const curr = parsePriceValue(item.price);
    const orig = parsePriceValue(item.originalPrice);
    if (orig > curr) return sum + (orig - curr) * item.quantity;
    return sum;
  }, 0);

  if (cartItems.length === 0) {
    return (
      <View style={[styles.emptyContainer, { backgroundColor: colors.background }]}>
        <View style={[styles.emptyIconCircle, { backgroundColor: colors.brandTint }]}>
          <Ionicons name="cart-outline" size={40} color={colors.primaryMedium} />
        </View>
        <Text style={[styles.emptyTitle, { color: colors.textHeading }]}>Your Cart is Empty</Text>
        <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
          Add fresh fruits, leafy greens, and daily vegetables from Home or Explore to start your order.
        </Text>
        <TouchableOpacity
          style={[styles.continueButton, { backgroundColor: colors.primaryMedium }]}
          onPress={onContinueShopping}
          activeOpacity={0.8}
        >
          <Text style={styles.continueButtonText}>Continue Shopping</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Top Bar */}
      <View style={[styles.headerRow, { borderBottomColor: colors.border }]}>
        <View>
          <Text style={[styles.pageTitle, { color: colors.textHeading }]}>My Cart ({totalItems})</Text>
          <Text style={[styles.pageSubtitle, { color: colors.textSecondary }]}>
            Market: {selectedLocation.label} •{' '}
            {catalogMeta.backendConnected ? 'Verified backend pricing' : 'Dev sample pricing'}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => {
            clearCart();
            if (onNotify) onNotify('Cart cleared');
          }}
          activeOpacity={0.7}
        >
          <Text style={[styles.clearText, { color: colors.dangerText }]}>Clear All</Text>
        </TouchableOpacity>
      </View>

      {/* Cart Item Cards */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
      >
        {resolvedCartItems.map((item) => {
          const unitPrice = parsePriceValue(item.price);
          const itemSubtotal = unitPrice * item.quantity;

          return (
            <View
              key={item.id}
              style={[
                styles.itemCard,
                { backgroundColor: colors.cardBg, borderColor: colors.cardBorder },
              ]}
            >
              <View style={[styles.imageWrapper, { backgroundColor: colors.surfaceAlt }]}>
                {item.image ? (
                  <Image
                    source={
                      typeof item.image === 'string'
                        ? { uri: item.image }
                        : item.image
                    }
                    style={styles.productImage}
                    resizeMode="contain"
                  />
                ) : (
                  <ProduceVisualCard item={item} variant="thumb" />
                )}
              </View>

              <View style={styles.itemDetails}>
                <View style={styles.itemTopLine}>
                  <Text style={[styles.itemName, { color: colors.textPrimary }]} numberOfLines={1}>
                    {item.name || item.title}
                  </Text>
                  <TouchableOpacity
                    style={[styles.removeBtn, { backgroundColor: colors.dangerBg }]}
                    onPress={() => {
                      removeFromCart(item.id);
                      if (onNotify) onNotify(`Removed ${item.name} from cart`);
                    }}
                    activeOpacity={0.7}
                    accessibilityLabel={`Remove ${item.name}`}
                  >
                    <Ionicons name="trash-outline" size={17} color={colors.dangerText} />
                  </TouchableOpacity>
                </View>

                <Text style={[styles.itemMeta, { color: colors.textSecondary }]}>
                  {item.variety ? `${item.variety} • ` : ''}
                  {item.supplier || item.category} • {item.price} {item.unit}
                  {!item.availableInMarket ? ` • Unavailable in ${selectedLocation.city}` : ''}
                </Text>

                <View style={styles.itemBottomLine}>
                  {/* Quantity Stepper */}
                  <View style={[styles.stepper, { backgroundColor: colors.brandTint, borderColor: colors.border }]}>
                    <TouchableOpacity
                      style={[styles.stepButton, { backgroundColor: colors.surface }]}
                      onPress={() => decreaseQuantity(item.id)}
                      activeOpacity={0.75}
                      accessibilityLabel={`Decrease ${item.name} quantity`}
                    >
                      <Ionicons name="remove" size={15} color={colors.primaryMedium} />
                    </TouchableOpacity>

                    <Text style={[styles.qtyText, { color: colors.textPrimary }]}>{item.quantity}</Text>

                    <TouchableOpacity
                      style={[styles.stepButton, { backgroundColor: colors.surface }]}
                      onPress={() => increaseQuantity(item.id)}
                      activeOpacity={0.75}
                      accessibilityLabel={`Increase ${item.name} quantity`}
                    >
                      <Ionicons name="add" size={15} color={colors.primaryMedium} />
                    </TouchableOpacity>
                  </View>

                  {/* Item Subtotal */}
                  <View style={styles.subtotalBox}>
                    <Text style={[styles.subtotalLabel, { color: colors.textMuted }]}>Subtotal</Text>
                    <Text style={[styles.subtotalValue, { color: colors.textHeading }]}>₹{itemSubtotal}</Text>
                  </View>
                </View>
              </View>
            </View>
          );
        })}

      </ScrollView>

      {/* Bottom Summary & Actions */}
      <View
        style={[
          styles.summaryPanel,
          { backgroundColor: colors.surfaceAlt, borderTopColor: colors.border },
        ]}
      >
        <View style={styles.summaryRow}>
          <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Items ({totalItems})</Text>
          <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>₹{liveSubtotal}</Text>
        </View>
        {liveSavings > 0 && (
          <View style={styles.summaryRow}>
            <Text style={[styles.savingsLabel, { color: colors.successText }]}>
              {catalogMeta.isVerifiedLiveSource ? 'Vendor Offer Savings' : 'Sample Offer Savings'}
            </Text>
            <Text style={[styles.savingsValue, { color: colors.successText }]}>-₹{liveSavings}</Text>
          </View>
        )}
        <View style={[styles.summaryRow, styles.totalRow, { borderTopColor: colors.border }]}>
          <Text style={[styles.totalLabel, { color: colors.textHeading }]}>Total Cart Amount</Text>
          <Text style={[styles.totalValue, { color: colors.textHeading }]}>₹{liveSubtotal}</Text>
        </View>

        <View style={styles.actionButtonsRow}>
          <TouchableOpacity
            style={[
              styles.secondaryAction,
              {
                backgroundColor: colors.surface,
                borderColor: isDark ? colors.primaryMedium : colors.primaryMedium,
              },
            ]}
            onPress={onContinueShopping}
            activeOpacity={0.8}
          >
            <Text style={[styles.secondaryActionText, { color: colors.primaryMedium }]}>
              Continue Shopping
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.primaryAction,
              { backgroundColor: isDark ? '#1c5228' : '#1c5228' },
            ]}
            onPress={() => {
              if (hasUnavailableItems) {
                if (onNotify) {
                  onNotify(`Please remove items unavailable in ${selectedLocation.city}`);
                }
                return;
              }
              if (onProceedToCheckout) onProceedToCheckout();
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryActionText}>Proceed to Checkout</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
    backgroundColor: '#ffffff',
  },
  emptyIconCircle: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: '#f0f7e6',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0d3c0e',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 13.5,
    color: '#4f5e52',
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 280,
    marginBottom: 22,
  },
  continueButton: {
    backgroundColor: '#1c5228',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 22,
  },
  continueButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#edf1ed',
  },
  pageTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0d3c0e',
  },
  pageSubtitle: {
    fontSize: 11.5,
    color: '#657267',
    marginTop: 1,
  },
  clearText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#dc2626',
  },
  listContent: {
    padding: 12,
    paddingBottom: 20,
  },
  itemCard: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#edf1ed',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  imageWrapper: {
    width: 68,
    height: 68,
    borderRadius: 12,
    backgroundColor: '#f8faf7',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 6,
    marginRight: 12,
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  itemDetails: {
    flex: 1,
    justifyContent: 'space-between',
  },
  itemTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#111812',
    flex: 1,
    paddingRight: 8,
  },
  removeBtn: {
    padding: 4,
  },
  itemMeta: {
    fontSize: 11.5,
    color: '#657267',
    marginTop: 2,
  },
  itemBottomLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f7e6',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#cfe2c0',
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  stepButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  qtyText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0d3c0e',
    paddingHorizontal: 12,
  },
  subtotalBox: {
    alignItems: 'flex-end',
  },
  subtotalLabel: {
    fontSize: 10,
    color: '#738176',
  },
  subtotalValue: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0d3c0e',
  },
  checkoutNotice: {
    flexDirection: 'row',
    backgroundColor: '#f0f7e6',
    borderWidth: 1,
    borderColor: '#b7dfb0',
    borderRadius: 14,
    padding: 12,
    marginTop: 6,
  },
  noticeIcon: {
    marginRight: 8,
    marginTop: 1,
  },
  checkoutNoticeText: {
    flex: 1,
    fontSize: 12,
    color: '#1c5228',
    lineHeight: 17,
    fontWeight: '600',
  },
  summaryPanel: {
    backgroundColor: '#f8faf7',
    borderTopWidth: 1,
    borderTopColor: '#e5ebe4',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  summaryLabel: {
    fontSize: 12.5,
    color: '#4f5e52',
  },
  summaryValue: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#111812',
  },
  savingsLabel: {
    fontSize: 12.5,
    color: '#1b7a22',
    fontWeight: '600',
  },
  savingsValue: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1b7a22',
  },
  totalRow: {
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e5ebe4',
    marginBottom: 12,
  },
  totalLabel: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0d3c0e',
  },
  totalValue: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0d3c0e',
  },
  actionButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  secondaryAction: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#1c5228',
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  secondaryActionText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1c5228',
  },
  primaryAction: {
    flex: 1.2,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1c5228',
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
});
