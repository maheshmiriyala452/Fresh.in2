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
import { authService, validateLoginForm } from '../services/authService';

export default function LoginScreen({
  onNavigateToRegister,
  onNavigateToForgotPassword,
  initialBanner = null,
  onBack,
  onAuthSuccess,
  onNotify,
}) {
  const { colors, isDark } = useTheme();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [statusBanner, setStatusBanner] = useState(initialBanner); // { type: 'info' | 'error' | 'success', text }
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialBanner) {
      setStatusBanner(initialBanner);
    }
  }, [initialBanner]);

  const updateIdentifier = (value) => {
    setIdentifier(value);
    if (fieldErrors.identifier) {
      setFieldErrors((prev) => ({ ...prev, identifier: undefined }));
    }
    if (statusBanner) setStatusBanner(null);
  };

  const updatePassword = (value) => {
    setPassword(value);
    if (fieldErrors.password) {
      setFieldErrors((prev) => ({ ...prev, password: undefined }));
    }
    if (statusBanner) setStatusBanner(null);
  };

  const handleLogin = async () => {
    const check = validateLoginForm({ identifier, password });
    setFieldErrors(check.errors);
    if (!check.isValid) {
      setStatusBanner({
        type: 'error',
        text: 'Please fix the highlighted fields to sign in.',
      });
      return;
    }

    setSubmitting(true);
    setStatusBanner(null);
    try {
      const result = await authService.login({
        identifier: identifier.trim(),
        password,
        rememberMe,
      });

      if (result.ok && result.authenticated && result.user) {
        setPassword('');
        setStatusBanner({
          type: 'success',
          text: 'Signed in successfully.',
        });
        if (onNotify) onNotify('Signed in to Fresh.in');
        if (onAuthSuccess) onAuthSuccess(result.user);
      } else {
        setStatusBanner({
          type: result.pendingBackendIntegration ? 'info' : 'error',
          text:
            result.error ||
            'Sign in could not be completed. Please try again once backend authentication is connected.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPasswordPress = () => {
    if (onNavigateToForgotPassword) {
      onNavigateToForgotPassword();
      return;
    }
    setStatusBanner({
      type: 'info',
      text: 'Please use the Forgot Password screen to verify your registered email first.',
    });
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
          {onBack ? (
            <TouchableOpacity
              style={[
                styles.backBtn,
                { backgroundColor: colors.cardBg, borderColor: colors.border },
              ]}
              onPress={onBack}
              activeOpacity={0.75}
              accessibilityLabel="Back from Login"
            >
              <Ionicons name="arrow-back" size={18} color={colors.primaryMedium} />
              <Text style={[styles.backBtnText, { color: colors.primaryMedium }]}>Back</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.cardBg, borderColor: colors.cardBorder },
          ]}
        >
          {/* Fresh.in Brand Header */}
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
            <Text style={[styles.heading, { color: colors.textHeading }]}>Welcome back</Text>
            <Text style={[styles.subheading, { color: colors.textSecondary }]}>
              Sign in to access fresh farm produce, faster checkout & order tracking.
            </Text>
          </View>

          {statusBanner ? (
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

          {/* Email or Mobile Number */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              Email or Mobile Number *
            </Text>
            <View
              style={[
                styles.inputWrapper,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: fieldErrors.identifier ? colors.dangerText : colors.border,
                },
                fieldErrors.identifier && { backgroundColor: colors.dangerBg },
              ]}
            >
              <Ionicons
                name="person-outline"
                size={18}
                color={colors.textMuted}
                style={styles.inputLeftIcon}
              />
              <TextInput
                style={[styles.input, { color: colors.textPrimary }]}
                placeholder="name@example.com or 9876543210"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                returnKeyType="next"
                value={identifier}
                onChangeText={updateIdentifier}
                accessibilityLabel="Email or Mobile Number"
              />
            </View>
            {fieldErrors.identifier ? (
              <Text style={[styles.errorText, { color: colors.dangerText }]}>
                {fieldErrors.identifier}
              </Text>
            ) : null}
          </View>

          {/* Password Input with Show / Hide */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Password *</Text>
            <View
              style={[
                styles.inputWrapper,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: fieldErrors.password ? colors.dangerText : colors.border,
                },
                fieldErrors.password && { backgroundColor: colors.dangerBg },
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
                placeholder="Enter your password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                value={password}
                onChangeText={updatePassword}
                accessibilityLabel="Login Password"
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                onPress={() => setShowPassword((prev) => !prev)}
                activeOpacity={0.7}
                accessibilityLabel="Toggle Login Password Visibility"
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
            </View>
            {fieldErrors.password ? (
              <Text style={[styles.errorText, { color: colors.dangerText }]}>
                {fieldErrors.password}
              </Text>
            ) : null}
          </View>

          {/* Remember Me & Forgot Password Row */}
          <View style={styles.optionsRow}>
            <TouchableOpacity
              style={styles.rememberWrap}
              onPress={() => setRememberMe((r) => !r)}
              activeOpacity={0.75}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: rememberMe }}
              accessibilityLabel="Remember me"
            >
              <View
                style={[
                  styles.checkbox,
                  { borderColor: rememberMe ? '#1c5228' : colors.textMuted },
                  rememberMe && { backgroundColor: '#1c5228' },
                ]}
              >
                {rememberMe ? <Ionicons name="checkmark" size={13} color="#ffffff" /> : null}
              </View>
              <Text style={[styles.rememberText, { color: colors.textPrimary }]}>Remember me</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleForgotPasswordPress}
              activeOpacity={0.75}
              accessibilityLabel="Forgot password"
            >
              <Text style={[styles.linkText, { color: colors.primaryMedium }]}>
                Forgot Password?
              </Text>
            </TouchableOpacity>
          </View>

          {rememberMe ? (
            <Text style={[styles.securityNote, { color: colors.textMuted }]}>
              Remember me preference will sync once secure backend session storage is confirmed. Passwords are never saved locally.
            </Text>
          ) : null}

          {/* Primary Login Button */}
          <TouchableOpacity
            style={[
              styles.primaryBtn,
              { backgroundColor: '#1c5228' },
              submitting && styles.primaryBtnDisabled,
            ]}
            onPress={handleLogin}
            disabled={submitting}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Login Button"
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text style={styles.primaryBtnText}>Login</Text>
            )}
          </TouchableOpacity>

          {/* Footer Link to Registration */}
          <View style={[styles.footerDivider, { borderTopColor: colors.divider }]}>
            <Text style={[styles.footerPrompt, { color: colors.textSecondary }]}>
              New to Fresh.in?{' '}
            </Text>
            <TouchableOpacity
              onPress={onNavigateToRegister}
              activeOpacity={0.75}
              accessibilityLabel="Navigate to Registration"
            >
              <Text style={[styles.footerLink, { color: colors.primaryMedium }]}>
                Create Account
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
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
  logoImg: {
    width: '100%',
    height: 30,
  },
  heading: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  subheading: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 4,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 14,
  },
  bannerIcon: {
    marginRight: 7,
    marginTop: 1,
  },
  bannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  fieldGroup: {
    marginBottom: 14,
  },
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
  inputLeftIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 10,
  },
  eyeBtn: {
    padding: 4,
    marginLeft: 4,
  },
  errorText: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 4,
  },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  rememberWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 19,
    height: 19,
    borderRadius: 5,
    borderWidth: 1.6,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  rememberText: {
    fontSize: 13,
    fontWeight: '600',
  },
  linkText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  securityNote: {
    fontSize: 11,
    lineHeight: 15,
    marginBottom: 10,
  },
  primaryBtn: {
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryBtnDisabled: {
    opacity: 0.7,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  footerDivider: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
  },
  footerPrompt: {
    fontSize: 13,
  },
  footerLink: {
    fontSize: 13,
    fontWeight: '800',
  },
});
