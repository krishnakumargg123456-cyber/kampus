import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Modal,
  TextInput,
  FlatList,
  StatusBar as RNStatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  User,
  Mail,
  Lock,
  GraduationCap,
  BookOpen,
  Layers,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  ChevronDown,
  Search,
  Clock,
  X,
} from 'lucide-react-native';
import { useSignUp, useOAuth, useSSO } from '@clerk/clerk-expo';
import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import { useAuth } from '../../context/AuthContext';
import {
  PasswordRequirementsView,
  validatePassword,
  parseClerkAuthError,
} from '../../components/common/PasswordRequirementsView';
import {
  KAMPUS_BRAND,
  KampusLogoBadge,
  GoogleOfficialLogo,
  AuthField,
  AuthPrimaryButton,
  AuthSecondaryButton,
  KampusBottomAccent,
  useAuthPalette,
} from '../../components/auth/KampusBrandSystem';

const COLLEGES_LIST = [
  'IIT Bombay',
  'IIT Delhi',
  'IIT Madras',
  'IIT Kanpur',
  'IIT Kharagpur',
  'IIT Roorkee',
  'NIT Trichy',
  'NIT Surathkal',
  'NIT Warangal',
  'IIIT Hyderabad',
  'IIIT Allahabad',
  'BITS Pilani',
  'Delhi University (DU)',
  'Delhi Technological University (DTU)',
  'NSUT Delhi',
  'Jadavpur University',
  'Anna University',
  'VIT Vellore',
  'SRM Institute of Science & Technology',
  'Manipal Institute of Technology',
  'GLA University, Mathura',
  'Amity University, Noida',
  'Lovely Professional University (LPU)',
  'Chandigarh University',
  'Thapar Institute of Engineering & Technology',
  'AIIMS New Delhi',
  'IIM Ahmedabad',
  'SRCC Delhi',
  'Christ University, Bengaluru',
  'Symbiosis International University',
  'Mumbai University',
  'Pune University (SPPU)',
  'AKTU Lucknow',
  'Banaras Hindu University (BHU)',
  'Aligarh Muslim University (AMU)',
];

const COURSES_LIST = [
  'B.Tech',
  'B.E.',
  'M.Tech',
  'BCA',
  'MCA',
  'B.Sc',
  'M.Sc',
  'B.Com (Hons)',
  'BBA',
  'MBA',
  'B.A.',
  'M.A.',
  'MBBS',
  'B.Pharm',
  'LLB',
  'B.Des',
  'PhD',
];

const BRANCHES_LIST = [
  'Computer Science & Engineering (CSE)',
  'Artificial Intelligence & Data Science',
  'Information Technology (IT)',
  'Electronics & Communication (ECE)',
  'Electrical Engineering (EE)',
  'Mechanical Engineering (ME)',
  'Civil Engineering',
  'Biotechnology',
  'Finance & Accounting',
  'Economics & Analytics',
  'Product & UX Design',
  'Medicine & Clinical Sciences',
  'Law & Legal Studies',
];

const SEMESTERS = ['1', '2', '3', '4', '5', '6', '7', '8'];
const ACADEMIC_YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year', 'PG / Research'];

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

interface SearchableSelectProps {
  visible: boolean;
  title: string;
  placeholder: string;
  options: string[];
  onSelect: (value: string) => void;
  onClose: () => void;
}

const SearchableSelectModal: React.FC<SearchableSelectProps> = ({
  visible,
  title,
  placeholder,
  options,
  onSelect,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const pal = useAuthPalette();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (visible) setQuery('');
  }, [visible]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.toLowerCase().includes(q));
  }, [options, query]);

  const hasExactMatch = options.some((o) => o.toLowerCase() === query.trim().toLowerCase());

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: pal.bg,
          paddingTop: Math.max(insets.top, 24) + 8,
        }}
      >
        <View style={[styles.pickerHeader, { backgroundColor: pal.surface, borderBottomColor: pal.border }]}>
          <Text style={[styles.pickerTitle, { color: pal.text }]}>{title}</Text>
          <TouchableOpacity onPress={onClose} style={{ padding: 6 }}>
            <X size={20} color={pal.text} />
          </TouchableOpacity>
        </View>

        <View style={{ padding: 16 }}>
          <View style={[styles.searchRow, { backgroundColor: pal.surface, borderColor: pal.border }]}>
            <Search size={17} color={pal.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={placeholder}
              placeholderTextColor={pal.textMuted}
              autoFocus
              style={{ flex: 1, fontSize: 15, color: pal.text, marginLeft: 10 }}
            />
            {query.length > 0 ? (
              <TouchableOpacity onPress={() => setQuery('')}>
                <X size={16} color={pal.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(item) => item}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
          ListHeaderComponent={
            query.trim().length >= 2 && !hasExactMatch ? (
              <TouchableOpacity
                onPress={() => {
                  onSelect(query.trim());
                  onClose();
                }}
                style={[styles.customOptionRow, { backgroundColor: `${KAMPUS_BRAND.orange}14`, borderColor: KAMPUS_BRAND.orange }]}
              >
                <Text style={{ color: KAMPUS_BRAND.orange, fontWeight: '800', fontSize: 13.5 }}>
                  Use "{query.trim()}"
                </Text>
              </TouchableOpacity>
            ) : null
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => {
                onSelect(item);
                onClose();
              }}
              style={[styles.optionItem, { backgroundColor: pal.surface, borderColor: pal.border }]}
            >
              <Text style={{ color: pal.text, fontSize: 14.5, fontWeight: '600' }}>{item}</Text>
            </TouchableOpacity>
          )}
        />
      </View>
    </Modal>
  );
};

export const RegisterScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const pal = useAuthPalette();
  const { syncBackendProfile } = useAuth();
  const { isLoaded: isSignUpLoaded, signUp, setActive } = useSignUp();
  const { startSSOFlow } = useSSO();
  const { startOAuthFlow } = useOAuth({ strategy: 'oauth_google' });

  const topPad =
    Math.max(insets.top, Platform.OS === 'android' ? RNStatusBar.currentHeight || 24 : 44) + 8;
  const bottomPad = Math.max(insets.bottom, 20) + 16;

  // 3-step flow: 1 = Personal Details, 2 = Academic Info, 3 = Email Verification
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [verifiedDone, setVerifiedDone] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Step 1: Personal Details
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Step 2: Academic Information
  const [college, setCollege] = useState('');
  const [course, setCourse] = useState('');
  const [branch, setBranch] = useState('');
  const [semester, setSemester] = useState('1');
  const [academicYear, setAcademicYear] = useState('1st Year');

  // Searchable dropdown picker target
  const [pickerTarget, setPickerTarget] = useState<'college' | 'course' | 'branch' | null>(null);

  // Step 3: OTP Verification
  const [otpCode, setOtpCode] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [expiryTimer, setExpiryTimer] = useState(0);

  const actionLock = useRef(false);

  const passwordValidation = useMemo(() => validatePassword(password), [password]);
  const isConfirmMatch = confirmPassword.length > 0 && password === confirmPassword;
  const isConfirmMismatch = confirmPassword.length > 0 && password !== confirmPassword;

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

  const startOtpTimers = () => {
    setResendTimer(60);
    setExpiryTimer(600);
  };

  const handleGoogleSignUp = async () => {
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
      } else {
        setErrorMessage('Google sign-up could not be activated. Please register with your student email.');
      }
    } catch (err: any) {
      if (err?.message && /dismissed|cancel/i.test(err.message)) return;
      setErrorMessage(parseClerkAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleStepSubmit = async () => {
    if (actionLock.current || loading) return;
    setErrorMessage('');
    setSuccessMessage('');

    if (step === 1) {
      if (!fullName.trim() || fullName.trim().length < 2) {
        setErrorMessage('Please enter your full name.');
        return;
      }
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setErrorMessage('Please enter a valid student or personal email address.');
        return;
      }
      if (!passwordValidation.isValid) {
        setErrorMessage(passwordValidation.firstMissingError || 'Please meet all password requirements.');
        return;
      }
      if (!isConfirmMatch) {
        setErrorMessage('Passwords do not match.');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!college.trim()) {
        setErrorMessage('Please select or enter your College / University.');
        return;
      }
      if (!course.trim()) {
        setErrorMessage('Please select or enter your Course / Degree.');
        return;
      }
      if (!isSignUpLoaded || !signUp) {
        setErrorMessage('Registration service initializing. Please retry in a moment.');
        return;
      }

      actionLock.current = true;
      setLoading(true);
      try {
        const parts = fullName.trim().split(/\s+/);
        const firstName = parts[0] || 'KAMPUS';
        const lastName = parts.slice(1).join(' ') || 'Student';

        await signUp.create({
          emailAddress: email.trim().toLowerCase(),
          password,
          firstName,
          lastName,
          unsafeMetadata: {
            fullName: fullName.trim(),
            college: college.trim(),
            course: course.trim(),
            branch: branch.trim(),
            semester: semester.trim() || '1',
            academicYear: academicYear.trim(),
            hasCompletedOnboarding: false,
          },
        });

        await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
        setOtpCode('');
        startOtpTimers();
        setSuccessMessage(`A 6-digit verification code has been sent to ${email.trim().toLowerCase()}.`);
        setStep(3);
      } catch (err: any) {
        setErrorMessage(parseClerkAuthError(err));
      } finally {
        setLoading(false);
        actionLock.current = false;
      }
      return;
    }

    // STEP 3: EMAIL VERIFICATION
    if (step === 3) {
      if (expiryTimer === 0) {
        setErrorMessage('Verification code has expired. Tap Resend Code to request a new code.');
        return;
      }
      const cleanCode = otpCode.trim();
      if (!/^\d{6}$/.test(cleanCode)) {
        setErrorMessage('Please enter the complete 6-digit verification code.');
        return;
      }
      if (!isSignUpLoaded || !signUp) {
        setErrorMessage('Registration service initializing.');
        return;
      }

      actionLock.current = true;
      setLoading(true);
      try {
        const completeSignUp = await signUp.attemptEmailAddressVerification({ code: cleanCode });

        if (completeSignUp.status === 'complete') {
          setVerifiedDone(true);
          setSuccessMessage('Email verified! Setting up your KAMPUS onboarding...');

          setTimeout(async () => {
            if (setActive) {
              await setActive({ session: completeSignUp.createdSessionId });
            }
            void syncBackendProfile({
              clerkId: completeSignUp.createdUserId || signUp.createdUserId || '',
              email: email.trim().toLowerCase(),
              fullName: fullName.trim(),
              college: college.trim(),
              course: course.trim(),
              branch: branch.trim(),
              semester: semester.trim() || '1',
              academicYear: academicYear.trim(),
              hasCompletedOnboarding: false,
            });
          }, 550);
        } else {
          const missing = (completeSignUp as any)?.missingFields || [];
          setErrorMessage(
            missing.length
              ? `Additional verification needed: ${missing.join(', ')}`
              : `Verification incomplete (${completeSignUp.status}).`
          );
        }
      } catch (err: any) {
        setErrorMessage(parseClerkAuthError(err));
      } finally {
        setLoading(false);
        actionLock.current = false;
      }
    }
  };

  const handleResendOtp = async () => {
    if (resendTimer > 0 || loading || actionLock.current || !isSignUpLoaded || !signUp) return;
    setErrorMessage('');
    setSuccessMessage('');
    actionLock.current = true;
    setLoading(true);
    try {
      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
      startOtpTimers();
      setSuccessMessage(`A fresh 6-digit verification code was sent to ${email.trim().toLowerCase()}.`);
    } catch (err: any) {
      setErrorMessage(parseClerkAuthError(err));
    } finally {
      setLoading(false);
      actionLock.current = false;
    }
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
        {/* Top Brand Bar */}
        <View style={styles.brandHeader}>
          <KampusLogoBadge size="md" />
          <Text style={[styles.heading, { color: pal.text }]}>Start Your KAMPUS Journey</Text>
          <Text style={[styles.subtitle, { color: pal.textSecondary }]}>
            Create your student account and bring your college life together.
          </Text>

          {/* 3-Step Indicator */}
          <View style={styles.stepperRow}>
            {[
              { num: 1, label: 'Personal' },
              { num: 2, label: 'Academic' },
              { num: 3, label: 'Verify Email' },
            ].map((s, idx) => {
              const active = step === s.num;
              const completed = step > s.num || (s.num === 3 && verifiedDone);
              return (
                <React.Fragment key={s.num}>
                  <View style={styles.stepPillWrap}>
                    <View
                      style={[
                        styles.stepCircle,
                        {
                          backgroundColor: completed
                            ? pal.success
                            : active
                            ? KAMPUS_BRAND.orange
                            : pal.pillBg,
                          borderColor: active ? KAMPUS_BRAND.orange : pal.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: '800',
                          color: completed || active ? '#FFFFFF' : pal.textMuted,
                        }}
                      >
                        {completed ? '✓' : s.num}
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: active ? '800' : '600',
                        color: active ? pal.text : pal.textMuted,
                        marginTop: 4,
                      }}
                    >
                      {s.label}
                    </Text>
                  </View>
                  {idx < 2 && (
                    <View
                      style={[
                        styles.stepLine,
                        { backgroundColor: step > s.num ? KAMPUS_BRAND.orange : pal.border },
                      ]}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </View>
        </View>

        {/* Open Airy Form Body */}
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

          {/* STEP 1 – PERSONAL DETAILS */}
          {step === 1 && (
            <>
              <AuthSecondaryButton
                title={googleLoading ? 'Connecting Google...' : 'Sign up with Google'}
                onPress={handleGoogleSignUp}
                disabled={googleLoading || loading}
                iconLeft={<GoogleOfficialLogo size={19} />}
              />

              <View style={styles.dividerRow}>
                <View style={[styles.dividerLine, { backgroundColor: pal.border }]} />
                <Text style={[styles.dividerText, { color: pal.textMuted }]}>OR REGISTER WITH EMAIL</Text>
                <View style={[styles.dividerLine, { backgroundColor: pal.border }]} />
              </View>

              <AuthField
                label="Full Name"
                leftIcon={<User size={18} color={pal.textMuted} />}
                placeholder="e.g. Aarav Sharma"
                value={fullName}
                onChangeText={(v) => {
                  setFullName(v);
                  if (errorMessage) setErrorMessage('');
                }}
              />

              <AuthField
                label="Student Email"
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

              <AuthField
                label="Password"
                isPassword
                leftIcon={<Lock size={18} color={pal.textMuted} />}
                placeholder="Minimum 8 chars (letters + numbers)"
                value={password}
                onChangeText={(v) => {
                  setPassword(v);
                  if (errorMessage) setErrorMessage('');
                }}
                autoCapitalize="none"
              />

              <PasswordRequirementsView password={password} showStrength />

              <View style={{ height: 10 }} />

              <AuthField
                label="Confirm Password"
                isPassword
                leftIcon={<Lock size={18} color={pal.textMuted} />}
                placeholder="Re-enter your password"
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
            </>
          )}

          {/* STEP 2 – ACADEMIC INFORMATION */}
          {step === 2 && (
            <>
              <Text style={[styles.dropdownLabel, { color: pal.text }]}>College / University</Text>
              <TouchableOpacity
                onPress={() => setPickerTarget('college')}
                style={[styles.dropdownTrigger, { backgroundColor: pal.bg, borderColor: pal.border }]}
              >
                <GraduationCap size={18} color={college ? KAMPUS_BRAND.blue : pal.textMuted} />
                <Text
                  style={{
                    flex: 1,
                    fontSize: 14.5,
                    fontWeight: '600',
                    color: college ? pal.text : pal.textMuted,
                    marginLeft: 10,
                  }}
                  numberOfLines={1}
                >
                  {college || 'Search or type your College / University'}
                </Text>
                <ChevronDown size={18} color={pal.textMuted} />
              </TouchableOpacity>

              <Text style={[styles.dropdownLabel, { color: pal.text, marginTop: 14 }]}>Course / Degree</Text>
              <TouchableOpacity
                onPress={() => setPickerTarget('course')}
                style={[styles.dropdownTrigger, { backgroundColor: pal.bg, borderColor: pal.border }]}
              >
                <BookOpen size={18} color={course ? KAMPUS_BRAND.blue : pal.textMuted} />
                <Text
                  style={{
                    flex: 1,
                    fontSize: 14.5,
                    fontWeight: '600',
                    color: course ? pal.text : pal.textMuted,
                    marginLeft: 10,
                  }}
                  numberOfLines={1}
                >
                  {course || 'Select your Course / Degree'}
                </Text>
                <ChevronDown size={18} color={pal.textMuted} />
              </TouchableOpacity>

              <View style={styles.optRow}>
                <Text style={[styles.dropdownLabel, { color: pal.text }]}>Department / Branch</Text>
                <Text style={{ fontSize: 11.5, color: pal.textMuted, fontWeight: '600' }}>Optional</Text>
              </View>
              <TouchableOpacity
                onPress={() => setPickerTarget('branch')}
                style={[styles.dropdownTrigger, { backgroundColor: pal.bg, borderColor: pal.border }]}
              >
                <Layers size={18} color={branch ? KAMPUS_BRAND.blue : pal.textMuted} />
                <Text
                  style={{
                    flex: 1,
                    fontSize: 14.5,
                    fontWeight: '600',
                    color: branch ? pal.text : pal.textMuted,
                    marginLeft: 10,
                  }}
                  numberOfLines={1}
                >
                  {branch || 'Select or search Branch (optional)'}
                </Text>
                <ChevronDown size={18} color={pal.textMuted} />
              </TouchableOpacity>

              <View style={styles.optRow}>
                <Text style={[styles.dropdownLabel, { color: pal.text }]}>Current Semester</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
                {SEMESTERS.map((sem) => {
                  const active = semester === sem;
                  return (
                    <TouchableOpacity
                      key={sem}
                      onPress={() => setSemester(sem)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? KAMPUS_BRAND.navy : pal.bg,
                          borderColor: active ? KAMPUS_BRAND.orange : pal.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontWeight: '700',
                          color: active ? '#FFFFFF' : pal.textSecondary,
                        }}
                      >
                        Sem {sem}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={styles.optRow}>
                <Text style={[styles.dropdownLabel, { color: pal.text }]}>Academic Year</Text>
                <Text style={{ fontSize: 11.5, color: pal.textMuted, fontWeight: '600' }}>Optional</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
                {ACADEMIC_YEARS.map((yr) => {
                  const active = academicYear === yr;
                  return (
                    <TouchableOpacity
                      key={yr}
                      onPress={() => setAcademicYear(yr)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? KAMPUS_BRAND.blue : pal.bg,
                          borderColor: active ? KAMPUS_BRAND.blue : pal.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontWeight: '700',
                          color: active ? '#FFFFFF' : pal.textSecondary,
                        }}
                      >
                        {yr}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </>
          )}

          {/* STEP 3 – EMAIL VERIFICATION */}
          {step === 3 && (
            <>
              {verifiedDone ? (
                <View style={styles.verifiedStateBox}>
                  <CheckCircle2 size={44} color={pal.success} />
                  <Text style={[styles.verifiedTitle, { color: pal.text }]}>Email Verified!</Text>
                  <Text style={[styles.verifiedSub, { color: pal.textSecondary }]}>
                    Preparing your KAMPUS onboarding...
                  </Text>
                </View>
              ) : (
                <>
                  <Text style={{ color: pal.textSecondary, fontSize: 13, marginBottom: 14, lineHeight: 19 }}>
                    We sent a 6-digit verification code to{' '}
                    <Text style={{ color: pal.text, fontWeight: '800' }}>{email.trim().toLowerCase()}</Text>.
                  </Text>

                  <AuthField
                    label="6-Digit Verification Code"
                    leftIcon={<ShieldCheck size={18} color={KAMPUS_BRAND.blue} />}
                    placeholder="• • • • • •"
                    value={otpCode}
                    onChangeText={(v) => {
                      setOtpCode(v.replace(/[^0-9]/g, ''));
                      if (errorMessage) setErrorMessage('');
                    }}
                    keyboardType="number-pad"
                    maxLength={6}
                    style={{ letterSpacing: 6, fontSize: 18, fontWeight: '800' }}
                  />

                  <View style={styles.otpMetaRow}>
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

                    <TouchableOpacity onPress={handleResendOtp} disabled={resendTimer > 0 || loading}>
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
                </>
              )}
            </>
          )}

          {/* Action Buttons */}
          {!verifiedDone && (
            <View style={styles.actionRow}>
              {step > 1 && (
                <TouchableOpacity
                  onPress={() => {
                    setErrorMessage('');
                    setSuccessMessage('');
                    setStep((s) => (s === 3 ? 2 : 1));
                  }}
                  disabled={loading}
                  style={[styles.backBtn, { borderColor: pal.border, backgroundColor: pal.bg }]}
                >
                  <ArrowLeft size={17} color={pal.text} />
                  <Text style={[styles.backBtnText, { color: pal.text }]}>Back</Text>
                </TouchableOpacity>
              )}

              <View style={{ flex: 1 }}>
                <AuthPrimaryButton
                  title={
                    step === 1
                      ? 'Continue to Academic Info'
                      : step === 2
                      ? 'Send Verification Code'
                      : 'Verify & Continue'
                  }
                  onPress={handleStepSubmit}
                  loading={loading}
                  iconRight={<ArrowRight size={17} color="#FFFFFF" />}
                />
              </View>
            </View>
          )}
        </View>

        {/* Sign In Link */}
        <View style={styles.footerRow}>
          <Text style={{ color: pal.textSecondary, fontSize: 13.5, fontWeight: '500' }}>
            Already have a KAMPUS account?
          </Text>
          <TouchableOpacity onPress={() => navigation.navigate('Login')}>
            <Text style={{ color: pal.linkBlue, fontSize: 14, fontWeight: '800', marginLeft: 6 }}>
              Sign In
            </Text>
          </TouchableOpacity>
        </View>
        <KampusBottomAccent />
      </ScrollView>

      {/* Searchable Academic Modals */}
      <SearchableSelectModal
        visible={pickerTarget === 'college'}
        title="Select College / University"
        placeholder="Search college or type your institution..."
        options={COLLEGES_LIST}
        onSelect={setCollege}
        onClose={() => setPickerTarget(null)}
      />
      <SearchableSelectModal
        visible={pickerTarget === 'course'}
        title="Select Course / Degree"
        placeholder="Search degree (e.g. B.Tech, BBA, MBBS)..."
        options={COURSES_LIST}
        onSelect={setCourse}
        onClose={() => setPickerTarget(null)}
      />
      <SearchableSelectModal
        visible={pickerTarget === 'branch'}
        title="Select Department / Branch"
        placeholder="Search branch or stream..."
        options={BRANCHES_LIST}
        onSelect={setBranch}
        onClose={() => setPickerTarget(null)}
      />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  scrollBody: {
    flexGrow: 1,
    paddingHorizontal: 16,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 16,
  },
  heading: {
    fontSize: 22,
    fontWeight: '900',
    marginTop: 14,
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
    maxWidth: 320,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'center',
    marginTop: 18,
    width: '100%',
    maxWidth: 320,
  },
  stepPillWrap: {
    alignItems: 'center',
    width: 72,
  },
  stepCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLine: {
    flex: 1,
    height: 2,
    marginTop: 13,
    borderRadius: 1,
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
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 12,
    letterSpacing: 0.7,
  },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: -6,
    marginBottom: 8,
  },
  dropdownLabel: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6,
  },
  dropdownTrigger: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  chipsScroll: {
    gap: 8,
    paddingBottom: 4,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  otpMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: -4,
    marginBottom: 16,
  },
  verifiedStateBox: {
    alignItems: 'center',
    paddingVertical: 22,
  },
  verifiedTitle: {
    fontSize: 20,
    fontWeight: '900',
    marginTop: 12,
  },
  verifiedSub: {
    fontSize: 13.5,
    marginTop: 4,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 13,
    borderWidth: 1,
    gap: 6,
  },
  backBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  pickerTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  customOptionRow: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
  },
  optionItem: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
});

export default RegisterScreen;
