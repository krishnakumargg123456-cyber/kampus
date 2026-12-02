import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Image,
  StatusBar as RNStatusBar,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Mail,
  Smartphone,
  Lock,
  ShieldCheck,
  ArrowRight,
  GraduationCap,
  Users,
  Briefcase,
  BookOpen,
  Check,
  Clock,
  Edit2,
  UserPlus,
} from 'lucide-react-native';
import { useSignIn, useOAuth, useSSO } from '@clerk/clerk-expo';
import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import { useAuth } from '../../context/AuthContext';
import { parseClerkAuthError } from '../../components/common/PasswordRequirementsView';
import {
  KAMPUS_BRAND,
  GoogleOfficialLogo,
  AuthField,
  AuthPrimaryButton,
  AuthGoldenButton,
  AuthSecondaryButton,
  KampusBottomAccent,
  useAuthPalette,
} from '../../components/auth/KampusBrandSystem';

const FEATURE_TILES = [
  { id: 'colleges', label: 'College\nExplorer', icon: GraduationCap },
  { id: 'community', label: 'Join\nCommunity', icon: Users },
  { id: 'career', label: 'Career &\nJobs', icon: Briefcase },
  { id: 'study', label: 'Study\nHub', icon: BookOpen },
];

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const LoginScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const pal = useAuthPalette();
  const { rememberedEmail, setRememberedEmail } = useAuth();
  const { isLoaded: isSignInLoaded, signIn, setActive } = useSignIn();
  const { startSSOFlow } = useSSO();
  const { startOAuthFlow } = useOAuth({ strategy: 'oauth_google' });

  const topPad =
    Math.max(insets.top, Platform.OS === 'android' ? RNStatusBar.currentHeight || 24 : 44) + 6;
  const bottomPad = Math.max(insets.bottom, 12);

  const [activeTab, setActiveTab] = useState<'password' | 'otp'>('password');
  const [email, setEmail] = useState(rememberedEmail || '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(Boolean(rememberedEmail));
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  const [resendTimer, setResendTimer] = useState(0);
  const [expiryTimer, setExpiryTimer] = useState(0);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [activeEmailAddressId, setActiveEmailAddressId] = useState<string | null>(null);

  const actionLock = useRef(false);

  useEffect(() => {
    if (rememberedEmail && !email) {
      setEmail(rememberedEmail);
      setRememberMe(true);
    }
  }, [rememberedEmail]);

  useEffect(() => {
    void WebBrowser.warmUpAsync();
    return () => {
      void WebBrowser.coolDownAsync();
    };
  }, []);

  useEffect(() => {
    if (resendTimer <= 0 && expiryTimer <= 0) return;
    const id = setInterval(() => {
      setResendTimer((p) => (p > 0 ? p - 1 : 0));
      setExpiryTimer((p) => (p > 0 ? p - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [resendTimer, expiryTimer]);

  const startOtpCountdowns = () => {
    setResendTimer(60);
    setExpiryTimer(600);
  };

  const handlePasswordLogin = async () => {
    if (actionLock.current || loading) return;
    setErrorMessage('');
    setSuccessMessage('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMessage('Please enter your valid college or student email address.');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }
    if (!isSignInLoaded || !signIn) {
      setErrorMessage('Authentication engine initializing. Please retry in a moment.');
      return;
    }

    actionLock.current = true;
    setLoading(true);
    try {
      await setRememberedEmail(rememberMe ? cleanEmail : null);

      const result = await signIn.create({
        identifier: cleanEmail,
        password,
      });

      if (result.status === 'complete') {
        if (setActive) {
          await setActive({ session: result.createdSessionId });
        }
      } else if (result.status === 'needs_first_factor') {
        const factor: any = result.supportedFirstFactors?.find((f: any) => f.strategy === 'email_code');
        if (factor) {
          setActiveEmailAddressId(factor.emailAddressId);
          await signIn.prepareFirstFactor({
            strategy: 'email_code',
            emailAddressId: factor.emailAddressId,
          });
          setActiveTab('otp');
          setOtpSent(true);
          startOtpCountdowns();
          setSuccessMessage(`Verification required. A 6-digit code was sent to ${cleanEmail}.`);
        } else {
          setErrorMessage(`Additional verification required (${result.status}).`);
        }
      } else {
        setErrorMessage(`Login status: ${result.status}. Additional verification required.`);
      }
    } catch (err: any) {
      setErrorMessage(parseClerkAuthError(err));
    } finally {
      setLoading(false);
      actionLock.current = false;
    }
  };

  const handleSendOtp = async () => {
    if (actionLock.current || loading) return;
    setErrorMessage('');
    setSuccessMessage('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMessage('Please enter your registered student email address.');
      return;
    }
    if (resendTimer > 0) {
      setErrorMessage(`Please wait ${resendTimer}s before requesting another code.`);
      return;
    }
    if (!isSignInLoaded || !signIn) {
      setErrorMessage('Authentication engine initializing.');
      return;
    }

    actionLock.current = true;
    setLoading(true);
    try {
      await setRememberedEmail(rememberMe ? cleanEmail : null);
      const res = await signIn.create({ identifier: cleanEmail });
      const emailFactor: any = res.supportedFirstFactors?.find((f: any) => f.strategy === 'email_code');

      if (!emailFactor) {
        setErrorMessage('Email OTP login is not enabled for this account. Use password login.');
        return;
      }

      setActiveEmailAddressId(emailFactor.emailAddressId);
      await signIn.prepareFirstFactor({
        strategy: 'email_code',
        emailAddressId: emailFactor.emailAddressId,
      });

      setOtpSent(true);
      setOtpCode('');
      startOtpCountdowns();
      setSuccessMessage(`A 6-digit verification code was sent to ${cleanEmail}.`);
    } catch (err: any) {
      setErrorMessage(parseClerkAuthError(err));
    } finally {
      setLoading(false);
      actionLock.current = false;
    }
  };

  const handleResendLoginOtp = async () => {
    if (resendTimer > 0 || loading || actionLock.current || !isSignInLoaded || !signIn) return;
    setErrorMessage('');
    setSuccessMessage('');
    actionLock.current = true;
    setLoading(true);
    try {
      if (activeEmailAddressId && signIn.status === 'needs_first_factor') {
        await signIn.prepareFirstFactor({
          strategy: 'email_code',
          emailAddressId: activeEmailAddressId,
        });
      } else {
        const cleanEmail = email.trim().toLowerCase();
        const res = await signIn.create({ identifier: cleanEmail });
        const emailFactor: any = res.supportedFirstFactors?.find((f: any) => f.strategy === 'email_code');
        if (emailFactor) {
          setActiveEmailAddressId(emailFactor.emailAddressId);
          await signIn.prepareFirstFactor({
            strategy: 'email_code',
            emailAddressId: emailFactor.emailAddressId,
          });
        }
      }
      startOtpCountdowns();
      setSuccessMessage(`Fresh 6-digit code dispatched to ${email.trim().toLowerCase()}.`);
    } catch (err: any) {
      setErrorMessage(parseClerkAuthError(err));
    } finally {
      setLoading(false);
      actionLock.current = false;
    }
  };

  const handleVerifyOtp = async () => {
    if (actionLock.current || loading) return;
    setErrorMessage('');

    if (expiryTimer === 0 && otpSent) {
      setErrorMessage('Verification code has expired. Tap Resend OTP.');
      return;
    }
    const cleanCode = otpCode.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMessage('Enter the 6-digit verification code.');
      return;
    }
    if (!isSignInLoaded || !signIn) {
      setErrorMessage('Authentication service initializing.');
      return;
    }

    actionLock.current = true;
    setLoading(true);
    try {
      const res = await signIn.attemptFirstFactor({
        strategy: 'email_code',
        code: cleanCode,
      });

      if (res.status === 'complete') {
        if (setActive) {
          await setActive({ session: res.createdSessionId });
        }
      } else {
        setErrorMessage(`Verification status: ${res.status}.`);
      }
    } catch (err: any) {
      setErrorMessage(parseClerkAuthError(err));
    } finally {
      setLoading(false);
      actionLock.current = false;
    }
  };

  const handleGoogleLogin = async () => {
    if (googleLoading || loading) return;
    setErrorMessage('');
    setGoogleLoading(true);
    try {
      const redirectUrl = AuthSession.makeRedirectUri({
        scheme: 'kampus',
        path: 'oauth-native-callback',
      });

      let targetSessionId: string | null = null;
      let targetSetActive = setActive;
      let flowSucceeded = false;

      if (startSSOFlow) {
        try {
          const result = await startSSOFlow({
            strategy: 'oauth_google',
            redirectUrl,
            authSessionOptions: { showInRecents: false },
          });
          if (result.authSessionResult?.type === 'cancel' || result.authSessionResult?.type === 'dismiss') return;
          targetSessionId =
            result.createdSessionId || result.signIn?.createdSessionId || result.signUp?.createdSessionId || null;
          if (result.setActive) targetSetActive = result.setActive;
          if (targetSessionId) flowSucceeded = true;
        } catch (err: any) {
          if (err?.message && /dismissed|cancel/i.test(err.message)) return;
        }
      }

      if (!flowSucceeded && startOAuthFlow) {
        const result = await startOAuthFlow({ redirectUrl });
        if (result.authSessionResult?.type === 'cancel' || result.authSessionResult?.type === 'dismiss') return;
        targetSessionId =
          result.createdSessionId || result.signIn?.createdSessionId || result.signUp?.createdSessionId || null;
        if (result.setActive) targetSetActive = result.setActive;
      }

      if (targetSessionId && targetSetActive) {
        await targetSetActive({ session: targetSessionId });
      } else if (!targetSessionId) {
        setErrorMessage('Google sign-in finished, but additional setup may be required.');
      }
    } catch (err: any) {
      if (err?.message && /dismissed|cancel/i.test(err.message)) return;
      setErrorMessage(parseClerkAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: pal.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', paddingBottom: bottomPad }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View>
          {/* BRIGHT GOLDEN & WHITE CAMPUS HERO */}
          <View style={styles.heroWrap}>
            <Image
              source={require('../../../assets/campus-hero.jpg')}
              style={styles.heroPhoto}
              resizeMode="cover"
            />
            <LinearGradient
              colors={[
                'rgba(255, 255, 255, 0.96)',
                'rgba(255, 255, 255, 0.72)',
                'rgba(255, 255, 255, 0.04)',
              ]}
              locations={[0, 0.48, 1]}
              style={StyleSheet.absoluteFillObject}
            />

            {/* Transparent Official KAMPUS Logo + Tagline */}
            <View style={[styles.heroHeaderRow, { paddingTop: topPad }]}>
              <Image
                source={require('../../../assets/kampus-logo-clear.png')}
                style={styles.heroLogo}
                resizeMode="contain"
                accessibilityLabel="KAMPUS Official Logo"
              />
              <View style={styles.heroDivider} />
              <View style={{ flex: 1 }}>
                <Text style={styles.taglineLine1}>Your Student Life,</Text>
                <Text style={styles.taglineLine2}>Connected.</Text>
                <View style={styles.taglineGoldUnderline} />
              </View>
            </View>

            {/* Signature Dual Navy + Golden Arch Wave */}
            <View style={styles.waveWrap} pointerEvents="none">
              <Svg width="100%" height={40} viewBox="0 0 390 40" preserveAspectRatio="none">
                <Path
                  d="M0,34 Q180,32 390,2 L390,40 L0,40 Z"
                  fill={KAMPUS_BRAND.navy}
                />
                <Path
                  d="M0,37 Q185,35 390,8 L390,14 Q185,39 0,40 Z"
                  fill={KAMPUS_BRAND.orange}
                />
                <Path
                  d="M0,39 Q190,37 390,13 L390,40 L0,40 Z"
                  fill={pal.bg}
                />
              </Svg>
            </View>
          </View>

          {/* OPEN BREATHABLE CONTENT BODY (NO HEAVY NESTED CARDS) */}
          <View style={styles.contentWrap}>
            {/* Centered Welcome Headline */}
            <View style={styles.welcomeHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={[styles.welcomeNavy, { color: pal.text }]}>Welcome to </Text>
                <Text style={styles.welcomeGold}>KAMPUS</Text>
              </View>
              <Text style={[styles.welcomeSubtitle, { color: pal.textSecondary }]}>
                Discover colleges, connect with students, explore opportunities and build your future – all in one place.
              </Text>
            </View>

            {/* Single Clean 4-Column Feature Highlights Row */}
            <View style={styles.featureRow}>
              {FEATURE_TILES.map((item) => {
                const IconComp = item.icon;
                return (
                  <View key={item.id} style={styles.featureCol}>
                    <View
                      style={[
                        styles.featureIconTile,
                        { backgroundColor: pal.isDark ? '#182133' : '#F4F7FB' },
                      ]}
                    >
                      <IconComp size={20} color={pal.isDark ? KAMPUS_BRAND.orange : KAMPUS_BRAND.navy} />
                    </View>
                    <Text style={[styles.featureLabel, { color: pal.text }]}>{item.label}</Text>
                  </View>
                );
              })}
            </View>

            {/* Subtle Golden Indicator */}
            <View style={styles.dotsRow}>
              <View style={styles.dotActiveGold} />
              <View style={[styles.dotMuted, { backgroundColor: pal.border }]} />
              <View style={[styles.dotMuted, { backgroundColor: pal.border }]} />
            </View>

            {/* Pill Segmented Auth Mode Toggle */}
            <View style={[styles.pillToggleTrack, { backgroundColor: pal.pillBg }]}>
              <TouchableOpacity
                onPress={() => {
                  setActiveTab('password');
                  setErrorMessage('');
                  setSuccessMessage('');
                }}
                style={[
                  styles.pillToggleItem,
                  activeTab === 'password' && { backgroundColor: KAMPUS_BRAND.navy },
                ]}
              >
                <Mail
                  size={15}
                  color={activeTab === 'password' ? '#FFFFFF' : pal.text}
                />
                <Text
                  style={[
                    styles.pillToggleText,
                    { color: activeTab === 'password' ? '#FFFFFF' : pal.text },
                  ]}
                >
                  Email Login
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setActiveTab('otp');
                  setErrorMessage('');
                  setSuccessMessage('');
                }}
                style={[
                  styles.pillToggleItem,
                  activeTab === 'otp' && { backgroundColor: KAMPUS_BRAND.navy },
                ]}
              >
                <Smartphone
                  size={15}
                  color={activeTab === 'otp' ? '#FFFFFF' : pal.text}
                />
                <Text
                  style={[
                    styles.pillToggleText,
                    { color: activeTab === 'otp' ? '#FFFFFF' : pal.text },
                  ]}
                >
                  OTP Login
                </Text>
              </TouchableOpacity>
            </View>

            {/* Alerts */}
            {errorMessage ? (
              <View style={[styles.alertBox, { backgroundColor: `${pal.error}12`, borderColor: pal.error }]}>
                <Text style={[styles.alertText, { color: pal.error }]}>{errorMessage}</Text>
              </View>
            ) : null}

            {successMessage ? (
              <View style={[styles.alertBox, { backgroundColor: `${pal.success}12`, borderColor: pal.success }]}>
                <Text style={[styles.alertText, { color: pal.success }]}>{successMessage}</Text>
              </View>
            ) : null}

            {/* Email Input */}
            {activeTab === 'otp' && otpSent ? (
              <View style={[styles.emailLockedRow, { backgroundColor: pal.inputBg, borderColor: pal.border }]}>
                <Mail size={16} color={pal.text} />
                <Text style={[styles.emailLockedText, { color: pal.text }]} numberOfLines={1}>
                  {email.trim().toLowerCase()}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setOtpSent(false);
                    setOtpCode('');
                    setErrorMessage('');
                    setSuccessMessage('');
                  }}
                  style={styles.changeEmailBtn}
                >
                  <Edit2 size={13} color={KAMPUS_BRAND.orange} />
                  <Text style={styles.changeEmailText}>Change</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <AuthField
                leftIcon={<Mail size={18} color={pal.textMuted} />}
                placeholder="Enter your student email address"
                value={email}
                onChangeText={(v) => {
                  setEmail(v);
                  if (errorMessage) setErrorMessage('');
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            )}

            {activeTab === 'password' ? (
              <>
                <AuthField
                  isPassword
                  leftIcon={<Lock size={18} color={pal.textMuted} />}
                  placeholder="Enter your password"
                  value={password}
                  onChangeText={(v) => {
                    setPassword(v);
                    if (errorMessage) setErrorMessage('');
                  }}
                  autoCapitalize="none"
                />

                <View style={styles.rememberForgotRow}>
                  <TouchableOpacity
                    onPress={() => setRememberMe((r) => !r)}
                    style={styles.rememberBtn}
                    activeOpacity={0.75}
                  >
                    <View
                      style={[
                        styles.checkbox,
                        {
                          backgroundColor: rememberMe ? KAMPUS_BRAND.navy : 'transparent',
                          borderColor: rememberMe ? KAMPUS_BRAND.navy : pal.border,
                        },
                      ]}
                    >
                      {rememberMe ? <Check size={12} color="#FFFFFF" strokeWidth={3} /> : null}
                    </View>
                    <Text style={[styles.rememberText, { color: pal.textSecondary }]}>Remember me</Text>
                  </TouchableOpacity>

                  <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')}>
                    <Text style={[styles.forgotText, { color: pal.linkBlue }]}>Forgot Password?</Text>
                  </TouchableOpacity>
                </View>

                <AuthPrimaryButton
                  title="Secure Student Login"
                  onPress={handlePasswordLogin}
                  loading={loading}
                  iconRight={<ArrowRight size={17} color={pal.primaryBtnText} />}
                />
              </>
            ) : !otpSent ? (
              <AuthPrimaryButton
                title={resendTimer > 0 ? `Wait ${resendTimer}s` : 'Send Verification Code'}
                onPress={handleSendOtp}
                loading={loading}
                disabled={resendTimer > 0}
                iconRight={<ArrowRight size={17} color={pal.primaryBtnText} />}
              />
            ) : (
              <>
                <AuthField
                  leftIcon={<ShieldCheck size={18} color={KAMPUS_BRAND.orange} />}
                  placeholder="Enter 6-digit OTP"
                  value={otpCode}
                  onChangeText={(v) => {
                    setOtpCode(v.replace(/[^0-9]/g, ''));
                    if (errorMessage) setErrorMessage('');
                  }}
                  keyboardType="number-pad"
                  maxLength={6}
                  style={{ letterSpacing: 6, fontSize: 17, fontWeight: '800' }}
                />

                <View style={styles.otpMetaRow}>
                  <View style={styles.expiryBadge}>
                    <Clock size={13} color={expiryTimer > 60 ? pal.textSecondary : pal.error} />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '600',
                        color: expiryTimer > 60 ? pal.textSecondary : pal.error,
                      }}
                    >
                      {expiryTimer > 0 ? `Valid ${formatCountdown(expiryTimer)}` : 'Code expired'}
                    </Text>
                  </View>

                  <TouchableOpacity onPress={handleResendLoginOtp} disabled={resendTimer > 0 || loading}>
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: '700',
                        color: resendTimer > 0 ? pal.textMuted : pal.linkBlue,
                      }}
                    >
                      {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend OTP'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <AuthPrimaryButton
                  title="Verify & Login"
                  onPress={handleVerifyOtp}
                  loading={loading}
                  iconRight={<ArrowRight size={17} color={pal.primaryBtnText} />}
                />
              </>
            )}

            {/* Divider */}
            <View style={styles.dividerRow}>
              <View style={[styles.dividerLine, { backgroundColor: pal.border }]} />
              <Text style={[styles.dividerLabel, { color: pal.textMuted }]}>OR</Text>
              <View style={[styles.dividerLine, { backgroundColor: pal.border }]} />
            </View>

            {/* Golden-Outlined White Create Account Pill Button */}
            <AuthGoldenButton
              title="New to KAMPUS? Create Account"
              onPress={() => navigation.navigate('Register')}
              iconLeft={<UserPlus size={17} color={KAMPUS_BRAND.orange} />}
              iconRight={<ArrowRight size={16} color={pal.text} />}
            />

            <View style={{ height: 11 }} />

            {/* Soft Google OAuth Pill Button */}
            <AuthSecondaryButton
              title={googleLoading ? 'Connecting Google...' : 'Continue with Google'}
              onPress={handleGoogleLogin}
              disabled={googleLoading || loading}
              iconLeft={<GoogleOfficialLogo size={19} />}
            />
          </View>
        </View>

        <KampusBottomAccent />
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  heroWrap: {
    height: 224,
    position: 'relative',
    backgroundColor: '#EFF6FF',
    overflow: 'hidden',
  },
  heroPhoto: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  heroLogo: {
    width: 108,
    height: 70,
  },
  heroDivider: {
    width: 1,
    height: 34,
    backgroundColor: '#94A3B8',
    marginHorizontal: 12,
  },
  taglineLine1: {
    fontSize: 13.5,
    fontWeight: '700',
    color: KAMPUS_BRAND.navy,
  },
  taglineLine2: {
    fontSize: 16.5,
    fontWeight: '900',
    color: KAMPUS_BRAND.orange,
    marginTop: 1,
  },
  taglineGoldUnderline: {
    width: 68,
    height: 2,
    borderRadius: 1,
    backgroundColor: KAMPUS_BRAND.orange,
    marginTop: 3,
    opacity: 0.75,
  },
  waveWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -1,
    height: 40,
  },
  contentWrap: {
    paddingHorizontal: 20,
    paddingTop: 4,
  },
  welcomeHeader: {
    alignItems: 'center',
    marginBottom: 14,
  },
  welcomeNavy: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  welcomeGold: {
    fontSize: 22,
    fontWeight: '900',
    color: KAMPUS_BRAND.orange,
    letterSpacing: 0.2,
  },
  welcomeSubtitle: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
    marginTop: 4,
    paddingHorizontal: 8,
  },
  featureRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  featureCol: {
    flex: 1,
    alignItems: 'center',
  },
  featureIconTile: {
    width: 56,
    height: 48,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 5,
  },
  featureLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 13.5,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 10,
    marginBottom: 14,
  },
  dotActiveGold: {
    width: 20,
    height: 5,
    borderRadius: 3,
    backgroundColor: KAMPUS_BRAND.orange,
  },
  dotMuted: {
    width: 6,
    height: 5,
    borderRadius: 2.5,
  },
  pillToggleTrack: {
    flexDirection: 'row',
    borderRadius: 25,
    padding: 4,
    marginBottom: 14,
  },
  pillToggleItem: {
    flex: 1,
    height: 40,
    borderRadius: 21,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  pillToggleText: {
    fontSize: 13,
    fontWeight: '700',
  },
  alertBox: {
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  alertText: {
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17,
  },
  emailLockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 13,
  },
  emailLockedText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
  },
  changeEmailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  changeEmailText: {
    color: KAMPUS_BRAND.orange,
    fontSize: 12,
    fontWeight: '800',
  },
  rememberForgotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: -2,
    marginBottom: 14,
  },
  rememberBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rememberText: {
    fontSize: 13,
    fontWeight: '600',
  },
  forgotText: {
    fontSize: 13,
    fontWeight: '700',
  },
  otpMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: -2,
    marginBottom: 14,
  },
  expiryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 14,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    paddingHorizontal: 12,
  },
});

export default LoginScreen;
