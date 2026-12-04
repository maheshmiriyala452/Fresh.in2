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
import { useWishlist } from '../context/WishlistContext';
import { useCart } from '../context/CartContext';
import { useCatalog } from '../context/CatalogContext';
import { useTheme } from '../context/ThemeContext';
import ProduceVisualCard from '../components/cards/ProduceVisualCard';

export default function WishlistScreen({ onBrowseCatalog, onNotify }) {
  const { colors, isDark } = useTheme();
  const { wishlistItems, wishlistCount, removeFromWishlist } = useWishlist();
  const { addToCart } = useCart();
  const { selectedLocation, getProductById } = useCatalog();

  if (wishlistItems.length === 0) {
    return (
      <View style={[styles.emptyContainer, { backgroundColor: colors.background }]}>
        <View style={[styles.emptyIconCircle, { backgroundColor: colors.brandTint }]}>
          <Ionicons name="heart-outline" size={40} color={colors.primaryMedium} />
        </View>
        <Text style={[styles.emptyTitle, { color: colors.textHeading }]}>Your Wishlist is Empty</Text>
        <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
          Tap the heart icon on any fruit or vegetable across Home and Explore to save your favorites here.
        </Text>
        <TouchableOpacity
          style={[styles.browseButton, { backgroundColor: '#1c5228' }]}
          onPress={onBrowseCatalog}
          activeOpacity={0.8}
        >
          <Text style={styles.browseButtonText}>Explore Fresh Produce</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Top Header */}
      <View style={[styles.headerRow, { borderBottomColor: colors.border }]}>
        <View>
          <Text style={[styles.pageTitle, { color: colors.textHeading }]}>My Wishlist ({wishlistCount})</Text>
          <Text style={[styles.pageSubtitle, { color: colors.textSecondary }]}>Saved fruits & vegetables</Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
      >
        {wishlistItems.map((item) => {
          const liveItem = getProductById(item.id);
          const isAvailable = Boolean(liveItem);
          const displayItem = liveItem || item;

          return (
            <View
              key={item.id}
              style={[
                styles.itemCard,
                { backgroundColor: colors.cardBg, borderColor: colors.cardBorder },
              ]}
            >
              <View style={[styles.imageWrapper, { backgroundColor: colors.surfaceAlt }]}>
                {displayItem.image ? (
                  <Image
                    source={
                      typeof displayItem.image === 'string'
                        ? { uri: displayItem.image }
                        : displayItem.image
                    }
                    style={styles.productImage}
                    resizeMode="contain"
                  />
                ) : (
                  <ProduceVisualCard item={displayItem} variant="thumb" />
                )}
              </View>

              <View style={styles.details}>
                <View style={styles.titleLine}>
                  <Text style={[styles.itemName, { color: colors.textPrimary }]} numberOfLines={1}>
                    {displayItem.name || displayItem.title}
                  </Text>
                  {displayItem.discount ? (
                    <View style={[styles.discountBadge, { backgroundColor: colors.badgeRed }]}>
                      <Text style={styles.discountText}>{displayItem.discount}</Text>
                    </View>
                  ) : null}
                </View>

                <Text style={[styles.categoryText, { color: colors.textSecondary }]}>
                  {displayItem.category} • {displayItem.subcategory}
                  {!isAvailable ? ` • Unavailable in ${selectedLocation.city}` : ''}
                </Text>

                <View style={styles.priceRow}>
                  <Text style={[styles.price, { color: colors.textHeading }]}>{displayItem.price}</Text>
                  <Text style={[styles.unit, { color: colors.textMuted }]}> {displayItem.unit}</Text>
                  {displayItem.originalPrice ? (
                    <Text style={[styles.originalPrice, { color: colors.textPriceOld }]}>
                      {' '}{displayItem.originalPrice}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    style={[
                      styles.removeBtn,
                      {
                        backgroundColor: colors.dangerBg,
                        borderColor: colors.dangerBorder,
                      },
                    ]}
                    onPress={() => {
                      removeFromWishlist(item.id);
                      if (onNotify) onNotify(`Removed ${displayItem.name} from wishlist`);
                    }}
                    activeOpacity={0.75}
                  >
                    <Ionicons
                      name="heart-dislike-outline"
                      size={15}
                      color={colors.dangerText}
                      style={styles.btnIcon}
                    />
                    <Text style={[styles.removeBtnText, { color: colors.dangerText }]}>Remove</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.addCartBtn,
                      { backgroundColor: '#1b7a22' },
                      !isAvailable && { backgroundColor: isDark ? '#3a4b3d' : '#9ca3af' },
                    ]}
                    disabled={!isAvailable}
                    onPress={() => {
                      addToCart(displayItem, 1);
                      if (onNotify) onNotify(`Added ${displayItem.name} to cart`);
                    }}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="cart-outline" size={15} color="#ffffff" style={styles.btnIcon} />
                    <Text style={styles.addCartBtnText}>
                      {isAvailable ? 'Add to Cart' : 'Unavailable'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>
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
  browseButton: {
    backgroundColor: '#1c5228',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 22,
  },
  browseButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  headerRow: {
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
  listContent: {
    padding: 12,
    paddingBottom: 24,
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
    width: 78,
    height: 78,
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
  details: {
    flex: 1,
    justifyContent: 'space-between',
  },
  titleLine: {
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
  discountBadge: {
    backgroundColor: '#ff283d',
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  discountText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '800',
  },
  categoryText: {
    fontSize: 11.5,
    color: '#657267',
    marginTop: 2,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 4,
  },
  price: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0d3c0e',
  },
  unit: {
    fontSize: 11,
    color: '#657267',
  },
  originalPrice: {
    fontSize: 11,
    color: '#909d93',
    textDecorationLine: 'line-through',
    marginLeft: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 8,
  },
  removeBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#dc2626',
  },
  addCartBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1b7a22',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addCartBtnDisabled: {
    backgroundColor: '#9ca3af',
  },
  addCartBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  btnIcon: {
    marginRight: 4,
  },
});
