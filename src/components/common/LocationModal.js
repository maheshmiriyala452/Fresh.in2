import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { detectCurrentLocationAsync } from '../../services/checkoutService';

export default function LocationModal({
  visible,
  locations = [],
  selectedLocationId,
  isLiveSource = false,
  backendConnected = false,
  lastUpdatedAt = null,
  onSelectLocation,
  onClose,
}) {
  const { colors, isDark } = useTheme();
  const [detectingGps, setDetectingGps] = useState(false);
  const [detectingLabel, setDetectingLabel] = useState('Detecting GPS location...');
  const [gpsFeedback, setGpsFeedback] = useState(null);

  const updatedLabel = lastUpdatedAt
    ? `Updated ${new Date(lastUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : null;

  const handleDetectMarket = async () => {
    setDetectingGps(true);
    setDetectingLabel('Checking browser location permission...');
    setGpsFeedback(null);
    const res = await detectCurrentLocationAsync({
      onStatusChange: (status) => {
        if (status?.message) setDetectingLabel(status.message);
      },
    });
    setDetectingGps(false);

    const hasActualCoords =
      res?.ok &&
      Number.isFinite(res?.coords?.latitude) &&
      Number.isFinite(res?.coords?.longitude);

    if (hasActualCoords && res.nearestMarket) {
      const matched = locations.find((l) => l.id === res.nearestMarket.id);
      if (matched && onSelectLocation) {
        onSelectLocation(matched.id);
        onClose && onClose();
        return;
      }
      setGpsFeedback({
        ok: true,
        text: `GPS detected near ${res.detectedAddress?.city || res.nearestMarket.city} (${res.nearestMarket.distanceKm} km from hub).`,
        instructions: null,
      });
    } else {
      setGpsFeedback({
        ok: false,
        text: res?.error || 'Could not detect GPS location. Choose your market manually below.',
        instructions: res?.instructions || null,
      });
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, { backgroundColor: colors.modalBackdrop }]}>
        <View style={[styles.sheet, { backgroundColor: colors.cardBg, borderWidth: isDark ? 1 : 0, borderColor: colors.border }]}>
          <View style={styles.headerRow}>
            <View style={styles.titleWrap}>
              <Text style={[styles.title, { color: colors.textHeading }]}>Select Delivery Market</Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                {backendConnected
                  ? isLiveSource
                    ? `Live supplier inventory${updatedLabel ? ` • ${updatedLabel}` : ''}`
                    : `Connected catalog backend${updatedLabel ? ` • ${updatedLabel}` : ''}`
                  : 'Dev sample availability & pricing (not live)'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: colors.brandTint }]}
              activeOpacity={0.7}
              accessibilityLabel="Close location modal"
            >
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[
              styles.gpsActionBtn,
              { backgroundColor: colors.brandTint, borderColor: colors.border },
            ]}
            onPress={handleDetectMarket}
            disabled={detectingGps}
            activeOpacity={0.8}
            accessibilityLabel="Detect Nearest Delivery Market via GPS"
          >
            {detectingGps ? (
              <ActivityIndicator size="small" color={colors.primaryMedium} style={styles.locIcon} />
            ) : (
              <Ionicons name="navigate" size={18} color={colors.primaryMedium} style={styles.locIcon} />
            )}
            <Text style={[styles.gpsActionText, { color: colors.textHeading }]}>
              {detectingGps ? detectingLabel : 'Use Current GPS Location'}
            </Text>
          </TouchableOpacity>

          {gpsFeedback ? (
            <View
              style={[
                styles.feedbackBox,
                {
                  backgroundColor: gpsFeedback.ok ? colors.successBg : colors.dangerBg,
                  borderColor: gpsFeedback.ok ? colors.successBorder : colors.dangerBorder,
                },
              ]}
            >
              <Text
                style={[
                  styles.feedbackText,
                  { color: gpsFeedback.ok ? colors.successText : colors.dangerText },
                ]}
              >
                {gpsFeedback.text}
              </Text>
              {!gpsFeedback.ok && gpsFeedback.instructions ? (
                <Text selectable style={[styles.feedbackInstructions, { color: colors.textSecondary }]}>
                  {gpsFeedback.instructions}
                </Text>
              ) : null}
              {!gpsFeedback.ok ? (
                <TouchableOpacity
                  style={[styles.retryInlineBtn, { backgroundColor: '#1c5228' }]}
                  onPress={handleDetectMarket}
                  disabled={detectingGps}
                  activeOpacity={0.8}
                  accessibilityLabel="Retry Location"
                >
                  <Ionicons name="refresh-outline" size={13} color="#ffffff" style={{ marginRight: 4 }} />
                  <Text style={styles.retryInlineText}>Retry Location</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {locations.map((loc) => {
              const isSelected = loc.id === selectedLocationId;
              return (
                <TouchableOpacity
                  key={loc.id}
                  style={[
                    styles.locRow,
                    { backgroundColor: colors.surface, borderColor: colors.cardBorder },
                    isSelected && {
                      backgroundColor: colors.brandTint,
                      borderColor: colors.primaryMedium,
                    },
                  ]}
                  onPress={() => {
                    onSelectLocation && onSelectLocation(loc.id);
                    onClose && onClose();
                  }}
                  activeOpacity={0.75}
                >
                  <Ionicons
                    name={isSelected ? 'location' : 'location-outline'}
                    size={20}
                    color={isSelected ? colors.primaryMedium : colors.textSecondary}
                    style={styles.locIcon}
                  />
                  <View style={styles.locText}>
                    <Text
                      style={[
                        styles.locLabel,
                        { color: isSelected ? colors.textHeading : colors.textPrimary },
                      ]}
                    >
                      {loc.label}
                    </Text>
                    <Text style={[styles.locHub, { color: colors.textSecondary }]}>{loc.hubName}</Text>
                  </View>
                  {isSelected && (
                    <Ionicons name="checkmark-circle" size={20} color={colors.primaryMedium} />
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 18, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 380,
    maxHeight: '75%',
    backgroundColor: '#ffffff',
    borderRadius: 22,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 10,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  titleWrap: {
    flex: 1,
    paddingRight: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0d3c0e',
  },
  subtitle: {
    fontSize: 11.5,
    color: '#657267',
    marginTop: 2,
  },
  closeBtn: {
    padding: 4,
    borderRadius: 14,
    backgroundColor: '#f0f7e6',
  },
  gpsActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  gpsActionText: {
    fontSize: 13,
    fontWeight: '800',
  },
  feedbackBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 9,
    marginBottom: 10,
  },
  feedbackText: {
    fontSize: 12,
    fontWeight: '600',
  },
  feedbackInstructions: {
    fontSize: 11,
    lineHeight: 15,
    marginTop: 5,
  },
  retryInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 7,
  },
  retryInlineText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  list: {
    flexGrow: 0,
  },
  locRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#edf1ed',
    marginBottom: 8,
    backgroundColor: '#ffffff',
  },
  locRowSelected: {
    backgroundColor: '#f0f7e6',
    borderColor: '#1c5228',
  },
  locIcon: {
    marginRight: 10,
  },
  locText: {
    flex: 1,
  },
  locLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111812',
  },
  locLabelSelected: {
    color: '#0d3c0e',
  },
  locHub: {
    fontSize: 11.5,
    color: '#657267',
    marginTop: 1,
  },
});
