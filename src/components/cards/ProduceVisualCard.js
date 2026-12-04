import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';

const VISUAL_THEMES = {
  Berries: { bg: '#fdf2f8', border: '#fbcfe8', accent: '#be185d', icon: 'heart-outline' },
  'Citrus Fruits': { bg: '#fff7ed', border: '#fed7aa', accent: '#c2410c', icon: 'sunny-outline' },
  'Exotic Fruits': { bg: '#f5f3ff', border: '#ddd6fe', accent: '#6d28d9', icon: 'sparkles-outline' },
  'Imported Fruits': { bg: '#eff6ff', border: '#bfdbfe', accent: '#1d4ed8', icon: 'airplane-outline' },
  'Tropical Fruits': { bg: '#fefce8', border: '#fef08a', accent: '#a16207', icon: 'sunny-outline' },
  'Regional Fruits': { bg: '#f0fdf4', border: '#bbf7d0', accent: '#15803d', icon: 'leaf-outline' },
  'Leafy Vegetables': { bg: '#ecfdf5', border: '#a7f3d0', accent: '#047857', icon: 'flower-outline' },
  Gourds: { bg: '#f3faef', border: '#cfe8c7', accent: '#1b5a28', icon: 'nutrition-outline' },
  'Root Vegetables': { bg: '#fffbeb', border: '#fde68a', accent: '#92400e', icon: 'layers-outline' },
  'Beans and Legumes': { bg: '#f0fdf4', border: '#bbf7d0', accent: '#166534', icon: 'grid-outline' },
  'Regional Vegetables': { bg: '#f3faef', border: '#cfe8c7', accent: '#1b5a28', icon: 'basket-outline' },
};

const DEFAULT_FRUIT_THEME = {
  bg: '#f2f9ee',
  border: '#d3e8ca',
  accent: '#1b5a28',
  icon: 'nutrition-outline',
};

const DEFAULT_VEG_THEME = {
  bg: '#eef8f2',
  border: '#c5e6d3',
  accent: '#14532d',
  icon: 'leaf-outline',
};

export default function ProduceVisualCard({ item, variant = 'card' }) {
  const { isDark, colors } = useTheme();
  const baseTheme =
    VISUAL_THEMES[item?.subcategory] ||
    (item?.category === 'Vegetables' ? DEFAULT_VEG_THEME : DEFAULT_FRUIT_THEME);

  const theme = isDark
    ? {
        bg: colors.surfaceAlt,
        border: colors.border,
        accent: colors.primaryMedium,
        icon: baseTheme.icon,
      }
    : baseTheme;

  const isThumb = variant === 'thumb';
  const isDetail = variant === 'detail';
  const shortTag = (item?.subcategory || item?.category || 'Fresh').toUpperCase();

  if (isThumb) {
    return (
      <View
        style={[
          styles.thumbContainer,
          { backgroundColor: theme.bg, borderColor: theme.border },
        ]}
      >
        <Ionicons name={theme.icon} size={24} color={theme.accent} />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        isDetail && styles.detailContainer,
        { backgroundColor: theme.bg, borderColor: theme.border },
      ]}
    >
      <View
        style={[
          styles.iconCircle,
          isDetail && styles.detailIconCircle,
          isDark && { backgroundColor: colors.cardBg },
        ]}
      >
        <Ionicons name={theme.icon} size={isDetail ? 40 : 24} color={theme.accent} />
      </View>
      <Text
        style={[styles.badgeText, isDetail && styles.detailBadgeText, { color: theme.accent }]}
        numberOfLines={1}
      >
        {shortTag}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  detailContainer: {
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  thumbContainer: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#ffffffd9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  detailIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    marginBottom: 8,
  },
  badgeText: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  detailBadgeText: {
    fontSize: 11,
  },
});
