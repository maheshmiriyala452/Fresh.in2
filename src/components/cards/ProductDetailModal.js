import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import ProduceVisualCard from './ProduceVisualCard';

export default function ProductDetailModal({
  visible,
  product,
  isWishlisted,
  isLiveSource = false,
  backendConnected = false,
  locationLabel = 'Hyderabad, TS',
  onAddToCart,
  onToggleWishlist,
  onClose,
}) {
  const { colors, isDark } = useTheme();
  const [imgFailed, setImgFailed] = useState(false);
  const [selectedVendorIdx, setSelectedVendorIdx] = useState(0);

  useEffect(() => {
    setImgFailed(false);
    setSelectedVendorIdx(0);
  }, [product?.id, product?.image]);

  if (!product) return null;

  const imgSource = typeof product.image === 'string' ? { uri: product.image } : product.image;
  const displayName = product.name || product.title;
  const vendors = Array.isArray(product.vendors) && product.vendors.length > 0 ? product.vendors : null;
  const activeVendor = vendors ? vendors[selectedVendorIdx] || vendors[0] : null;

  const displayPrice = activeVendor?.price || product.price;
  const displayOrigPrice =
    activeVendor && activeVendor.originalPrice !== undefined
      ? activeVendor.originalPrice
      : product.originalPrice;
  const displaySupplier = activeVendor?.supplier || product.supplier || 'Partner Farm Co-op';
  const displayStock =
    activeVendor?.stockQuantity !== undefined
      ? activeVendor.stockQuantity
      : product.stockQuantity;
  const displayUpdatedAt = activeVendor?.updatedAt || product.updatedAt;
  const activeDataSource = activeVendor?.dataSource || product.dataSource || 'sample_seed';
  const isItemLive =
    isLiveSource || activeDataSource === 'live_vendor' || activeDataSource === 'admin_api';

  const sourceLabel = isItemLive
    ? 'Verified Live Vendor Listing'
    : backendConnected
      ? 'Backend Seeded Record (Dev)'
      : 'Dev Sample Fallback';

  const cartPayload = activeVendor
    ? {
        ...product,
        listingId: activeVendor.listingId,
        supplierId: activeVendor.supplierId,
        supplier: activeVendor.supplier,
        sellingPrice: activeVendor.sellingPrice,
        price: activeVendor.price,
        originalPrice: activeVendor.originalPrice,
        unit: activeVendor.unit || product.unit,
        stockQuantity: activeVendor.stockQuantity,
        dataSource: activeVendor.dataSource,
      }
    : product;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, { backgroundColor: colors.modalBackdrop }]}>
        <View style={[styles.card, { backgroundColor: colors.cardBg, borderWidth: isDark ? 1 : 0, borderColor: colors.border }]}>
          {/* Top Bar */}
          <View style={styles.topBar}>
            <View
              style={[
                styles.sourcePill,
                { backgroundColor: colors.brandTint, borderColor: colors.border },
                !isItemLive && {
                  backgroundColor: isDark ? colors.warningBg : '#fef9c3',
                  borderColor: isDark ? colors.warningBorder : '#fde047',
                },
              ]}
            >
              <Text
                style={[
                  styles.sourceText,
                  { color: !isItemLive && isDark ? colors.warningText : colors.primaryMedium },
                ]}
              >
                {sourceLabel}
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.closeBtn, { backgroundColor: colors.surfaceAlt }]}
              onPress={onClose}
              activeOpacity={0.7}
              accessibilityLabel="Close product details"
            >
              <Ionicons name="close" size={20} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Product Image */}
            <View style={[styles.imageBox, { backgroundColor: colors.surfaceAlt }]}>
              {imgSource && !imgFailed ? (
                <Image
                  source={imgSource}
                  style={styles.image}
                  resizeMode="contain"
                  onError={() => setImgFailed(true)}
                />
              ) : (
                <ProduceVisualCard item={product} variant="detail" />
              )}
              {product.discount ? (
                <View style={[styles.discountBadge, { backgroundColor: colors.badgeRed }]}>
                  <Text style={styles.discountText}>{product.discount}</Text>
                </View>
              ) : null}
            </View>

            {/* Name & Meta */}
            <Text style={[styles.title, { color: colors.textHeading }]}>{displayName}</Text>
            <Text style={[styles.subline, { color: colors.textSecondary }]}>
              {product.category} • {product.subcategory}
              {product.isImported ? ' • Imported' : ''}
              {product.variety ? ` • Variety: ${product.variety}` : ''}
            </Text>

            {/* Price Row */}
            <View style={styles.priceRow}>
              <Text style={[styles.price, { color: colors.textHeading }]}>{displayPrice}</Text>
              <Text style={[styles.unit, { color: colors.textMuted }]}> {product.unit}</Text>
              {displayOrigPrice ? (
                <Text style={[styles.origPrice, { color: colors.textPriceOld }]}> {displayOrigPrice}</Text>
              ) : null}
              <View style={[styles.availBadge, { backgroundColor: isDark ? colors.successBg : '#edf7ed' }]}>
                <Text style={[styles.availText, { color: isDark ? colors.successText : '#1b5e20' }]}>
                  {product.availability || 'In Stock'}
                </Text>
              </View>
            </View>

            {/* Description */}
            {product.description ? (
              <Text style={[styles.description, { color: colors.textSecondary }]}>{product.description}</Text>
            ) : null}

            {/* Multi-Vendor Selector when multiple suppliers sell in this market */}
            {vendors && vendors.length > 1 && (
              <View style={[styles.vendorSwitchBox, { backgroundColor: colors.brandTint, borderColor: colors.border }]}>
                <Text style={[styles.vendorSwitchTitle, { color: colors.textHeading }]}>
                  Compare Suppliers in {locationLabel} ({vendors.length})
                </Text>
                {vendors.map((v, idx) => {
                  const active = idx === selectedVendorIdx;
                  return (
                    <TouchableOpacity
                      key={v.listingId || `${v.supplierId}-${idx}`}
                      style={[
                        styles.vendorRow,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                        active && { borderColor: colors.primaryMedium, backgroundColor: colors.brandTintStrong },
                      ]}
                      onPress={() => setSelectedVendorIdx(idx)}
                      activeOpacity={0.75}
                    >
                      <View style={styles.vendorMeta}>
                        <Text style={[styles.vendorName, { color: colors.textPrimary }]}>{v.supplier}</Text>
                        <Text style={[styles.vendorStock, { color: colors.textSecondary }]}>
                          Stock: {v.stockQuantity ?? 0} units • {v.availability || 'In Stock'}
                        </Text>
                      </View>
                      <Text style={[styles.vendorPrice, { color: colors.primaryMedium }]}>{v.price}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* Market, Supplier & Region Info */}
            <View style={[styles.infoBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              <View style={styles.infoRow}>
                <Ionicons name="storefront-outline" size={16} color={colors.primaryMedium} style={styles.infoIcon} />
                <Text style={[styles.infoText, { color: colors.textSecondary }]}>
                  Supplier: <Text style={[styles.infoBold, { color: colors.textPrimary }]}>{displaySupplier}</Text>
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Ionicons name="location-outline" size={16} color={colors.primaryMedium} style={styles.infoIcon} />
                <Text style={[styles.infoText, { color: colors.textSecondary }]}>
                  Market ({locationLabel}):{' '}
                  <Text style={[styles.infoBold, { color: colors.textPrimary }]}>{product.marketName || 'Regional Mandi'}</Text>
                </Text>
              </View>
              {displayStock !== null && displayStock !== undefined ? (
                <View style={styles.infoRow}>
                  <Ionicons name="cube-outline" size={16} color={colors.primaryMedium} style={styles.infoIcon} />
                  <Text style={[styles.infoText, { color: colors.textSecondary }]}>
                    Available Inventory: <Text style={[styles.infoBold, { color: colors.textPrimary }]}>{displayStock} units</Text>
                  </Text>
                </View>
              ) : null}
              {product.originRegion ? (
                <View style={styles.infoRow}>
                  <Ionicons name="earth-outline" size={16} color={colors.primaryMedium} style={styles.infoIcon} />
                  <Text style={[styles.infoText, { color: colors.textSecondary }]}>
                    Origin Region: <Text style={[styles.infoBold, { color: colors.textPrimary }]}>{product.originRegion}</Text>
                  </Text>
                </View>
              ) : null}
              {displayUpdatedAt ? (
                <View style={styles.infoRow}>
                  <Ionicons name="time-outline" size={16} color={colors.primaryMedium} style={styles.infoIcon} />
                  <Text style={[styles.infoText, { color: colors.textSecondary }]}>
                    Last Updated:{' '}
                    <Text style={[styles.infoBold, { color: colors.textPrimary }]}>
                      {new Date(displayUpdatedAt).toLocaleString()}
                    </Text>
                  </Text>
                </View>
              ) : null}
            </View>
          </ScrollView>

          {/* Actions */}
          <View style={[styles.actionsRow, { borderTopColor: colors.border }]}>
            <TouchableOpacity
              style={[styles.wishBtn, { borderColor: colors.border }]}
              onPress={() => onToggleWishlist && onToggleWishlist(cartPayload)}
              activeOpacity={0.75}
            >
              <Ionicons
                name={isWishlisted ? 'heart' : 'heart-outline'}
                size={22}
                color={isWishlisted ? colors.badgeRed : colors.heartIcon}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.cartBtn, { backgroundColor: colors.cartButton }]}
              onPress={() => {
                onAddToCart && onAddToCart(cartPayload);
                onClose && onClose();
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="cart-outline" size={18} color="#ffffff" style={styles.cartIcon} />
              <Text style={styles.cartBtnText}>Add to Cart • {displayPrice}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 18, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '85%',
    backgroundColor: '#ffffff',
    borderRadius: 22,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 10,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sourcePill: {
    backgroundColor: '#f0f7e6',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#cfe2c0',
  },
  sourcePillMuted: {
    backgroundColor: '#fef9c3',
    borderColor: '#fde047',
  },
  sourceText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#1c5228',
  },
  vendorSwitchBox: {
    backgroundColor: '#f4f9f1',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: '#dbe9cf',
    marginBottom: 12,
  },
  vendorSwitchTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0d3c0e',
    marginBottom: 8,
  },
  vendorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e5ebe4',
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 6,
  },
  vendorRowActive: {
    borderColor: '#1c5228',
    backgroundColor: '#ecf7e7',
  },
  vendorMeta: {
    flex: 1,
    paddingRight: 8,
  },
  vendorName: {
    fontSize: 12,
    fontWeight: '700',
    color: '#111812',
  },
  vendorStock: {
    fontSize: 10.5,
    color: '#4f5e52',
    marginTop: 1,
  },
  vendorPrice: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#1c5228',
  },
  closeBtn: {
    padding: 5,
    borderRadius: 14,
    backgroundColor: '#f8faf7',
  },
  imageBox: {
    width: '100%',
    height: 150,
    backgroundColor: '#f8faf7',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    position: 'relative',
  },
  image: {
    width: '85%',
    height: '85%',
  },
  discountBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: '#ff283d',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  discountText: {
    color: '#ffffff',
    fontSize: 10.5,
    fontWeight: '800',
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0d3c0e',
  },
  subline: {
    fontSize: 12,
    color: '#4f5e52',
    marginTop: 2,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 10,
    marginBottom: 10,
  },
  price: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0d3c0e',
  },
  unit: {
    fontSize: 13,
    color: '#657267',
  },
  origPrice: {
    fontSize: 13,
    color: '#909d93',
    textDecorationLine: 'line-through',
    marginLeft: 6,
  },
  availBadge: {
    marginLeft: 'auto',
    backgroundColor: '#edf7ed',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  availText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1b5e20',
  },
  description: {
    fontSize: 13,
    color: '#4f5e52',
    lineHeight: 19,
    marginBottom: 12,
  },
  infoBox: {
    backgroundColor: '#f8faf7',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#edf1ed',
    marginBottom: 14,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  infoIcon: {
    marginRight: 8,
  },
  infoText: {
    fontSize: 12,
    color: '#4f5e52',
    flex: 1,
  },
  infoBold: {
    fontWeight: '700',
    color: '#111812',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#edf1ed',
  },
  wishBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: '#e5ebe4',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  cartBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#1b7a22',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cartIcon: {
    marginRight: 6,
  },
  cartBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
