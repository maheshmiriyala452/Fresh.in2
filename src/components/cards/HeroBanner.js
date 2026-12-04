import React from 'react';
import { View, StyleSheet, TouchableOpacity, Image } from 'react-native';

export default function HeroBanner({ onShopNow }) {
  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Image
          source={require('../../../assets/banners/hero_banner.png')}
          style={styles.bannerImage}
          resizeMode="cover"
        />
        {/* Interactive Shop Now Tap Area */}
        <TouchableOpacity
          style={styles.shopNowTapArea}
          activeOpacity={0.8}
          onPress={onShopNow}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 4,
  },
  card: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#1b4020',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
    elevation: 4,
    position: 'relative',
    aspectRatio: 462 / 208,
    width: '100%',
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  shopNowTapArea: {
    position: 'absolute',
    left: '4%',
    bottom: '8%',
    width: '32%',
    height: '24%',
    borderRadius: 20,
  },
});
