import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  StatusBar,
  Platform,
  TouchableOpacity,
  ActivityIndicator,
  useWindowDimensions,
  Linking,
  BackHandler,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Header from '../components/common/Header';
import NotificationPanel from '../components/common/NotificationPanel';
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
import ForgotPasswordScreen from './ForgotPasswordScreen';
import ResetPasswordScreen from './ResetPasswordScreen';
import { SIDEBAR_CATEGORIES } from '../data/productsData';
import { productService } from '../services/productService';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useCatalog } from '../context/CatalogContext';
import { useTheme } from '../context/ThemeContext';
import { useUserProfile } from '../context/UserProfileContext';
import {
  resolveNavigationWithAuthGuard,
  resolveWebAuthUrlIntent,
} from '../navigation/authNavigationGuard';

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
  const [notificationPanelOpen, setNotificationPanelOpen] = useState(false);
  const [headerOffsetTop, setHeaderOffsetTop] = useState(74);
  const [notifications] = useState([]);
  const [detailProduct, setDetailProduct] = useState(null);
  const [resetLinkToken, setResetLinkToken] = useState(null);
  const [forgotBanner, setForgotBanner] = useState(null);
  const [loginBanner, setLoginBanner] = useState(null);

  const navigateToTab = useCallback(
    (targetRoute, options = {}) => {
      setNotificationPanelOpen(false);
      const hasToken =
        options.hasResetToken !== undefined ? options.hasResetToken : Boolean(resetLinkToken);
      const decision = resolveNavigationWithAuthGuard({
        targetRoute,
        isAuthenticated,
        hasResetTokenOrVerification: hasToken,
      });
      if (!decision.allowed && decision.redirectRoute) {
        if (decision.requiresResetVerification) {
          setResetLinkToken(null);
          setForgotBanner({
            type: 'error',
            text:
              decision.securityMessage ||
              'A valid password reset link is required before opening the Reset Password screen.',
          });
          setActiveTab(decision.redirectRoute);
          return;
        }
        setPendingRedirectRoute(decision.intendedRoute);
        setActiveTab(decision.redirectRoute);
        return;
      }

      if (!['ResetPassword', 'ChangePassword'].includes(decision.targetRoute) && resetLinkToken) {
        setResetLinkToken(null);
      }
      if (decision.targetRoute !== 'Login') {
        setLoginBanner(null);
      }
      if (decision.targetRoute !== 'ForgotPassword' && !options.preserveForgotBanner) {
        setForgotBanner(null);
      }

      setActiveTab(decision.targetRoute);
      if (
        productService.isLiveConfigured() &&
        ['Home', 'Explore', 'Cart', 'Checkout', 'Wishlist'].includes(decision.targetRoute)
      ) {
        refreshCatalog({ silent: true });
      }
    },
    [resetLinkToken, isAuthenticated, refreshCatalog]
  );

  const applyDeepLinkIntent = useCallback(
    (intent, onCleanBrowserUrl) => {
      if (!intent) return;
      if (intent.resetLinkToken) {
        if (onCleanBrowserUrl) onCleanBrowserUrl();
        setResetLinkToken(intent.resetLinkToken);
        navigateToTab('ResetPassword', { hasResetToken: true });
        return;
      }
      if (intent.blockedDirectResetAccess) {
        if (onCleanBrowserUrl) onCleanBrowserUrl();
        setResetLinkToken(null);
        navigateToTab('ResetPassword', { hasResetToken: false });
        return;
      }
      if (intent.targetRoute) {
        navigateToTab(intent.targetRoute);
      }
    },
    [navigateToTab]
  );

  // Enforce Web URL & native deep-link handling for email reset links and block direct ResetPassword access
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const inspectBrowserUrl = () => {
        const intent = resolveWebAuthUrlIntent({
          pathname: window.location?.pathname,
          hash: window.location?.hash,
          search: window.location?.search,
        });
        applyDeepLinkIntent(intent, () => {
          if (typeof window.history?.replaceState === 'function') {
            window.history.replaceState(null, '', '/');
          }
        });
      };

      inspectBrowserUrl();
      window.addEventListener('popstate', inspectBrowserUrl);
      window.addEventListener('hashchange', inspectBrowserUrl);
      return () => {
        window.removeEventListener('popstate', inspectBrowserUrl);
        window.removeEventListener('hashchange', inspectBrowserUrl);
      };
    }

    const handleNativeUrl = (rawUrl) => {
      if (!rawUrl) return;
      try {
        const parsed = new URL(rawUrl);
        const intent = resolveWebAuthUrlIntent({
          pathname: parsed.pathname,
          hash: parsed.hash,
          search: parsed.search,
        });
        applyDeepLinkIntent(intent);
      } catch (_err) {
        // Ignore malformed external URLs safely
      }
    };

    if (Linking && typeof Linking.getInitialURL === 'function') {
      Linking.getInitialURL().then(handleNativeUrl).catch(() => {});
    }
    const sub =
      Linking && typeof Linking.addEventListener === 'function'
        ? Linking.addEventListener('url', ({ url }) => handleNativeUrl(url))
        : null;

    return () => {
      if (sub && typeof sub.remove === 'function') sub.remove();
    };
  }, [applyDeepLinkIntent]);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (notificationPanelOpen) {
        setNotificationPanelOpen(false);
        return true;
      }
      if (detailProduct) {
        setDetailProduct(null);
        return true;
      }
      if (locationModalVisible) {
        setLocationModalVisible(false);
        return true;
      }
      if (activeTab === 'Payment') {
        navigateToTab('Checkout');
        return true;
      }
      if (activeTab === 'Checkout') {
        navigateToTab('Cart');
        return true;
      }
      if (['ForgotPassword', 'ResetPassword', 'ChangePassword', 'Register'].includes(activeTab)) {
        setResetLinkToken(null);
        navigateToTab('Login');
        return true;
      }
      if (activeTab === 'Login') {
        navigateToTab('Profile');
        return true;
      }
      if (activeTab !== 'Home') {
        navigateToTab('Home');
        return true;
      }
      if (selectedCategory !== '1' || searchQuery.trim().length > 0) {
        setSelectedCategory('1');
        setSearchQuery('');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [
    notificationPanelOpen,
    detailProduct,
    locationModalVisible,
    activeTab,
    selectedCategory,
    searchQuery,
    navigateToTab,
  ]);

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
          initialBanner={loginBanner}
          onNavigateToRegister={() => navigateToTab('Register')}
          onNavigateToForgotPassword={() => navigateToTab('ForgotPassword')}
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

    if (activeTab === 'ForgotPassword') {
      return (
        <ForgotPasswordScreen
          initialBanner={forgotBanner}
          onNavigateToLogin={() => {
            setResetLinkToken(null);
            navigateToTab('Login');
          }}
          onBack={() => navigateToTab('Login')}
          onNotify={showToast}
        />
      );
    }

    if (activeTab === 'ResetPassword' || activeTab === 'ChangePassword') {
      return (
        <ResetPasswordScreen
          resetLinkToken={resetLinkToken}
          onUnauthorizedRedirect={() => {
            setResetLinkToken(null);
            setForgotBanner(null);
            setActiveTab('ForgotPassword');
          }}
          onConsumeResetToken={() => setResetLinkToken(null)}
          onResetSuccessRedirectToLogin={() => {
            setResetLinkToken(null);
            setLoginBanner({
              type: 'success',
              text: 'Your password has been changed successfully. Sign in with your new password.',
            });
            setActiveTab('Login');
          }}
          onNavigateToLogin={() => {
            setResetLinkToken(null);
            navigateToTab('Login');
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
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      {/* 1. Top Header */}
      <View
        onLayout={(e) => {
          const bottom = e.nativeEvent.layout.y + e.nativeEvent.layout.height;
          if (bottom > 0 && bottom !== headerOffsetTop) {
            setHeaderOffsetTop(bottom);
          }
        }}
      >
        <Header
          cartCount={totalItems}
          unreadCount={notifications.length}
          notificationOpen={notificationPanelOpen}
          locationLabel={selectedLocation.label}
          onMenuPress={() => {
            setNotificationPanelOpen(false);
            setActiveTab('Explore');
          }}
          onLocationPress={() => {
            setNotificationPanelOpen(false);
            setLocationModalVisible(true);
          }}
          onNotificationPress={() => setNotificationPanelOpen((prev) => !prev)}
          onCartPress={() => {
            setNotificationPanelOpen(false);
            setActiveTab('Cart');
          }}
        />
      </View>

      {/* Responsive Notification Panel */}
      <NotificationPanel
        visible={notificationPanelOpen}
        notifications={notifications}
        backendConnected={Boolean(catalogMeta?.backendConnected)}
        topOffset={headerOffsetTop}
        onClose={() => setNotificationPanelOpen(false)}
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
            : activeTab === 'Login' ||
                activeTab === 'Register' ||
                activeTab === 'ForgotPassword' ||
                activeTab === 'ResetPassword' ||
                activeTab === 'ChangePassword'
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
