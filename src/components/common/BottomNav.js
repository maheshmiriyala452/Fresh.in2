import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';

export default function BottomNav({
  activeTab = 'Home',
  cartCount = 0,
  wishlistCount = 0,
  onTabPress,
}) {
  const { colors } = useTheme();
  const tabs = [
    { name: 'Home', icon: 'home', isCustomHome: true },
    { name: 'Explore', icon: 'grid-outline', activeIcon: 'grid' },
    { name: 'Cart', icon: 'cart-outline', activeIcon: 'cart', badge: cartCount },
    { name: 'Wishlist', icon: 'heart-outline', activeIcon: 'heart', badge: wishlistCount },
    { name: 'Profile', icon: 'person-outline', activeIcon: 'person' },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.navBg }]}>
      <View style={styles.content}>
        {tabs.map((tab) => {
          const isActive = activeTab === tab.name;

          if (isActive) {
            return (
              <TouchableOpacity
                key={tab.name}
                style={[styles.activePill, { backgroundColor: colors.navActivePill }]}
                activeOpacity={0.85}
                onPress={() => onTabPress && onTabPress(tab.name)}
                accessibilityRole="button"
                accessibilityLabel={`Tab ${tab.name}`}
              >
                <Ionicons name={tab.activeIcon || tab.icon} size={24} color={colors.navActiveText} />
                <Text style={[styles.activeText, { color: colors.navActiveText }]}>{tab.name}</Text>
              </TouchableOpacity>
            );
          }

          return (
            <TouchableOpacity
              key={tab.name}
              style={styles.tabButton}
              activeOpacity={0.7}
              onPress={() => onTabPress && onTabPress(tab.name)}
              accessibilityRole="button"
              accessibilityLabel={`Tab ${tab.name}`}
            >
              <View style={styles.iconWrapper}>
                <Ionicons
                  name={tab.icon}
                  size={24}
                  color="#ffffff"
                />
                {Boolean(tab.badge && tab.badge > 0) ? (
                  <View style={styles.cartBadge}>
                    <Text style={styles.cartBadgeText}>{tab.badge}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.tabLabel}>{tab.name}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#0d3c0e',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 24 : 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 8,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 56,
  },
  activePill: {
    backgroundColor: '#d2fb64',
    borderRadius: 20,
    paddingHorizontal: 14,
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
  },
  activeText: {
    color: '#0d3c0e',
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 2,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
  },
  iconWrapper: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 3,
  },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#ff283d',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  cartBadgeText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '800',
  },
});
