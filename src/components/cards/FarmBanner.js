import React from 'react';
import { View, StyleSheet, TouchableOpacity, Image } from 'react-native';

export default function FarmBanner({ onKnowOurFarms }) {
  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Image
          source={require('../../../assets/banners/farm_banner.png')}
          style={styles.bannerImage}
          resizeMode="cover"
        />
        {/* Interactive Button Tap Area */}
        <TouchableOpacity
          style={styles.buttonTapArea}
          activeOpacity={0.8}
          onPress={onKnowOurFarms}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 4,
  },
  card: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#bde3b3',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    position: 'relative',
    aspectRatio: 466 / 134,
    width: '100%',
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  buttonTapArea: {
    position: 'absolute',
    left: '4%',
    bottom: '12%',
    width: '38%',
    height: '35%',
    borderRadius: 20,
  },
});
