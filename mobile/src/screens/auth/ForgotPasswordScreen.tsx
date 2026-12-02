import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Mail, ShieldCheck, ArrowRight, ArrowLeft, Clock, Edit2 } from 'lucide-react-native';
import { useSignIn } from '@clerk/clerk-expo';
import { parseClerkAuthError } from '../../components/common/PasswordRequirementsView';
import {
  KAMPUS_BRAND,
  KampusLogoBadge,
  AuthField,
  AuthPrimaryButton,
  KampusBottomAccent,
  useAuthPalette,
} from '../../components/auth/KampusBrandSystem';

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const ForgotPasswordScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const pal = useAuthPalette();
  const { isLoaded: isSignInLoaded, signIn } = useSignIn();

  const topPad =
    Math.max(insets.top, Platform.OS === 'android' ? RNStatusBar.currentHeight || 24 : 44) + 12;
  const bottomPad = Math.max(insets.bottom, 20) + 16;

  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [expiryTimer, setExpiryTimer] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const actionLock = useRef(false);

  useEffect(() => {
    if (resendTimer <= 0 && expiryTimer <= 0) return;
    const id = setInterval(() => {
      setResendTimer((p) => (p > 0 ? p - 1 : 0));
      setExpiryTimer((p) => (p > 0 ? p - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [resendTimer, expiryTimer]);

  const startCountdowns = () => {
    setResendTimer(60);
    setExpiryTimer(600);
  };

  const handleSendResetCode = async () => {
    if (actionLock.current || loading) return;
    setErrorMessage('');
    setSuccessMessage('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMessage('Please enter a valid student email address.');
      return;
    }
    if (!isSignInLoaded || !signIn) {
      setErrorMessage('Authentication engine initializing. Please retry in a moment.');
      return;
    }

    actionLock.current = true;
    setLoading(true);
    try {
      await signIn.create({
        strategy: 'reset_password_email_code',
        identifier: cleanEmail,
      });

      setStep('otp');
      setCode('');
      startCountdowns();
      setSuccessMessage(`A 6-digit recovery code was sent to ${cleanEmail}.`);
    } catch (err: any) {
      setErrorMessage(parseClerkAuthError(err));
    } finally {
      setLoading(false);
      actionLock.current = false;
    }
  };

  const handleResendCode = async () => {
    if (resendTimer > 0 || loading || actionLock.current || !isSignInLoaded || !signIn) return;
    setErrorMessage('');
    setSuccessMessage('');
    actionLock.current = true;
    setLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      await signIn.create({
        strategy: 'reset_password_email_code',
        identifier: cleanEmail,
      });
      startCountdowns();
      setSuccessMessage(`A fresh recovery code was sent to ${cleanEmail}.`);
    } catch (err: any) {
      setErrorMessage(parseClerkAuthError(err));
    } finally {
      setLoading(false);
      actionLock.current = false;
    }
  };

  const handleContinueToReset = () => {
    setErrorMessage('');
    if (expiryTimer === 0) {
      setErrorMessage('Recovery code has expired. Tap Resend Code to request a fresh code.');
      return;
    }
    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMessage('Please enter the 6-digit verification code from your email.');
      return;
    }
    navigation.navigate('ResetPassword', {
      email: email.trim().toLowerCase(),
      code: cleanCode,
      expiryRemaining: expiryTimer,
    });
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: pal.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[styles.scrollBody, { paddingTop: topPad, paddingBottom: bottomPad }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerWrap}>
          <KampusLogoBadge size="md" />
          <Text style={[styles.heading, { color: pal.text }]}>Forgot Your Password?</Text>
          <Text style={[styles.subtitle, { color: pal.textSecondary }]}>
            Let's help you get back to your KAMPUS account.
          </Text>
        </View>

        <View style={{ paddingHorizontal: 4 }}>
          {errorMessage ? (
            <View style={[styles.alertBox, { backgroundColor: `${pal.error}14`, borderColor: pal.error }]}>
              <Text style={[styles.alertText, { color: pal.error }]}>{errorMessage}</Text>
            </View>
          ) : null}

          {successMessage ? (
            <View style={[styles.alertBox, { backgroundColor: `${pal.success}14`, borderColor: pal.success }]}>
              <Text style={[styles.alertText, { color: pal.success }]}>{successMessage}</Text>
            </View>
          ) : null}

          {step === 'email' ? (
            <>
              <AuthField
                label="Registered Student Email"
                leftIcon={<Mail size={18} color={pal.textMuted} />}
                placeholder="e.g. aarav.sharma@college.ac.in"
                value={email}
                onChangeText={(v) => {
                  setEmail(v);
                  if (errorMessage) setErrorMessage('');
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />

              <AuthPrimaryButton
                title="Send Verification Code"
                onPress={handleSendResetCode}
                loading={loading}
                iconRight={<ArrowRight size={17} color="#FFFFFF" />}
              />
            </>
          ) : (
            <>
              <View style={[styles.emailChip, { backgroundColor: pal.inputBg, borderColor: pal.border }]}>
                <Mail size={15} color={KAMPUS_BRAND.blue} />
                <Text style={{ flex: 1, fontSize: 13.5, fontWeight: '700', color: pal.text }} numberOfLines={1}>
                  {email.trim().toLowerCase()}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setStep('email');
                    setCode('');
                    setErrorMessage('');
                    setSuccessMessage('');
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                >
                  <Edit2 size={13} color={KAMPUS_BRAND.orange} />
                  <Text style={{ color: KAMPUS_BRAND.orange, fontSize: 12, fontWeight: '800' }}>Change</Text>
                </TouchableOpacity>
              </View>

              <AuthField
                label="6-Digit Recovery Code"
                leftIcon={<ShieldCheck size={18} color={KAMPUS_BRAND.blue} />}
                placeholder="• • • • • •"
                value={code}
                onChangeText={(v) => {
                  setCode(v.replace(/[^0-9]/g, ''));
                  if (errorMessage) setErrorMessage('');
                }}
                keyboardType="number-pad"
                maxLength={6}
                style={{ letterSpacing: 6, fontSize: 18, fontWeight: '800' }}
              />

              <View style={styles.metaRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Clock size={13} color={expiryTimer > 60 ? pal.textSecondary : pal.error} />
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color: expiryTimer > 60 ? pal.textSecondary : pal.error,
                    }}
                  >
                    {expiryTimer > 0 ? `Expires in ${formatCountdown(expiryTimer)}` : 'Code expired'}
                  </Text>
                </View>

                <TouchableOpacity onPress={handleResendCode} disabled={resendTimer > 0 || loading}>
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontWeight: '700',
                      color: resendTimer > 0 ? pal.textMuted : pal.linkBlue,
                    }}
                  >
                    {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend Code'}
                  </Text>
                </TouchableOpacity>
              </View>

              <AuthPrimaryButton
                title="Verify OTP & Continue"
                onPress={handleContinueToReset}
                iconRight={<ArrowRight size={17} color="#FFFFFF" />}
              />
            </>
          )}
        </View>

        <TouchableOpacity
          onPress={() => navigation.navigate('Login')}
          style={[styles.returnBtn, { borderColor: pal.border, backgroundColor: pal.surface }]}
        >
          <ArrowLeft size={16} color={pal.textSecondary} />
          <Text style={{ color: pal.text, fontWeight: '700', fontSize: 13.5 }}>Return to Login</Text>
        </TouchableOpacity>
        <KampusBottomAccent />
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  scrollBody: {
    flexGrow: 1,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  headerWrap: {
    alignItems: 'center',
    marginBottom: 20,
  },
  heading: {
    fontSize: 23,
    fontWeight: '900',
    marginTop: 14,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13.5,
    textAlign: 'center',
    marginTop: 5,
    lineHeight: 20,
    maxWidth: 310,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
  },
  alertBox: {
    padding: 12,
    borderRadius: 11,
    borderWidth: 1,
    marginBottom: 14,
  },
  alertText: {
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
  },
  emailChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 11,
    borderWidth: 1,
    marginBottom: 14,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: -4,
    marginBottom: 16,
  },
  returnBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 18,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignSelf: 'center',
    paddingHorizontal: 20,
  },
});

export default ForgotPasswordScreen;
