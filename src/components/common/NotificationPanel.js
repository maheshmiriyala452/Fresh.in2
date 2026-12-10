import React, { useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';

/**
 * Responsive customer notification dropdown/panel anchored below the Top Header.
 * Displays real notifications when connected or an honest empty state ("No notifications yet.").
 */
export default function NotificationPanel({
  visible = false,
  notifications = [],
  backendConnected = false,
  topOffset = 74,
  onClose,
}) {
  const { width } = useWindowDimensions();
  const { colors, isDark } = useTheme();
  const isCompact = width < 520;

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') {
      return undefined;
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [visible, onClose]);

  if (!visible) return null;

  const list = Array.isArray(notifications) ? notifications : [];

  return (
    <View style={[styles.overlayRoot, { top: topOffset }]} pointerEvents="box-none">
      {/* Click-outside backdrop below Header */}
      <Pressable
        style={[
          styles.backdrop,
          { backgroundColor: isDark ? 'rgba(0,0,0,0.32)' : 'rgba(13,60,14,0.12)' },
        ]}
        onPress={onClose}
        accessibilityLabel="Close notifications overlay"
      />

      {/* Panel Container */}
      <View
        accessibilityRole="menu"
        accessibilityLabel="Notifications panel"
        style={[
          styles.panelCard,
          isCompact ? styles.panelCompact : styles.panelDesktop,
          {
            backgroundColor: colors.cardBg,
            borderColor: colors.cardBorder,
            shadowColor: '#000000',
          },
        ]}
      >
        <View style={[styles.panelHeader, { borderBottomColor: colors.divider }]}>
          <View style={styles.headerTitleRow}>
            <View style={[styles.bellCircle, { backgroundColor: colors.brandTint }]}>
              <Ionicons name="notifications-outline" size={16} color={colors.primaryMedium} />
            </View>
            <Text style={[styles.panelTitle, { color: colors.textHeading }]}>Notifications</Text>
          </View>
          <TouchableOpacity
            onPress={onClose}
            activeOpacity={0.7}
            accessibilityLabel="Close Notifications"
            style={[styles.closeBtn, { backgroundColor: colors.surfaceAlt }]}
          >
            <Ionicons name="close" size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {list.length === 0 ? (
          <View style={styles.emptyBody}>
            <View style={[styles.emptyIconCircle, { backgroundColor: colors.brandTint }]}>
              <Ionicons
                name="notifications-off-outline"
                size={26}
                color={colors.primaryMedium}
              />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.textHeading }]}>
              No notifications yet.
            </Text>
            <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
              {backendConnected
                ? 'Order status alerts and Fresh.in updates will appear here as they arrive.'
                : 'Live order alerts and personalized offers will appear here once backend notifications are connected.'}
            </Text>
          </View>
        ) : (
          <View style={styles.listBody}>
            {list.map((item, idx) => (
              <View
                key={item.id || `notif-${idx}`}
                style={[
                  styles.notifRow,
                  idx < list.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: colors.divider,
                  },
                ]}
              >
                <Text style={[styles.notifTitle, { color: colors.textHeading }]}>
                  {item.title}
                </Text>
                {item.message ? (
                  <Text style={[styles.notifMessage, { color: colors.textSecondary }]}>
                    {item.message}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlayRoot: {
    position: 'absolute',
    top: 74,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 60,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  panelCard: {
    position: 'absolute',
    top: 8,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 10,
  },
  panelDesktop: {
    right: 16,
    width: 340,
    maxWidth: '92%',
  },
  panelCompact: {
    left: 12,
    right: 12,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bellCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panelTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBody: {
    paddingHorizontal: 18,
    paddingVertical: 24,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptySubtitle: {
    marginTop: 5,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
  },
  listBody: {
    maxHeight: 320,
  },
  notifRow: {
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  notifTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  notifMessage: {
    marginTop: 3,
    fontSize: 12,
    lineHeight: 16,
  },
});
