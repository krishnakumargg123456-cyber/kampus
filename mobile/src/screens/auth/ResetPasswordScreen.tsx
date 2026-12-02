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
import { Lock, ShieldCheck, CheckCircle2, ArrowRight, ArrowLeft } from 'lucide-react-native';
import { useSignIn } from '@clerk/clerk-expo';
import {
  PasswordRequirementsView,
  validatePassword,
  parseClerkAuthError,
} from '../../components/common/PasswordRequirementsView';
import {
  KAMPUS_BRAND,
  KampusLogoBadge,
  AuthField,
  AuthPrimaryButton,
  KampusBottomAccent,
  useAuthPalette,
} from '../../components/auth/KampusBrandSystem';

export const ResetPasswordScreen = ({ route, navigation }: any) => {
  const insets = useSafeAreaInsets();
  const pal = useAuthPalette();
  const { isLoaded: isSignInLoaded, signIn, setActive } = useSignIn();

  const initialEmail = route?.params?.email || '';
  const initialCode = route?.params?.code || '';
  const initialExpiry = Number(route?.params?.expiryRemaining || 600);

  const topPad =
    Math.max(insets.top, Platform.OS === 'android' ? RNStatusBar.currentHeight || 24 : 44) + 12;
  const bottomPad = Math.max(insets.bottom, 20) + 16;

  const [code, setCode] = useState(initialCode);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [expiryTimer, setExpiryTimer] = useState(initialExpiry);
  const [resendTimer, setResendTimer] = useState(0);
  const [loading, setLoading] = useState(false);
  const [successDone, setSuccessDone] = useState(false);
  const [createdSessionId, setCreatedSessionId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  const actionLock = useRef(false);

  useEffect(() => {
    if (expiryTimer <= 0 && resendTimer <= 0) return;
    const id = setInterval(() => {
      setExpiryTimer((p) => (p > 0 ? p - 1 : 0));
      setResendTimer((p) => (p > 0 ? p - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [expiryTimer, resendTimer]);

  const handleResendCode = async () => {
    if (!initialEmail || resendTimer > 0 || loading || !isSignInLoaded || !signIn) return;
    setErrorMessage('');
    setInfoMessage('');
    setLoading(true);
    try {
      await signIn.create({
        strategy: 'reset_password_email_code',
        identifier: initialEmail,
      });
      setResendTimer(60);
      setExpiryTimer(600);
      setInfoMessage(`Fresh 6-digit recovery code sent to ${initialEmail}.`);
    } catch (err: any) {
      setErrorMessage(parseClerkAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (actionLock.current || loading) return;
    setErrorMessage('');
    setInfoMessage('');

    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMessage('Enter the valid 6-digit verification code.');
      return;
    }
    if (expiryTimer <= 0) {
      setErrorMessage('Verification code has expired. Tap Resend Code below.');
      return;
    }

    const validation = validatePassword(newPassword);
    if (!validation.isValid) {
      setErrorMessage(validation.firstMissingError || 'Please meet all password strength requirements.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }
    if (!isSignInLoaded || !signIn) {
      setErrorMessage('Authentication service initializing.');
      return;
    }

    actionLock.current = true;
    setLoading(true);
    try {
      const result = await signIn.attemptFirstFactor({
        strategy: 'reset_password_email_code',
        code: cleanCode,
        password: newPassword,
      });

      if (result.status === 'complete' || result.createdSessionId) {
        setCreatedSessionId(result.createdSessionId || null);
        setSuccessDone(true);
      } else {
        setSuccessDone(true);
      }
    } catch (err: any) {
      setErrorMessage(parseClerkAuthError(err));
    } finally {
      setLoading(false);
      actionLock.current = false;
    }
  };

  const isConfirmMatch = confirmPassword.length > 0 && newPassword === confirmPassword;
  const isConfirmMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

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
          <Text style={[styles.heading, { color: pal.text }]}>Reset Your Password</Text>
          <Text style={[styles.subtitle, { color: pal.textSecondary }]}>
            {initialEmail
              ? `Create a strong new password for ${initialEmail}.`
              : 'Choose a strong password for your KAMPUS account.'}
          </Text>
        </View>

        <View style={{ paddingHorizontal: 4 }}>
          {successDone ? (
            <View style={styles.successState}>
              <View style={[styles.successIconWrap, { backgroundColor: `${pal.success}18` }]}>
                <CheckCircle2 size={42} color={pal.success} />
              </View>
              <Text style={[styles.successTitle, { color: pal.text }]}>Password Updated!</Text>
              <Text style={[styles.successDesc, { color: pal.textSecondary }]}>
                Your KAMPUS student account password has been reset securely.
              </Text>

              <View style={{ width: '100%', marginTop: 18, gap: 10 }}>
                <AuthPrimaryButton
                  title="Return to Login"
                  onPress={() => navigation.navigate('Login')}
                  iconRight={<ArrowRight size={17} color="#FFFFFF" />}
                />
                {createdSessionId && setActive ? (
                  <TouchableOpacity
                    onPress={() => setActive({ session: createdSessionId })}
                    style={{ alignSelf: 'center', paddingVertical: 8 }}
                  >
                    <Text style={{ color: pal.linkBlue, fontWeight: '700', fontSize: 13.5 }}>
                      Continue Signed In to KAMPUS
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          ) : (
            <>
              {errorMessage ? (
                <View style={[styles.alertBox, { backgroundColor: `${pal.error}14`, borderColor: pal.error }]}>
                  <Text style={[styles.alertText, { color: pal.error }]}>{errorMessage}</Text>
                </View>
              ) : null}

              {infoMessage ? (
                <View style={[styles.alertBox, { backgroundColor: `${pal.success}14`, borderColor: pal.success }]}>
                  <Text style={[styles.alertText, { color: pal.success }]}>{infoMessage}</Text>
                </View>
              ) : null}

              <AuthField
                label="Verification Code"
                leftIcon={<ShieldCheck size={18} color={KAMPUS_BRAND.blue} />}
                placeholder="6-digit code"
                value={code}
                onChangeText={(v) => {
                  setCode(v.replace(/[^0-9]/g, ''));
                  if (errorMessage) setErrorMessage('');
                }}
                keyboardType="number-pad"
                maxLength={6}
                rightAdornment={
                  initialEmail ? (
                    <TouchableOpacity onPress={handleResendCode} disabled={resendTimer > 0 || loading}>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: resendTimer > 0 ? pal.textMuted : pal.linkBlue,
                        }}
                      >
                        {resendTimer > 0 ? `${resendTimer}s` : 'Resend'}
                      </Text>
                    </TouchableOpacity>
                  ) : undefined
                }
              />

              <AuthField
                label="New Password"
                isPassword
                leftIcon={<Lock size={18} color={pal.textMuted} />}
                placeholder="Minimum 8 chars (letters + numbers)"
                value={newPassword}
                onChangeText={(v) => {
                  setNewPassword(v);
                  if (errorMessage) setErrorMessage('');
                }}
                autoCapitalize="none"
              />

              <PasswordRequirementsView password={newPassword} showStrength />

              <View style={{ height: 10 }} />

              <AuthField
                label="Confirm New Password"
                isPassword
                leftIcon={<Lock size={18} color={pal.textMuted} />}
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChangeText={(v) => {
                  setConfirmPassword(v);
                  if (errorMessage) setErrorMessage('');
                }}
                autoCapitalize="none"
                error={isConfirmMismatch ? 'Passwords do not match' : undefined}
              />

              {isConfirmMatch && (
                <View style={styles.matchRow}>
                  <CheckCircle2 size={14} color={pal.success} />
                  <Text style={{ color: pal.success, fontSize: 12, fontWeight: '700' }}>Passwords match</Text>
                </View>
              )}

              <View style={{ marginTop: 8 }}>
                <AuthPrimaryButton
                  title="Reset Password"
                  onPress={handleResetPassword}
                  loading={loading}
                  iconRight={<ArrowRight size={17} color="#FFFFFF" />}
                />
              </View>
            </>
          )}
        </View>

        {!successDone && (
          <TouchableOpacity
            onPress={() => navigation.navigate('Login')}
            style={[styles.returnBtn, { borderColor: pal.border, backgroundColor: pal.surface }]}
          >
            <ArrowLeft size={16} color={pal.textSecondary} />
            <Text style={{ color: pal.text, fontWeight: '700', fontSize: 13.5 }}>Return to Login</Text>
          </TouchableOpacity>
        )}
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
    maxWidth: 320,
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
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: -6,
    marginBottom: 8,
  },
  successState: {
    alignItems: 'center',
    paddingVertical: 14,
  },
  successIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: {
    fontSize: 21,
    fontWeight: '900',
    marginTop: 14,
  },
  successDesc: {
    fontSize: 13.5,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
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

export default ResetPasswordScreen;
