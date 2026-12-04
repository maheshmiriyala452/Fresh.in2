import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import ProduceVisualCard from './ProduceVisualCard';

export default function ProductCard({
  item,
  isDeal = false,
  isWishlisted: propWishlisted,
  onAddToCart,
  onToggleWishlist,
  onPress,
  fixedWidth,
}) {
  const { colors, isDark } = useTheme();
  const [localWishlisted, setLocalWishlisted] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const isWishlisted = propWishlisted !== undefined ? propWishlisted : localWishlisted;
  const displayName = item.name || item.title;
  const showDiscount = Boolean(item.discount);
  const isSeasonalStatus = item.availability === 'Seasonal';
  const imgSource = typeof item.image === 'string' ? { uri: item.image } : item.image;

  useEffect(() => {
    setImgFailed(false);
  }, [item.id, item.image]);

  const handleWishlist = () => {
    setLocalWishlisted(!isWishlisted);
    if (onToggleWishlist) onToggleWishlist(item);
  };

  const sizeStyle = fixedWidth
    ? { width: fixedWidth, flexGrow: 0, flexShrink: 0 }
    : { flex: 1, minWidth: 0 };

  return (
    <View
      style={[
        styles.card,
        sizeStyle,
        { backgroundColor: colors.cardBg, borderColor: colors.cardBorder },
      ]}
    >
      {/* Top Section: Discount Badge / Availability & Wishlist Heart */}
      <View style={styles.cardHeader}>
        {showDiscount ? (
          <View style={[styles.discountBadge, { backgroundColor: colors.badgeRed }]}>
            <Text style={styles.discountText}>{item.discount}</Text>
          </View>
        ) : (
          <View
            style={[
              styles.availabilityPill,
              { backgroundColor: isDark ? colors.successBg : '#edf7ed' },
              isSeasonalStatus && {
                backgroundColor: isDark ? colors.warningBg : '#fef3c7',
              },
            ]}
          >
            <View
              style={[
                styles.availabilityDot,
                { backgroundColor: isDark ? colors.primaryMedium : '#1b7a22' },
                isSeasonalStatus && styles.seasonalDot,
              ]}
            />
            <Text
              style={[
                styles.availabilityText,
                { color: isDark ? colors.successText : '#1b5e20' },
                isSeasonalStatus && { color: isDark ? colors.warningText : '#b45309' },
              ]}
            >
              {item.availability || 'In Stock'}
            </Text>
          </View>
        )}

        <TouchableOpacity
          style={styles.heartButton}
          activeOpacity={0.7}
          onPress={handleWishlist}
          accessibilityLabel={`Wishlist ${displayName}`}
        >
          <Ionicons
            name={isWishlisted ? 'heart' : 'heart-outline'}
            size={18}
            color={isWishlisted ? colors.badgeRed : colors.heartIcon}
          />
        </TouchableOpacity>
      </View>

      {/* Product Image & Name (clickable for product details) */}
      <TouchableOpacity
        activeOpacity={onPress ? 0.75 : 1}
        disabled={!onPress}
        onPress={() => onPress && onPress(item)}
      >
        <View style={styles.imageContainer}>
          {imgSource && !imgFailed ? (
            <Image
              source={imgSource}
              style={styles.productImage}
              resizeMode="contain"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <ProduceVisualCard item={item} variant="card" />
          )}
        </View>

        <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>
          {displayName}
        </Text>
      </TouchableOpacity>

      {/* Category & Availability Meta */}
      <View style={styles.metaRow}>
        <Text style={[styles.categoryText, { color: colors.textSecondary }]} numberOfLines={1}>
          {item.category || 'Fresh'}
          {showDiscount && item.availability ? ` • ${item.availability}` : ''}
        </Text>
      </View>

      {/* Rating (shown when present and not deal-only layout) */}
      {!isDeal && item.rating ? (
        <View style={styles.ratingRow}>
          <Ionicons name="star" size={13} color={colors.starYellow} style={styles.starIcon} />
          <Text style={[styles.ratingValue, { color: colors.textPrimary }]}>{item.rating}</Text>
          <Text style={[styles.reviewsCount, { color: colors.textMuted }]}> {item.reviews}</Text>
        </View>
      ) : null}

      {/* Price & Add to Cart Row */}
      <View style={[styles.bottomRow, isDeal && styles.bottomRowDeal]}>
        <View style={styles.priceContainer}>
          <View style={styles.priceLine}>
            <Text style={[styles.price, { color: colors.textPrimary }]}>{item.price}</Text>
            {item.unit ? <Text style={[styles.unit, { color: colors.textSecondary }]}> {item.unit}</Text> : null}
          </View>
          {item.originalPrice ? (
            <Text style={[styles.originalPrice, { color: colors.textPriceOld }]}>{item.originalPrice}</Text>
          ) : null}
        </View>

        <TouchableOpacity
          style={[styles.cartButton, { backgroundColor: colors.cartButton }]}
          activeOpacity={0.8}
          onPress={() => onAddToCart && onAddToCart(item)}
          accessibilityLabel={`Add ${displayName} to cart`}
        >
          <Ionicons name="cart-outline" size={16} color="#ffffff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 7,
    marginHorizontal: 3,
    borderWidth: 1,
    borderColor: '#edf1ed',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: 20,
    marginBottom: 2,
  },
  discountBadge: {
    backgroundColor: '#ff283d',
    borderRadius: 5,
    paddingHorizontal: 4,
    paddingVertical: 1.5,
  },
  discountText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '800',
  },
  availabilityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#edf7ed',
    borderRadius: 5,
    paddingHorizontal: 4,
    paddingVertical: 1.5,
  },
  seasonalPill: {
    backgroundColor: '#fef3c7',
  },
  availabilityDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#1b7a22',
    marginRight: 3,
  },
  seasonalDot: {
    backgroundColor: '#d97706',
  },
  availabilityText: {
    fontSize: 8.5,
    fontWeight: '700',
    color: '#1b5e20',
  },
  seasonalText: {
    color: '#b45309',
  },
  heartButton: {
    padding: 2,
  },
  imageContainer: {
    width: '100%',
    height: 70,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 2,
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#111812',
    letterSpacing: -0.2,
    marginTop: 2,
  },
  metaRow: {
    marginTop: 1,
  },
  categoryText: {
    fontSize: 10,
    fontWeight: '500',
    color: '#657267',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  starIcon: {
    marginRight: 3,
  },
  ratingValue: {
    fontSize: 11,
    fontWeight: '700',
    color: '#111812',
  },
  reviewsCount: {
    fontSize: 10.5,
    color: '#738176',
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 5,
    paddingTop: 1,
  },
  bottomRowDeal: {
    marginTop: 5,
  },
  priceContainer: {
    flex: 1,
  },
  priceLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  price: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#111812',
  },
  unit: {
    fontSize: 10,
    color: '#657267',
    fontWeight: '500',
  },
  originalPrice: {
    fontSize: 10.5,
    color: '#909d93',
    textDecorationLine: 'line-through',
    marginTop: 1,
  },
  cartButton: {
    width: 29,
    height: 29,
    backgroundColor: '#1b7a22',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 3,
  },
});
