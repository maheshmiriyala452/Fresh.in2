import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';

export default function Header({
  cartCount = 0,
  unreadCount = 0,
  notificationOpen = false,
  locationLabel = 'Hyderabad, TS',
  onMenuPress,
  onLocationPress,
  onNotificationPress,
  onCartPress,
}) {
  const { width } = useWindowDimensions();
  const isCompact = width < 430;
  const { colors, isDark } = useTheme();

  return (
    <View
      style={[
        styles.container,
        isCompact && styles.containerCompact,
        { backgroundColor: colors.background, borderBottomWidth: isDark ? 1 : 0, borderBottomColor: colors.divider },
      ]}
    >
      {/* Hamburger Menu */}
      <TouchableOpacity style={styles.menuButton} activeOpacity={0.7} onPress={onMenuPress}>
        <View style={styles.hamburger}>
          <View style={[styles.hamburgerLine, { backgroundColor: colors.textPrimary }]} />
          <View style={[styles.hamburgerLine, { backgroundColor: colors.textPrimary }]} />
          <View style={[styles.hamburgerLine, { backgroundColor: colors.textPrimary }]} />
        </View>
      </TouchableOpacity>

      {/* Fresh.in Logo */}
      <View
        style={[
          styles.logoContainer,
          isCompact && styles.logoContainerCompact,
          isDark && { backgroundColor: '#eef5ef', borderRadius: 10, paddingHorizontal: 4, paddingVertical: 2 },
        ]}
      >
        <Image
          source={require('../../../assets/icons/fresh_in_logo.png')}
          style={styles.logoImage}
          resizeMode="contain"
        />
      </View>

      {/* Delivery Location */}
      <TouchableOpacity style={styles.locationContainer} activeOpacity={0.7} onPress={onLocationPress}>
        <Ionicons
          name="location-sharp"
          size={isCompact ? 17 : 20}
          color={isDark ? colors.primaryMedium : '#258632'}
          style={styles.pinIcon}
        />
        <View style={styles.locationTextContainer}>
          <Text style={[styles.deliverToText, { color: colors.textSecondary }]}>Deliver to</Text>
          <View style={styles.locationRow}>
            <Text
              style={[
                styles.locationCity,
                isCompact && styles.locationCityCompact,
                { color: colors.textPrimary },
              ]}
              numberOfLines={1}
            >
              {locationLabel}
            </Text>
            <Ionicons name="chevron-down" size={14} color={colors.textPrimary} style={styles.chevronIcon} />
          </View>
        </View>
      </TouchableOpacity>

      {/* Right Icons: Bell & Cart */}
      <View style={styles.rightIconsContainer}>
        {/* Notification Bell (only shows unread dot when genuine unread notifications exist) */}
        <TouchableOpacity
          style={[
            styles.iconButton,
            isCompact && styles.iconButtonCompact,
            notificationOpen && { backgroundColor: colors.brandTint, borderRadius: 12 },
          ]}
          activeOpacity={0.7}
          onPress={onNotificationPress}
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          accessibilityState={{ expanded: Boolean(notificationOpen) }}
        >
          <Ionicons
            name={notificationOpen ? 'notifications' : 'notifications-outline'}
            size={isCompact ? 22 : 25}
            color={notificationOpen ? colors.primaryMedium : colors.textPrimary}
          />
          {unreadCount > 0 && (
            <View style={[styles.notificationDot, { backgroundColor: colors.badgeRed }]} />
          )}
        </TouchableOpacity>

        {/* Shopping Cart with Green Badge */}
        <TouchableOpacity style={[styles.iconButton, isCompact && styles.iconButtonCompact]} activeOpacity={0.7} onPress={onCartPress}>
          <Ionicons name="cart-outline" size={isCompact ? 23 : 26} color={colors.textPrimary} />
          {cartCount > 0 && (
            <View style={[styles.cartBadge, { backgroundColor: colors.cartHeaderBadge }]}>
              <Text style={styles.cartBadgeText}>{cartCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: '#ffffff',
    height: 74,
  },
  containerCompact: {
    paddingHorizontal: 10,
  },
  menuButton: {
    paddingVertical: 6,
    paddingRight: 4,
  },
  hamburger: {
    width: 22,
    height: 16,
    justifyContent: 'space-between',
  },
  hamburgerLine: {
    width: 22,
    height: 2.8,
    backgroundColor: '#111812',
    borderRadius: 2,
  },
  logoContainer: {
    height: 44,
    width: 142,
    flexShrink: 1,
    justifyContent: 'center',
  },
  logoContainerCompact: {
    width: 108,
    height: 38,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  pinIcon: {
    marginRight: 4,
  },
  locationTextContainer: {
    justifyContent: 'center',
  },
  deliverToText: {
    fontSize: 11,
    color: '#4f5e52',
    fontWeight: '500',
    lineHeight: 13,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  locationCity: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111812',
    letterSpacing: -0.2,
  },
  locationCityCompact: {
    fontSize: 11.5,
  },
  chevronIcon: {
    marginLeft: 3,
  },
  rightIconsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconButton: {
    marginLeft: 10,
    padding: 3,
    position: 'relative',
  },
  iconButtonCompact: {
    marginLeft: 6,
  },
  notificationDot: {
    position: 'absolute',
    top: 2,
    right: 4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ff283d',
  },
  cartBadge: {
    position: 'absolute',
    top: -1,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#1b792b',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  cartBadgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
});
