import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SIDEBAR_CATEGORIES } from '../../data/fruitsData';
import { useTheme } from '../../context/ThemeContext';

export default function Sidebar({ selectedCategory = '1', onSelectCategory }) {
  const { width } = useWindowDimensions();
  const isCompact = width < 430;
  const { colors } = useTheme();

  return (
    <View
      style={[
        styles.container,
        isCompact && styles.containerCompact,
        { backgroundColor: colors.sidebarBg },
      ]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {SIDEBAR_CATEGORIES.map((item) => {
          const isSelected = selectedCategory === item.id;

          return (
            <TouchableOpacity
              key={item.id}
              style={[
                styles.categoryItem,
                isCompact && styles.categoryItemCompact,
                isSelected && styles.categoryItemSelected,
              ]}
              activeOpacity={0.75}
              onPress={() => onSelectCategory && onSelectCategory(item.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={item.name}
            >
              <View style={styles.iconBox}>
                <Ionicons
                  name={item.icon}
                  size={21}
                  color={isSelected ? '#ffffff' : colors.primaryMedium}
                />
              </View>
              <Text
                style={[
                  styles.itemLabel,
                  { color: colors.textPrimary },
                  isSelected && styles.itemLabelSelected,
                ]}
                numberOfLines={2}
              >
                {item.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: 90,
    backgroundColor: '#f0f7e6',
    borderTopRightRadius: 28,
    overflow: 'hidden',
    paddingTop: 8,
  },
  containerCompact: {
    width: 78,
  },
  scrollContent: {
    alignItems: 'center',
    paddingHorizontal: 5,
    paddingBottom: 24,
  },
  categoryItem: {
    width: 78,
    minHeight: 56,
    paddingVertical: 6,
    paddingHorizontal: 3,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  categoryItemCompact: {
    width: 68,
  },
  categoryItemSelected: {
    backgroundColor: '#1c5228',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 3,
  },
  iconBox: {
    width: 28,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemLabel: {
    fontSize: 10.2,
    fontWeight: '700',
    color: '#111812',
    marginTop: 3,
    textAlign: 'center',
    lineHeight: 12.5,
  },
  itemLabelSelected: {
    color: '#ffffff',
  },
});
