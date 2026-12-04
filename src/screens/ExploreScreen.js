import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import SearchBar from '../components/common/SearchBar';
import ProductCard from '../components/cards/ProductCard';
import { productService } from '../services/productService';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useCatalog } from '../context/CatalogContext';
import { useTheme } from '../context/ThemeContext';

const PAGE_SIZE = 18;

export default function ExploreScreen({
  onNotify,
  initialCategory = 'All Products',
  onPressProduct,
}) {
  const { width: windowWidth } = useWindowDimensions();
  const { colors, isDark } = useTheme();
  const { addToCart } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const {
    products,
    selectedLocation,
    catalogMeta,
    isLoading: catalogLoading,
    catalogError,
    refreshCatalog,
    registerLocationProducts,
  } = useCatalog();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);
  const [remoteState, setRemoteState] = useState(null);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [remoteError, setRemoteError] = useState(null);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, selectedCategory, selectedLocation.id]);

  // Query connected SQLite / REST backend dynamically on search, filter, location or page changes
  useEffect(() => {
    if (!productService.isBackendApiConfigured()) {
      setRemoteState(null);
      setRemoteError(null);
      return;
    }

    let cancelled = false;
    setRemoteLoading(true);
    setRemoteError(null);

    productService
      .queryBackendProductsAsync({
        locationId: selectedLocation.id,
        query: searchQuery,
        category: selectedCategory,
        page,
        pageSize: PAGE_SIZE,
      })
      .then((res) => {
        if (!cancelled) {
          setRemoteState(res);
          if (res && Array.isArray(res.items)) {
            registerLocationProducts(selectedLocation.id, res.items);
          }
          setRemoteLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRemoteState(null);
          setRemoteError(err.message || 'Backend query failed');
          setRemoteLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedLocation.id, searchQuery, selectedCategory, page, refreshTick, catalogMeta.lastUpdatedAt]);

  const { fruits: fruitCategories, vegetables: vegetableCategories } = useMemo(
    () => productService.getExploreCategoryGroups(),
    []
  );

  const allCategoryChips = useMemo(
    () => [...fruitCategories, ...vegetableCategories],
    [fruitCategories, vegetableCategories]
  );

  // Matching categories when user searches (e.g. searching "Vegetables" or "Berries")
  const matchingCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return allCategoryChips.filter((cat) => cat.name.toLowerCase().includes(q));
  }, [searchQuery, allCategoryChips]);

  const localPaginated = useMemo(
    () =>
      productService.queryCatalogPage({
        products,
        query: searchQuery,
        exploreCategory: selectedCategory,
        page,
        pageSize: PAGE_SIZE,
      }),
    [products, searchQuery, selectedCategory, page]
  );

  const activeResult = remoteState || localPaginated;
  const displayedProducts = activeResult.items;
  const showLoading = catalogLoading || (remoteLoading && displayedProducts.length === 0);
  const activeError = remoteError || catalogError;

  const numColumns = windowWidth >= 500 ? 3 : 2;
  const cardWidth = useMemo(() => {
    const horizontalPadding = 24;
    const gapAllowance = numColumns * 6;
    return Math.max(136, Math.floor((windowWidth - horizontalPadding - gapAllowance) / numColumns));
  }, [windowWidth, numColumns]);

  const handleAddToCart = (item) => {
    addToCart(item, 1);
    if (onNotify) onNotify(`Added ${item.name} to cart`);
  };

  const handleToggleWishlist = (item) => {
    const added = toggleWishlist(item);
    if (onNotify) {
      onNotify(added ? `Added ${item.name} to wishlist` : `Removed ${item.name} from wishlist`);
    }
  };

  const renderCategoryChip = (cat) => {
    const isActive = selectedCategory === cat.name;
    return (
      <TouchableOpacity
        key={cat.id}
        style={[
          styles.categoryChip,
          { backgroundColor: colors.brandTint, borderColor: colors.border },
          isActive && { backgroundColor: '#1c5228', borderColor: '#1c5228' },
        ]}
        activeOpacity={0.75}
        onPress={() => setSelectedCategory(cat.name)}
      >
        <Ionicons
          name={cat.icon}
          size={15}
          color={isActive ? '#ffffff' : colors.primaryMedium}
          style={styles.chipIcon}
        />
        <Text
          style={[
            styles.chipText,
            { color: isActive ? '#ffffff' : colors.textHeading },
          ]}
        >
          {cat.name}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Top Search Bar */}
      <View style={[styles.searchWrapper, { backgroundColor: colors.background }]}>
        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          onClear={() => setSearchQuery('')}
          onFilterPress={() => setSelectedCategory('All Products')}
        />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Browse All Pill + Title + Refresh */}
        <View style={styles.topRow}>
          <View style={styles.titleColumn}>
            <Text style={[styles.pageTitle, { color: colors.textHeading }]}>Explore Catalog</Text>
            <Text style={[styles.pageSubtitle, { color: colors.textSecondary }]}>
              {selectedLocation.label} • {catalogMeta.notice}
            </Text>
          </View>

          <View style={styles.topActions}>
            <TouchableOpacity
              style={[
                styles.refreshBtn,
                { backgroundColor: colors.brandTint, borderColor: colors.border },
              ]}
              onPress={() => {
                refreshCatalog();
                setRefreshTick((t) => t + 1);
                if (onNotify) onNotify('Refreshing market catalog...');
              }}
              activeOpacity={0.75}
              accessibilityLabel="Refresh catalog"
            >
              <Ionicons name="refresh" size={16} color={colors.primaryMedium} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.allPill,
                { backgroundColor: colors.brandTint, borderColor: colors.border },
                selectedCategory === 'All Products' && styles.allPillActive,
              ]}
              onPress={() => setSelectedCategory('All Products')}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.allPillText,
                  { color: colors.primaryMedium },
                  selectedCategory === 'All Products' && styles.allPillTextActive,
                ]}
              >
                All ({activeResult.total > 0 && selectedCategory === 'All Products' && !searchQuery.trim() ? activeResult.total : products.length})
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Error / Retry Banner */}
        {activeError ? (
          <View
            style={[
              styles.errorBanner,
              {
                backgroundColor: colors.warningBg,
                borderColor: colors.warningBorder,
              },
            ]}
          >
            <View style={styles.errorTextWrap}>
              <Ionicons name="warning-outline" size={16} color={colors.warningText} style={styles.chipIcon} />
              <Text style={[styles.errorText, { color: colors.warningText }]}>{activeError}</Text>
            </View>
            <TouchableOpacity
              style={[styles.retryBtn, { backgroundColor: colors.primaryMedium }]}
              onPress={() => {
                refreshCatalog();
                setRefreshTick((t) => t + 1);
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Matching Category Suggestions during Search */}
        {matchingCategories.length > 0 && (
          <View style={styles.groupBlock}>
            <Text style={[styles.groupHeading, { color: colors.textSecondary }]}>
              MATCHING CATEGORIES
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsScroll}
            >
              {matchingCategories.map(renderCategoryChip)}
            </ScrollView>
          </View>
        )}

        {/* FRUITS Category Navigation */}
        <View style={styles.groupBlock}>
          <Text style={[styles.groupHeading, { color: colors.textSecondary }]}>FRUITS</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
          >
            {fruitCategories.map(renderCategoryChip)}
          </ScrollView>
        </View>

        {/* VEGETABLES Category Navigation */}
        <View style={styles.groupBlock}>
          <Text style={[styles.groupHeading, { color: colors.textSecondary }]}>VEGETABLES</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
          >
            {vegetableCategories.map(renderCategoryChip)}
          </ScrollView>
        </View>

        {/* Results Header */}
        <View style={styles.resultsBar}>
          <Text style={[styles.resultsTitle, { color: colors.textHeading }]}>
            {searchQuery.trim().length > 0
              ? `Results for "${searchQuery.trim()}"`
              : selectedCategory}
          </Text>
          <Text style={[styles.resultsCount, { color: colors.textSecondary }]}>
            {activeResult.total} {activeResult.total === 1 ? 'item' : 'items'}
          </Text>
        </View>

        {/* Loading, Product Grid, or Empty State */}
        {showLoading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.primaryMedium} />
            <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
              Loading {selectedLocation.city} market catalog...
            </Text>
          </View>
        ) : displayedProducts.length > 0 ? (
          <>
            <View style={styles.productsGrid}>
              {displayedProducts.map((item) => (
                <View key={item.id} style={styles.gridItem}>
                  <ProductCard
                    item={item}
                    isDeal={Boolean(item.discount)}
                    isWishlisted={isWishlisted(item.id)}
                    onPress={onPressProduct}
                    onAddToCart={handleAddToCart}
                    onToggleWishlist={handleToggleWishlist}
                    fixedWidth={cardWidth}
                  />
                </View>
              ))}
            </View>

            {activeResult.hasMore && (
              <TouchableOpacity
                style={[
                  styles.loadMoreBtn,
                  { backgroundColor: colors.brandTint, borderColor: colors.border },
                ]}
                onPress={() => setPage((p) => p + 1)}
                activeOpacity={0.8}
              >
                <Text style={[styles.loadMoreText, { color: colors.textHeading }]}>
                  Load More Products ({displayedProducts.length} of {activeResult.total})
                </Text>
              </TouchableOpacity>
            )}
          </>
        ) : (
          <View style={styles.emptyBox}>
            <View style={[styles.emptyIconCircle, { backgroundColor: colors.brandTint }]}>
              <Ionicons name="search-outline" size={32} color={colors.primaryMedium} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.textHeading }]}>No Products Found</Text>
            <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
              We could not find any fruits or vegetables matching "{searchQuery.trim()}" in {selectedCategory}.
            </Text>
            <TouchableOpacity
              style={[styles.resetButton, { backgroundColor: '#1c5228' }]}
              onPress={() => {
                setSearchQuery('');
                setSelectedCategory('All Products');
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.resetButtonText}>Clear Search & Filters</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  searchWrapper: {
    paddingHorizontal: 4,
    paddingTop: 2,
    backgroundColor: '#ffffff',
  },
  scrollContent: {
    paddingBottom: 24,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 6,
  },
  titleColumn: {
    flex: 1,
    paddingRight: 8,
  },
  pageTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0d3c0e',
    letterSpacing: -0.3,
  },
  pageSubtitle: {
    fontSize: 11,
    color: '#657267',
    marginTop: 1,
  },
  allPill: {
    backgroundColor: '#f0f7e6',
    borderWidth: 1,
    borderColor: '#cfe2c0',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  allPillActive: {
    backgroundColor: '#1c5228',
    borderColor: '#1c5228',
  },
  allPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1c5228',
  },
  allPillTextActive: {
    color: '#ffffff',
  },
  groupBlock: {
    marginTop: 8,
  },
  groupHeading: {
    fontSize: 11,
    fontWeight: '800',
    color: '#4f5e52',
    letterSpacing: 0.6,
    paddingHorizontal: 14,
    marginBottom: 6,
  },
  chipsScroll: {
    paddingHorizontal: 12,
    paddingBottom: 2,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f7e6',
    borderWidth: 1,
    borderColor: '#dbe9cf',
    borderRadius: 18,
    paddingHorizontal: 11,
    paddingVertical: 7,
    marginHorizontal: 4,
  },
  categoryChipActive: {
    backgroundColor: '#1c5228',
    borderColor: '#1c5228',
  },
  chipIcon: {
    marginRight: 5,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#111812',
  },
  chipTextActive: {
    color: '#ffffff',
  },
  resultsBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 8,
  },
  resultsTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0e2b14',
    flex: 1,
    paddingRight: 8,
  },
  resultsCount: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1b7a22',
  },
  productsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 10,
  },
  gridItem: {
    marginBottom: 10,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#f0f7e6',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0d3c0e',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#4f5e52',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 18,
    maxWidth: 280,
  },
  resetButton: {
    backgroundColor: '#1c5228',
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 20,
  },
  resetButtonText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '700',
  },
  loadMoreBtn: {
    alignSelf: 'center',
    marginTop: 14,
    backgroundColor: '#f0f7e6',
    borderWidth: 1,
    borderColor: '#cfe2c0',
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  loadMoreText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1c5228',
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  refreshBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f0f7e6',
    borderWidth: 1,
    borderColor: '#cfe2c0',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  errorBanner: {
    marginHorizontal: 14,
    marginTop: 6,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  errorTextWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 8,
  },
  errorText: {
    flex: 1,
    fontSize: 11.5,
    color: '#9a3412',
    fontWeight: '600',
  },
  retryBtn: {
    backgroundColor: '#1c5228',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  retryBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '700',
  },
  loadingBox: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 12.5,
    color: '#4f5e52',
    fontWeight: '600',
  },
});
