import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';

export default function SectionHeader({ title, hasBolt = false, onViewAll }) {
  const { colors } = useTheme();

  return (
    <View style={styles.container}>
      <View style={styles.titleRow}>
        {hasBolt && (
          <Ionicons name="flash" size={18} color={colors.boltOrange} style={styles.boltIcon} />
        )}
        <Text style={[styles.titleText, { color: colors.textHeading }]}>{title}</Text>
      </View>
      <TouchableOpacity
        style={styles.viewAllRow}
        activeOpacity={0.7}
        onPress={onViewAll}
      >
        <Text style={[styles.viewAllText, { color: colors.primaryMedium }]}>View All</Text>
        <Ionicons name="arrow-forward" size={14} color={colors.primaryMedium} style={styles.arrowIcon} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  boltIcon: {
    marginRight: 4,
  },
  titleText: {
    fontSize: 17.5,
    fontWeight: '800',
    color: '#0e2b14',
    letterSpacing: -0.3,
  },
  viewAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  viewAllText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#156e29',
    marginRight: 2,
  },
  arrowIcon: {
    marginTop: 1,
  },
});
