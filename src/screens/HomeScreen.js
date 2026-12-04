import React, { useState, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  StatusBar,
  Platform,
  TouchableOpacity,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import Header from '../components/common/Header';
import SearchBar from '../components/common/SearchBar';
import Sidebar from '../components/common/Sidebar';
import SectionHeader from '../components/common/SectionHeader';
import BottomNav from '../components/common/BottomNav';
import HeroBanner from '../components/cards/HeroBanner';
import FarmBanner from '../components/cards/FarmBanner';
import ProductCard from '../components/cards/ProductCard';
import LocationModal from '../components/common/LocationModal';
import ProductDetailModal from '../components/cards/ProductDetailModal';
import ExploreScreen from './ExploreScreen';
import CartScreen from './CartScreen';
import CheckoutScreen from './CheckoutScreen';
import PaymentScreen from './PaymentScreen';
import WishlistScreen from './WishlistScreen';
import ProfileScreen from './ProfileScreen';
import LoginScreen from './LoginScreen';
import RegisterScreen from './RegisterScreen';
import { SIDEBAR_CATEGORIES } from '../data/productsData';
import { productService } from '../services/productService';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useCatalog } from '../context/CatalogContext';
import { useTheme } from '../context/ThemeContext';
import { useUserProfile } from '../context/UserProfileContext';
import { resolveNavigationWithAuthGuard } from '../navigation/authNavigationGuard';

export default function HomeScreen() {
  const { width: windowWidth } = useWindowDimensions();
  const scrollViewRef = useRef(null);
  const toastTimerRef = useRef(null);

  const { colors, isDark } = useTheme();
  const { totalItems, addToCart } = useCart();
  const { wishlistIds, wishlistCount, isWishlisted, toggleWishlist } = useWishlist();
  const { isAuthenticated } = useUserProfile();
  const {
    products,
    homepageSections,
    selectedLocation,
    availableLocations,
    isLoading,
    catalogError,
    catalogMeta,
    setLocationById,
    refreshCatalog,
    getProductById,
  } = useCatalog();

  const [selectedCategory, setSelectedCategory] = useState('1'); // '1' is Home
  const [activeTab, setActiveTab] = useState('Home');
  const [checkoutDraft, setCheckoutDraft] = useState(null);
  const [pendingRedirectRoute, setPendingRedirectRoute] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [detailProduct, setDetailProduct] = useState(null);

  const navigateToTab = (targetRoute) => {
    const decision = resolveNavigationWithAuthGuard({
      targetRoute,
      isAuthenticated,
    });
    if (!decision.allowed && decision.redirectRoute) {
      setPendingRedirectRoute(decision.intendedRoute);
      setActiveTab(decision.redirectRoute);
      return;
    }
    setActiveTab(decision.targetRoute);
    if (
      productService.isLiveConfigured() &&
      ['Home', 'Explore', 'Cart', 'Checkout', 'Wishlist'].includes(decision.targetRoute)
    ) {
      refreshCatalog({ silent: true });
    }
  };

  // Compute responsive card width for carousels and filtered grids
  const sidebarWidth = windowWidth < 430 ? 78 : 90;
  const contentWidth = Math.max(240, windowWidth - sidebarWidth);
  const carouselCardWidth = useMemo(() => {
    if (contentWidth >= 460) {
      return Math.floor((contentWidth - 28) / 3);
    }
    return Math.max(118, Math.floor((contentWidth - 22) / 2.2));
  }, [contentWidth]);

  const gridColumns = contentWidth >= 430 ? 3 : 2;
  const gridCardWidth = useMemo(() => {
    return Math.floor((contentWidth - 16 - gridColumns * 6) / gridColumns);
  }, [contentWidth, gridColumns]);

  const showToast = (msg) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => setToastMessage(''), 2200);
  };

  const handleAddToCart = (item) => {
    const itemName = item.name || item.title;
    addToCart(item, 1);
    showToast(`Added ${itemName} to cart`);
  };

  const handleToggleWishlist = (item) => {
    const itemName = item.name || item.title;
    const added = toggleWishlist(item);
    showToast(added ? `Added ${itemName} to wishlist` : `Removed ${itemName} from wishlist`);
  };

  const handleCategorySelect = (categoryId) => {
    setSelectedCategory(categoryId);
    const cat = SIDEBAR_CATEGORIES.find((c) => c.id === categoryId);
    if (cat) {
      if (cat.isHome) {
        setSearchQuery('');
        showToast('Fresh.in Home');
      } else {
        showToast(`${cat.name}`);
      }
    }
    if (scrollViewRef.current) {
      scrollViewRef.current.scrollTo({ y: 0, animated: true });
    }
  };

  const activeCategoryName = useMemo(() => {
    const cat = SIDEBAR_CATEGORIES.find((c) => c.id === selectedCategory);
    return cat ? cat.name : 'Home';
  }, [selectedCategory]);

  const isFilteredView = selectedCategory !== '1' || searchQuery.trim().length > 0;

  const filteredProducts = useMemo(() => {
    const baseList = productService.getProductsBySidebarCategory(products, selectedCategory);
    return productService.searchProducts(searchQuery, { products: baseList });
  }, [products, selectedCategory, searchQuery]);

  const renderSectionProducts = (section) => {
    if (section.layout === 'row3' && section.items.length <= 3 && windowWidth >= 440) {
      return (
        <View style={styles.productsRow}>
          {section.items.map((item) => (
            <ProductCard
              key={`${section.key}-${item.id}`}
              item={item}
              isDeal={Boolean(section.isDeal)}
              isWishlisted={wishlistIds.has(item.id)}
              onPress={(productItem) => setDetailProduct(productItem)}
              onAddToCart={handleAddToCart}
              onToggleWishlist={handleToggleWishlist}
            />
          ))}
        </View>
      );
    }

    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.horizontalScroll}
        contentContainerStyle={styles.horizontalRow}
      >
        {section.items.map((item) => (
          <ProductCard
            key={`${section.key}-${item.id}`}
            item={item}
            isDeal={Boolean(section.isDeal)}
            isWishlisted={wishlistIds.has(item.id)}
            onPress={(productItem) => setDetailProduct(productItem)}
            onAddToCart={handleAddToCart}
            onToggleWishlist={handleToggleWishlist}
            fixedWidth={carouselCardWidth}
          />
        ))}
      </ScrollView>
    );
  };

  const renderTabContent = () => {
    if (activeTab === 'Explore') {
      return (
        <ExploreScreen
          onNotify={showToast}
          onPressProduct={(productItem) => setDetailProduct(productItem)}
        />
      );
    }

    if (activeTab === 'Cart') {
      return (
        <CartScreen
          onContinueShopping={() => navigateToTab('Home')}
          onProceedToCheckout={() => navigateToTab('Checkout')}
          onNotify={showToast}
        />
      );
    }

    if (activeTab === 'Checkout') {
      return (
        <CheckoutScreen
          onBackToCart={() => navigateToTab('Cart')}
          onOrderPlaced={() => navigateToTab('Profile')}
          onContinueToPayment={(draft) => {
            setCheckoutDraft(draft);
            navigateToTab('Payment');
          }}
          onContinueShopping={() => navigateToTab('Explore')}
          onNotify={showToast}
        />
      );
    }

    if (activeTab === 'Payment') {
      return (
        <PaymentScreen
          checkoutData={checkoutDraft}
          onBackToCheckout={() => navigateToTab('Checkout')}
          onOrderConfirmed={() => {
            setCheckoutDraft(null);
            navigateToTab('Profile');
          }}
          onContinueShopping={() => {
            setCheckoutDraft(null);
            navigateToTab('Explore');
          }}
          onNotify={showToast}
        />
      );
    }

    if (activeTab === 'Wishlist') {
      return (
        <WishlistScreen
          onBrowseCatalog={() => navigateToTab('Explore')}
          onNotify={showToast}
        />
      );
    }

    if (activeTab === 'Login') {
      return (
        <LoginScreen
          onNavigateToRegister={() => navigateToTab('Register')}
          onBack={() => navigateToTab('Profile')}
          onAuthSuccess={() => {
            const next = pendingRedirectRoute || 'Profile';
            setPendingRedirectRoute(null);
            navigateToTab(next);
          }}
          onNotify={showToast}
        />
      );
    }

    if (activeTab === 'Register') {
      return (
        <RegisterScreen
          onNavigateToLogin={() => navigateToTab('Login')}
          onBack={() => navigateToTab('Profile')}
          onAuthSuccess={() => {
            const next = pendingRedirectRoute || 'Profile';
            setPendingRedirectRoute(null);
            navigateToTab(next);
          }}
          onNotify={showToast}
        />
      );
    }

    if (activeTab === 'Profile') {
      return (
        <ProfileScreen
          onNavigateTab={(tab) => navigateToTab(tab)}
          onNotify={showToast}
        />
      );
    }

    return (
      <View style={styles.mainContainer}>
        {/* Left Vertical Category Sidebar (15 Categories) */}
        <Sidebar
          selectedCategory={selectedCategory}
          onSelectCategory={handleCategorySelect}
        />

        {/* Right Scrollable Content Column */}
        <View style={[styles.contentColumn, { backgroundColor: colors.background }]}>
          <ScrollView
            ref={scrollViewRef}
            showsVerticalScrollIndicator={false}
            style={styles.verticalScroll}
            contentContainerStyle={styles.scrollContent}
          >
            {/* 2. Search Bar */}
            <SearchBar
              value={searchQuery}
              onChangeText={setSearchQuery}
              onClear={() => setSearchQuery('')}
              onFilterPress={() => setActiveTab('Explore')}
            />

            {!isFilteredView ? (
              isLoading && products.length === 0 ? (
                <View style={styles.emptyContainer}>
                  <ActivityIndicator size="large" color={colors.primaryMedium} />
                  <Text style={[styles.emptyText, { marginTop: 10, color: colors.textMuted }]}>
                    Loading {selectedLocation.city} market catalog...
                  </Text>
                </View>
              ) : catalogError && products.length === 0 ? (
                <View style={styles.emptyContainer}>
                  <Text style={[styles.emptyTitle, { color: colors.textHeading }]}>Catalog Unavailable</Text>
                  <Text style={[styles.emptyText, { color: colors.textMuted }]}>{catalogError}</Text>
                  <TouchableOpacity
                    style={[
                      styles.resetFilterButton,
                      { marginTop: 12, backgroundColor: colors.brandTint, borderColor: colors.border },
                    ]}
                    onPress={refreshCatalog}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.resetFilterText, { color: colors.primaryMedium }]}>Retry</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  {/* 3. Hero Promotional Banner */}
                  <HeroBanner onShopNow={() => handleCategorySelect('2')} />

                  {/* 4 - 18. Complete Fruits, Vegetables, Dry Fruits, Combos, Best Sellers & Deals */}
                  {homepageSections.map((section) => (
                    <View key={section.key}>
                      <SectionHeader
                        title={section.title}
                        hasBolt={Boolean(section.hasBolt)}
                        onViewAll={() => handleCategorySelect(section.categoryId)}
                      />
                      {renderSectionProducts(section)}
                    </View>
                  ))}

                  {/* 19. Farm to Home Banner */}
                  <FarmBanner onKnowOurFarms={() => handleCategorySelect('5')} />
                </>
              )
            ) : (
              <>
                {/* Filtered Category / Search View */}
                <View style={styles.filteredHeaderRow}>
                  <View style={styles.filteredTitleBlock}>
                    <Text style={[styles.filteredTitle, { color: colors.textHeading }]}>
                      {searchQuery.trim().length > 0
                        ? `Search: "${searchQuery.trim()}"`
                        : activeCategoryName}
                    </Text>
                    <Text style={[styles.filteredCount, { color: colors.textSecondary }]}>
                      {filteredProducts.length}{' '}
                      {filteredProducts.length === 1 ? 'product' : 'products'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[
                      styles.resetFilterButton,
                      { backgroundColor: colors.brandTint, borderColor: colors.border },
                    ]}
                    onPress={() => {
                      setSelectedCategory('1');
                      setSearchQuery('');
                    }}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.resetFilterText, { color: colors.primaryMedium }]}>
                      Back to Home
                    </Text>
                  </TouchableOpacity>
                </View>

                {filteredProducts.length > 0 ? (
                  <View style={styles.productsGrid}>
                    {filteredProducts.map((item) => (
                      <View key={`filtered-${item.id}`} style={styles.gridItemWrapper}>
                        <ProductCard
                          item={item}
                          isDeal={Boolean(item.discount)}
                          isWishlisted={wishlistIds.has(item.id)}
                          onPress={(productItem) => setDetailProduct(productItem)}
                          onAddToCart={handleAddToCart}
                          onToggleWishlist={handleToggleWishlist}
                          fixedWidth={gridCardWidth}
                        />
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.emptyContainer}>
                    <Text style={[styles.emptyTitle, { color: colors.textHeading }]}>
                      No Products Found
                    </Text>
                    <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                      No fruits or vegetables match your current search or filter in {selectedLocation.city}.
                    </Text>
                  </View>
                )}
              </>
            )}

            {/* Bottom Spacing */}
            <View style={styles.bottomSpacer} />
          </ScrollView>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      {/* 1. Top Header */}
      <Header
        cartCount={totalItems}
        locationLabel={selectedLocation.label}
        onMenuPress={() => setActiveTab('Explore')}
        onLocationPress={() => setLocationModalVisible(true)}
        onNotificationPress={() => {
          setActiveTab('Home');
          handleCategorySelect('15');
        }}
        onCartPress={() => setActiveTab('Cart')}
      />

      {/* Toast Notification */}
      {toastMessage.length > 0 && (
        <View
          pointerEvents="none"
          style={[
            styles.toastContainer,
            { backgroundColor: isDark ? '#243c29f2' : '#111812ee' },
          ]}
        >
          <Text style={styles.toastText}>{toastMessage}</Text>
        </View>
      )}

      {/* Main Body */}
      {renderTabContent()}

      {/* 20. Fixed Bottom Navigation */}
      <BottomNav
        activeTab={
          activeTab === 'Checkout' || activeTab === 'Payment'
            ? 'Cart'
            : activeTab === 'Login' || activeTab === 'Register'
              ? 'Profile'
              : activeTab
        }
        cartCount={totalItems}
        wishlistCount={wishlistCount}
        onTabPress={(tab) => navigateToTab(tab)}
      />

      {/* Delivery Location Modal */}
      <LocationModal
        visible={locationModalVisible}
        locations={availableLocations}
        selectedLocationId={selectedLocation.id}
        isLiveSource={catalogMeta.isVerifiedLiveSource}
        backendConnected={Boolean(catalogMeta.backendConnected)}
        lastUpdatedAt={catalogMeta.lastUpdatedAt}
        onSelectLocation={(locId) => {
          const picked = availableLocations.find((l) => l.id === locId);
          setLocationById(locId);
          setLocationModalVisible(false);
          if (picked) {
            showToast(`Market switched to ${picked.label}`);
          }
        }}
        onClose={() => setLocationModalVisible(false)}
      />

      {/* Product Detail Modal */}
      {(() => {
        const activeDetailProduct = detailProduct
          ? getProductById(detailProduct.id) || detailProduct
          : null;
        return (
          <ProductDetailModal
            visible={Boolean(activeDetailProduct)}
            product={activeDetailProduct}
            isWishlisted={activeDetailProduct ? isWishlisted(activeDetailProduct.id) : false}
            isLiveSource={catalogMeta.isVerifiedLiveSource}
            backendConnected={Boolean(catalogMeta.backendConnected)}
            locationLabel={selectedLocation.label}
            onAddToCart={handleAddToCart}
            onToggleWishlist={handleToggleWishlist}
            onClose={() => setDetailProduct(null)}
          />
        );
      })()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden',
    backgroundColor: '#ffffff',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  mainContainer: {
    flex: 1,
    flexDirection: 'row',
    width: '100%',
    overflow: 'hidden',
  },
  contentColumn: {
    flex: 1,
    backgroundColor: '#ffffff',
    minWidth: 0,
    overflow: 'hidden',
  },
  verticalScroll: {
    flex: 1,
    width: '100%',
  },
  scrollContent: {
    paddingBottom: 20,
    width: '100%',
    maxWidth: '100%',
  },
  horizontalScroll: {
    width: '100%',
    flexGrow: 0,
  },
  productsRow: {
    flexDirection: 'row',
    paddingHorizontal: 5,
    justifyContent: 'space-between',
  },
  horizontalRow: {
    paddingHorizontal: 5,
    paddingBottom: 2,
    flexDirection: 'row',
  },
  productsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 5,
  },
  gridItemWrapper: {
    marginBottom: 8,
  },
  filteredHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 10,
  },
  filteredTitleBlock: {
    flex: 1,
    paddingRight: 8,
  },
  filteredTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0e2b14',
    letterSpacing: -0.3,
  },
  filteredCount: {
    fontSize: 11.5,
    color: '#4f5e52',
    marginTop: 1,
  },
  resetFilterButton: {
    backgroundColor: '#f0f7e6',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#cfe2c0',
  },
  resetFilterText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1c5228',
  },
  emptyContainer: {
    padding: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0d3c0e',
    marginBottom: 4,
  },
  emptyText: {
    fontSize: 12.5,
    color: '#738176',
    textAlign: 'center',
  },
  bottomSpacer: {
    height: 14,
  },
  toastContainer: {
    position: 'absolute',
    bottom: 86,
    left: '15%',
    right: '15%',
    backgroundColor: '#111812ee',
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 16,
    zIndex: 999,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 6,
  },
  toastText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '600',
  },
});
