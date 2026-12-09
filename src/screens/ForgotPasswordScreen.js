import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { authService, validateEmailFormat } from '../services/authService';

export default function ForgotPasswordScreen({
  initialBanner = null,
  onNavigateToLogin,
  onBack,
  onNotify,
}) {
  const { colors, isDark } = useTheme();

  const [email, setEmail] = useState('');
  const [linkSent, setLinkSent] = useState(false);
  const [confirmationMessage, setConfirmationMessage] = useState('');

  const [fieldErrors, setFieldErrors] = useState({});
  const [statusBanner, setStatusBanner] = useState(initialBanner);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialBanner) {
      setStatusBanner(initialBanner);
    }
  }, [initialBanner]);

  const handleSendResetLink = async () => {
    const emailCheck = validateEmailFormat(email);
    if (!emailCheck.isValid) {
      setFieldErrors({ email: emailCheck.error });
      setStatusBanner({
        type: 'error',
        text: emailCheck.error,
      });
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    setStatusBanner(null);

    try {
      const result = await authService.requestPasswordReset({
        email: emailCheck.cleanEmail,
      });

      if (result.ok && result.sent) {
        setEmail(emailCheck.cleanEmail);
        setLinkSent(true);
        setConfirmationMessage(
          result.message ||
            'If an account exists with this email, you will receive a password reset link.'
        );
        if (onNotify) onNotify('Password reset link requested.');
      } else {
        setLinkSent(false);
        setStatusBanner({
          type: result.pendingBackendIntegration ? 'info' : 'error',
          text:
            result.error ||
            'Unable to send a password reset link right now. Please try again later.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: isDark ? colors.background : '#f4f9f2' }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topRow}>
          <TouchableOpacity
            style={[
              styles.backBtn,
              { backgroundColor: colors.cardBg, borderColor: colors.border },
            ]}
            onPress={onNavigateToLogin || onBack}
            activeOpacity={0.75}
            accessibilityLabel="Back"
          >
            <Ionicons name="arrow-back" size={18} color={colors.primaryMedium} />
            <Text style={[styles.backBtnText, { color: colors.primaryMedium }]}>Back</Text>
          </TouchableOpacity>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.cardBg, borderColor: colors.cardBorder },
          ]}
        >
          <View style={styles.brandSection}>
            <View
              style={[
                styles.logoBadge,
                {
                  backgroundColor: isDark ? '#eef5ef' : '#f0f7e6',
                  borderColor: colors.border,
                },
              ]}
            >
              <Image
                source={require('../../assets/icons/fresh_in_logo.png')}
                style={styles.logoImg}
                resizeMode="contain"
              />
            </View>

            {linkSent ? (
              <>
                <View style={[styles.mailCircle, { backgroundColor: colors.successBg }]}>
                  <Ionicons name="mail-open-outline" size={30} color={colors.successText} />
                </View>
                <Text style={[styles.heading, { color: colors.textHeading, marginTop: 10 }]}>
                  Check Your Email
                </Text>
                <Text style={[styles.subheading, { color: colors.textSecondary, marginTop: 6 }]}>
                  {confirmationMessage}
                </Text>
              </>
            ) : (
              <>
                <Text style={[styles.heading, { color: colors.textHeading }]}>
                  Forgot Password
                </Text>
                <Text style={[styles.subheading, { color: colors.textSecondary }]}>
                  Enter your registered email address and we will send you a secure password reset link.
                </Text>
              </>
            )}
          </View>

          {!linkSent && statusBanner ? (
            <View
              style={[
                styles.banner,
                statusBanner.type === 'success'
                  ? { backgroundColor: colors.successBg, borderColor: colors.successBorder }
                  : statusBanner.type === 'info'
                    ? { backgroundColor: colors.warningBg, borderColor: colors.warningBorder }
                    : { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
              ]}
            >
              <Ionicons
                name={
                  statusBanner.type === 'success'
                    ? 'checkmark-circle-outline'
                    : statusBanner.type === 'info'
                      ? 'information-circle-outline'
                      : 'alert-circle-outline'
                }
                size={17}
                color={
                  statusBanner.type === 'success'
                    ? colors.successText
                    : statusBanner.type === 'info'
                      ? colors.warningText
                      : colors.dangerText
                }
                style={styles.bannerIcon}
              />
              <Text
                style={[
                  styles.bannerText,
                  {
                    color:
                      statusBanner.type === 'success'
                        ? colors.successText
                        : statusBanner.type === 'info'
                          ? colors.warningText
                          : colors.dangerText,
                  },
                ]}
              >
                {statusBanner.text}
              </Text>
            </View>
          ) : null}

          {linkSent ? (
            <View style={styles.sentBox}>
              <View
                style={[
                  styles.infoBox,
                  { backgroundColor: colors.successBg, borderColor: colors.successBorder },
                ]}
              >
                <Ionicons
                  name="shield-checkmark-outline"
                  size={18}
                  color={colors.successText}
                  style={styles.bannerIcon}
                />
                <Text style={[styles.infoBoxText, { color: colors.successText }]}>
                  Open the link sent to your email inbox to verify your identity before creating a new password. For security, reset links expire automatically and can only be used once.
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: '#1c5228' }]}
                onPress={onNavigateToLogin || onBack}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Return to Login"
              >
                <Text style={styles.primaryBtnText}>Back to Login</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryLinkWrap}
                onPress={() => {
                  setLinkSent(false);
                  setConfirmationMessage('');
                  setStatusBanner(null);
                }}
                activeOpacity={0.75}
                accessibilityLabel="Try another email address"
              >
                <Text style={[styles.secondaryLink, { color: colors.primaryMedium }]}>
                  Try a different email address
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  Registered Email Address
                </Text>
                <View
                  style={[
                    styles.inputWrapper,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: fieldErrors.email ? colors.dangerText : colors.border,
                    },
                    fieldErrors.email && { backgroundColor: colors.dangerBg },
                  ]}
                >
                  <Ionicons
                    name="mail-outline"
                    size={18}
                    color={colors.textMuted}
                    style={styles.inputLeftIcon}
                  />
                  <TextInput
                    style={[styles.input, { color: colors.textPrimary }]}
                    placeholder="name@example.com"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    returnKeyType="done"
                    editable={!submitting}
                    value={email}
                    onChangeText={(value) => {
                      setEmail(value);
                      if (fieldErrors.email) setFieldErrors({});
                      if (statusBanner) setStatusBanner(null);
                    }}
                    accessibilityLabel="Registered Email Address"
                  />
                </View>
                {fieldErrors.email ? (
                  <Text style={[styles.errorText, { color: colors.dangerText }]}>
                    {fieldErrors.email}
                  </Text>
                ) : null}
              </View>

              <TouchableOpacity
                style={[
                  styles.primaryBtn,
                  { backgroundColor: '#1c5228' },
                  submitting && styles.btnDisabled,
                ]}
                onPress={handleSendResetLink}
                disabled={submitting}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Send Reset Link"
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.primaryBtnText}>Send Reset Link</Text>
                )}
              </TouchableOpacity>

              <View style={[styles.footerDivider, { borderTopColor: colors.divider }]}>
                <TouchableOpacity
                  onPress={onNavigateToLogin || onBack}
                  activeOpacity={0.75}
                  accessibilityLabel="Back to Login"
                >
                  <Text style={[styles.footerLink, { color: colors.primaryMedium }]}>
                    Back to Login
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
    alignItems: 'center',
  },
  topRow: {
    width: '100%',
    maxWidth: 440,
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginBottom: 10,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  backBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    marginLeft: 4,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 22,
    borderWidth: 1,
    padding: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  brandSection: {
    alignItems: 'center',
    marginBottom: 18,
  },
  logoBadge: {
    width: 118,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
    marginBottom: 12,
  },
  logoImg: { width: '100%', height: 30 },
  mailCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heading: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  subheading: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 5,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 14,
  },
  bannerIcon: { marginRight: 7, marginTop: 1 },
  bannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  sentBox: {
    marginTop: 4,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  infoBoxText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 18,
  },
  fieldGroup: { marginBottom: 14 },
  label: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 5,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  inputLeftIcon: { marginRight: 8 },
  input: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 10,
  },
  errorText: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 4,
  },
  primaryBtn: {
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  btnDisabled: { opacity: 0.6 },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryLinkWrap: {
    marginTop: 14,
    alignItems: 'center',
  },
  secondaryLink: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  footerDivider: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
  },
  footerPrompt: { fontSize: 13 },
  footerLink: { fontSize: 13, fontWeight: '800' },
});
