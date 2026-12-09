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
import { authService, validateResetPasswordForm } from '../services/authService';

export default function ResetPasswordScreen({
  resetLinkToken = null,
  onUnauthorizedRedirect,
  onConsumeResetToken,
  onResetSuccessRedirectToLogin,
  onNavigateToLogin,
  onNotify,
}) {
  const { colors, isDark } = useTheme();

  const [verificationState, setVerificationState] = useState(() =>
    resetLinkToken ? 'verifying' : 'invalid'
  ); // 'verifying' | 'ready' | 'invalid' | 'completed'
  const [verifiedToken, setVerifiedToken] = useState(null);
  const [tokenError, setTokenError] = useState(
    resetLinkToken
      ? ''
      : 'A valid password reset link from your email is required before resetting your password.'
  );
  const [tokenErrorIsPendingBackend, setTokenErrorIsPendingBackend] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [statusBanner, setStatusBanner] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Verify incoming email reset-link token with backend BEFORE rendering password fields
  useEffect(() => {
    const clean = String(resetLinkToken || '').trim();
    if (!clean) {
      setVerificationState((prev) => (prev === 'completed' ? 'completed' : 'invalid'));
      setVerifiedToken(null);
      setTokenError(
        'A valid password reset link from your email is required before resetting your password.'
      );
      setTokenErrorIsPendingBackend(false);
      return undefined;
    }

    let active = true;
    setVerificationState('verifying');
    setVerifiedToken(null);
    setTokenError('');
    setTokenErrorIsPendingBackend(false);

    (async () => {
      const res = await authService.verifyResetToken({ token: clean });
      if (!active) return;
      if (res.ok && res.valid) {
        setVerifiedToken(res.token || clean);
        setVerificationState('ready');
      } else {
        setVerifiedToken(null);
        setVerificationState('invalid');
        setTokenErrorIsPendingBackend(Boolean(res.pendingBackendIntegration));
        setTokenError(
          res.error || 'This password reset link is invalid, expired, or has already been used.'
        );
      }
    })();

    return () => {
      active = false;
    };
  }, [resetLinkToken]);

  // Auto-redirect cleanly back to Login after displaying success message
  useEffect(() => {
    if (verificationState !== 'completed' || !onResetSuccessRedirectToLogin) return undefined;
    const timer = setTimeout(() => {
      onResetSuccessRedirectToLogin();
    }, 2000);
    return () => clearTimeout(timer);
  }, [verificationState, onResetSuccessRedirectToLogin]);

  const handleResetPassword = async () => {
    if (verificationState !== 'ready' || !verifiedToken) {
      setStatusBanner({
        type: 'error',
        text: 'Please open a valid password reset link from your email first.',
      });
      return;
    }

    const check = validateResetPasswordForm({ newPassword, confirmPassword });
    setFieldErrors(check.errors);
    if (!check.isValid) {
      setStatusBanner({
        type: 'error',
        text: 'Please fix the highlighted password requirements.',
      });
      return;
    }

    setSubmitting(true);
    setStatusBanner(null);

    try {
      const result = await authService.resetPassword({
        token: verifiedToken,
        newPassword,
        confirmPassword,
      });

      if (result.ok) {
        setNewPassword('');
        setConfirmPassword('');
        setVerifiedToken(null);
        setVerificationState('completed');
        if (onConsumeResetToken) onConsumeResetToken();
        if (onNotify) onNotify('Your password has been changed successfully.');
      } else {
        if (result.requiresVerification) {
          setVerifiedToken(null);
          setVerificationState('invalid');
          setTokenError(
            result.error ||
              'This password reset link is invalid, expired, or already used. Please request a new reset link.'
          );
        } else {
          setStatusBanner({
            type: result.pendingBackendIntegration ? 'info' : 'error',
            text: result.error || 'Unable to update your password right now.',
          });
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (verificationState === 'verifying') {
    return (
      <View
        style={[
          styles.centeredScreen,
          { backgroundColor: isDark ? colors.background : '#f4f9f2' },
        ]}
      >
        <View
          style={[
            styles.card,
            { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, alignItems: 'center' },
          ]}
        >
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
          <ActivityIndicator size="large" color="#1c5228" style={{ marginVertical: 14 }} />
          <Text style={[styles.heading, { color: colors.textHeading }]}>
            Verifying Reset Link
          </Text>
          <Text style={[styles.subheading, { color: colors.textSecondary }]}>
            Validating your password reset token with the Fresh.in server...
          </Text>
        </View>
      </View>
    );
  }

  if (verificationState === 'invalid') {
    return (
      <View
        style={[
          styles.centeredScreen,
          { backgroundColor: isDark ? colors.background : '#f4f9f2' },
        ]}
      >
        <View
          style={[
            styles.card,
            { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, alignItems: 'center' },
          ]}
        >
          <View
            style={[
              styles.iconCircle,
              {
                backgroundColor: tokenErrorIsPendingBackend ? colors.warningBg : colors.dangerBg,
              },
            ]}
          >
            <Ionicons
              name={tokenErrorIsPendingBackend ? 'information-circle-outline' : 'lock-closed'}
              size={30}
              color={tokenErrorIsPendingBackend ? colors.warningText : colors.dangerText}
            />
          </View>
          <Text style={[styles.heading, { color: colors.textHeading, marginTop: 12 }]}>
            {tokenErrorIsPendingBackend ? 'Reset Link Unavailable' : 'Invalid or Expired Reset Link'}
          </Text>
          <Text style={[styles.subheading, { color: colors.textSecondary, marginTop: 6 }]}>
            {tokenError}
          </Text>

          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: '#1c5228', width: '100%', marginTop: 18 }]}
            onPress={onUnauthorizedRedirect}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Request New Reset Link"
          >
            <Text style={styles.primaryBtnText}>Request New Reset Link</Text>
          </TouchableOpacity>

          {onNavigateToLogin ? (
            <TouchableOpacity
              style={styles.secondaryLinkWrap}
              onPress={onNavigateToLogin}
              activeOpacity={0.75}
              accessibilityLabel="Back to Login"
            >
              <Text style={[styles.secondaryLink, { color: colors.primaryMedium }]}>
                Back to Login
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  }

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

            {verificationState === 'completed' ? (
              <>
                <View style={[styles.iconCircle, { backgroundColor: colors.successBg }]}>
                  <Ionicons name="checkmark-circle" size={34} color={colors.successText} />
                </View>
                <Text style={[styles.heading, { color: colors.textHeading, marginTop: 12 }]}>
                  Password Reset Complete
                </Text>
                <Text style={[styles.subheading, { color: colors.textSecondary, marginTop: 8 }]}>
                  Your password has been changed successfully. Redirecting to Login...
                </Text>
              </>
            ) : (
              <>
                <Text style={[styles.heading, { color: colors.textHeading }]}>
                  Create New Password
                </Text>
                <Text style={[styles.subheading, { color: colors.textSecondary }]}>
                  Your email reset link has been verified. Choose a strong password for your Fresh.in account.
                </Text>
              </>
            )}
          </View>

          {verificationState === 'completed' ? (
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: '#1c5228' }]}
              onPress={onResetSuccessRedirectToLogin}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Sign In with New Password"
            >
              <Text style={styles.primaryBtnText}>Sign In with New Password</Text>
            </TouchableOpacity>
          ) : (
            <>
              {statusBanner ? (
                <View
                  style={[
                    styles.banner,
                    statusBanner.type === 'info'
                      ? { backgroundColor: colors.warningBg, borderColor: colors.warningBorder }
                      : { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
                  ]}
                >
                  <Ionicons
                    name={
                      statusBanner.type === 'info'
                        ? 'information-circle-outline'
                        : 'alert-circle-outline'
                    }
                    size={17}
                    color={
                      statusBanner.type === 'info' ? colors.warningText : colors.dangerText
                    }
                    style={styles.bannerIcon}
                  />
                  <Text
                    style={[
                      styles.bannerText,
                      {
                        color:
                          statusBanner.type === 'info' ? colors.warningText : colors.dangerText,
                      },
                    ]}
                  >
                    {statusBanner.text}
                  </Text>
                </View>
              ) : null}

              {/* New Password */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  New Password *
                </Text>
                <View
                  style={[
                    styles.inputWrapper,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: fieldErrors.newPassword ? colors.dangerText : colors.border,
                    },
                    fieldErrors.newPassword && { backgroundColor: colors.dangerBg },
                  ]}
                >
                  <Ionicons
                    name="lock-closed-outline"
                    size={18}
                    color={colors.textMuted}
                    style={styles.inputLeftIcon}
                  />
                  <TextInput
                    style={[styles.input, { color: colors.textPrimary }]}
                    placeholder="Minimum 8 chars with letters & numbers"
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry={!showNewPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!submitting}
                    value={newPassword}
                    onChangeText={(value) => {
                      setNewPassword(value);
                      if (fieldErrors.newPassword) {
                        setFieldErrors((prev) => ({ ...prev, newPassword: undefined }));
                      }
                      if (statusBanner) setStatusBanner(null);
                    }}
                    accessibilityLabel="New Password"
                  />
                  <TouchableOpacity
                    style={styles.eyeBtn}
                    onPress={() => setShowNewPassword((prev) => !prev)}
                    activeOpacity={0.7}
                    accessibilityLabel="Toggle New Password Visibility"
                  >
                    <Ionicons
                      name={showNewPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={20}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>
                </View>
                {fieldErrors.newPassword ? (
                  <Text style={[styles.errorText, { color: colors.dangerText }]}>
                    {fieldErrors.newPassword}
                  </Text>
                ) : null}
              </View>

              {/* Confirm New Password */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  Confirm New Password *
                </Text>
                <View
                  style={[
                    styles.inputWrapper,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: fieldErrors.confirmPassword ? colors.dangerText : colors.border,
                    },
                    fieldErrors.confirmPassword && { backgroundColor: colors.dangerBg },
                  ]}
                >
                  <Ionicons
                    name="lock-closed-outline"
                    size={18}
                    color={colors.textMuted}
                    style={styles.inputLeftIcon}
                  />
                  <TextInput
                    style={[styles.input, { color: colors.textPrimary }]}
                    placeholder="Re-enter your new password"
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry={!showConfirmPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!submitting}
                    value={confirmPassword}
                    onChangeText={(value) => {
                      setConfirmPassword(value);
                      if (fieldErrors.confirmPassword) {
                        setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                      }
                      if (statusBanner) setStatusBanner(null);
                    }}
                    accessibilityLabel="Confirm New Password"
                  />
                  <TouchableOpacity
                    style={styles.eyeBtn}
                    onPress={() => setShowConfirmPassword((prev) => !prev)}
                    activeOpacity={0.7}
                    accessibilityLabel="Toggle Confirm New Password Visibility"
                  >
                    <Ionicons
                      name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={20}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>
                </View>
                {fieldErrors.confirmPassword ? (
                  <Text style={[styles.errorText, { color: colors.dangerText }]}>
                    {fieldErrors.confirmPassword}
                  </Text>
                ) : null}
              </View>

              <TouchableOpacity
                style={[
                  styles.primaryBtn,
                  { backgroundColor: '#1c5228' },
                  submitting && styles.btnDisabled,
                ]}
                onPress={handleResetPassword}
                disabled={submitting}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Reset Password"
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.primaryBtnText}>Reset Password</Text>
                )}
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  centeredScreen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 28,
    alignItems: 'center',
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
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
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
  eyeBtn: { padding: 4, marginLeft: 4 },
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
});
