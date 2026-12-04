import React, { useState } from 'react';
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
import { authService, validateRegistrationForm } from '../services/authService';

export default function RegisterScreen({
  onNavigateToLogin,
  onBack,
  onAuthSuccess,
  onNotify,
}) {
  const { colors, isDark } = useTheme();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTermsPreview, setShowTermsPreview] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [statusBanner, setStatusBanner] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const clearFieldError = (key) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    }
    if (statusBanner) setStatusBanner(null);
  };

  const handleRegister = async () => {
    const check = validateRegistrationForm({
      fullName,
      email,
      mobile,
      password,
      confirmPassword,
      acceptedTerms,
    });
    setFieldErrors(check.errors);
    if (!check.isValid) {
      setStatusBanner({
        type: 'error',
        text: 'Please complete all required fields and fix any errors below.',
      });
      return;
    }

    setSubmitting(true);
    setStatusBanner(null);
    try {
      const result = await authService.register({
        fullName: fullName.trim(),
        email: email.trim(),
        mobile: mobile.trim(),
        password,
        confirmPassword,
        acceptedTerms,
      });

      if (result.ok && result.authenticated && result.user) {
        setPassword('');
        setConfirmPassword('');
        setStatusBanner({
          type: 'success',
          text: 'Account created and verified.',
        });
        if (onNotify) onNotify('Welcome to Fresh.in');
        if (onAuthSuccess) onAuthSuccess(result.user);
      } else {
        setStatusBanner({
          type: result.pendingBackendIntegration ? 'info' : 'error',
          text:
            result.error ||
            'Account creation is waiting for backend authentication API integration.',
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
          {onBack ? (
            <TouchableOpacity
              style={[
                styles.backBtn,
                { backgroundColor: colors.cardBg, borderColor: colors.border },
              ]}
              onPress={onBack}
              activeOpacity={0.75}
              accessibilityLabel="Back from Registration"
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
          {/* Fresh.in Branding Header */}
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
            <Text style={[styles.heading, { color: colors.textHeading }]}>
              Create your Fresh.in account
            </Text>
            <Text style={[styles.subheading, { color: colors.textSecondary }]}>
              Save delivery addresses, reorder daily produce, and track orders effortlessly.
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

          {/* Full Name */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Full Name *</Text>
            <View
              style={[
                styles.inputWrapper,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: fieldErrors.fullName ? colors.dangerText : colors.border,
                },
                fieldErrors.fullName && { backgroundColor: colors.dangerBg },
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
                placeholder="e.g. Ananya Rao"
                placeholderTextColor={colors.textMuted}
                returnKeyType="next"
                value={fullName}
                onChangeText={(v) => {
                  setFullName(v);
                  clearFieldError('fullName');
                }}
                accessibilityLabel="Registration Full Name"
              />
            </View>
            {fieldErrors.fullName ? (
              <Text style={[styles.errorText, { color: colors.dangerText }]}>
                {fieldErrors.fullName}
              </Text>
            ) : null}
          </View>

          {/* Email Address */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Email Address *</Text>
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
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                value={email}
                onChangeText={(v) => {
                  setEmail(v);
                  clearFieldError('email');
                }}
                accessibilityLabel="Registration Email"
              />
            </View>
            {fieldErrors.email ? (
              <Text style={[styles.errorText, { color: colors.dangerText }]}>
                {fieldErrors.email}
              </Text>
            ) : null}
          </View>

          {/* Mobile Number */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Mobile Number *</Text>
            <View
              style={[
                styles.inputWrapper,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: fieldErrors.mobile ? colors.dangerText : colors.border,
                },
                fieldErrors.mobile && { backgroundColor: colors.dangerBg },
              ]}
            >
              <Ionicons
                name="call-outline"
                size={18}
                color={colors.textMuted}
                style={styles.inputLeftIcon}
              />
              <TextInput
                style={[styles.input, { color: colors.textPrimary }]}
                placeholder="10-digit mobile number"
                placeholderTextColor={colors.textMuted}
                keyboardType="phone-pad"
                maxLength={10}
                returnKeyType="next"
                value={mobile}
                onChangeText={(v) => {
                  setMobile(v.replace(/[^\d]/g, ''));
                  clearFieldError('mobile');
                }}
                accessibilityLabel="Registration Mobile"
              />
            </View>
            {fieldErrors.mobile ? (
              <Text style={[styles.errorText, { color: colors.dangerText }]}>
                {fieldErrors.mobile}
              </Text>
            ) : null}
          </View>

          {/* Password */}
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
                placeholder="8+ chars with letters & numbers"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                value={password}
                onChangeText={(v) => {
                  setPassword(v);
                  clearFieldError('password');
                }}
                accessibilityLabel="Registration Password"
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                onPress={() => setShowPassword((prev) => !prev)}
                activeOpacity={0.7}
                accessibilityLabel="Toggle Registration Password Visibility"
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

          {/* Confirm Password */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              Confirm Password *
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
                name="shield-checkmark-outline"
                size={18}
                color={colors.textMuted}
                style={styles.inputLeftIcon}
              />
              <TextInput
                style={[styles.input, { color: colors.textPrimary }]}
                placeholder="Re-enter your password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showConfirmPassword}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                value={confirmPassword}
                onChangeText={(v) => {
                  setConfirmPassword(v);
                  clearFieldError('confirmPassword');
                }}
                accessibilityLabel="Registration Confirm Password"
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                onPress={() => setShowConfirmPassword((prev) => !prev)}
                activeOpacity={0.7}
                accessibilityLabel="Toggle Confirm Password Visibility"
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

          {/* Terms and Conditions Checkbox */}
          <View style={styles.termsBlock}>
            <TouchableOpacity
              style={styles.termsRow}
              onPress={() => {
                setAcceptedTerms((t) => !t);
                clearFieldError('acceptedTerms');
              }}
              activeOpacity={0.75}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: acceptedTerms }}
              accessibilityLabel="Accept Terms and Conditions"
            >
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: fieldErrors.acceptedTerms
                      ? colors.dangerText
                      : acceptedTerms
                        ? '#1c5228'
                        : colors.textMuted,
                  },
                  acceptedTerms && { backgroundColor: '#1c5228' },
                ]}
              >
                {acceptedTerms ? <Ionicons name="checkmark" size={13} color="#ffffff" /> : null}
              </View>
              <Text style={[styles.termsText, { color: colors.textPrimary }]}>
                I accept the Fresh.in{' '}
                <Text
                  style={[styles.linkInline, { color: colors.primaryMedium }]}
                  onPress={() => setShowTermsPreview((p) => !p)}
                >
                  Terms & Conditions
                </Text>{' '}
                for account creation.
              </Text>
            </TouchableOpacity>
            {fieldErrors.acceptedTerms ? (
              <Text style={[styles.errorText, { color: colors.dangerText }]}>
                {fieldErrors.acceptedTerms}
              </Text>
            ) : null}

            {showTermsPreview ? (
              <View
                style={[
                  styles.termsBox,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.termsBoxText, { color: colors.textSecondary }]}>
                  Fresh.in uses your name, email, and mobile number solely to manage fresh produce orders, delivery notifications, and saved addresses once authenticated with the backend.
                </Text>
              </View>
            ) : null}
          </View>

          {/* Primary Create Account Button */}
          <TouchableOpacity
            style={[
              styles.primaryBtn,
              { backgroundColor: '#1c5228' },
              submitting && styles.primaryBtnDisabled,
            ]}
            onPress={handleRegister}
            disabled={submitting}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Create Account Button"
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text style={styles.primaryBtnText}>Create Account</Text>
            )}
          </TouchableOpacity>

          {/* Link to Login */}
          <View style={[styles.footerDivider, { borderTopColor: colors.divider }]}>
            <Text style={[styles.footerPrompt, { color: colors.textSecondary }]}>
              Already have an account?{' '}
            </Text>
            <TouchableOpacity
              onPress={onNavigateToLogin}
              activeOpacity={0.75}
              accessibilityLabel="Navigate to Login"
            >
              <Text style={[styles.footerLink, { color: colors.primaryMedium }]}>Login</Text>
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
    maxWidth: 460,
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
    maxWidth: 460,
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
    marginBottom: 16,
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
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.3,
    textAlign: 'center',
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
    marginBottom: 12,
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
    minHeight: 45,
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
  termsBlock: {
    marginTop: 2,
    marginBottom: 10,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  checkbox: {
    width: 19,
    height: 19,
    borderRadius: 5,
    borderWidth: 1.6,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    marginTop: 1,
  },
  termsText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
  linkInline: {
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  termsBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
  },
  termsBoxText: {
    fontSize: 11.5,
    lineHeight: 16,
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
