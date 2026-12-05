import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import {
  useAuth as useClerkAuth,
  useUser as useClerkUser,
  useSignIn,
  useSignUp,
} from '@clerk/clerk-expo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import API_BASE_URL from '../config/api';
import { parseClerkAuthError } from '../components/common/PasswordRequirementsView';

const REMEMBER_EMAIL_STORAGE_KEY = 'kampus_remembered_student_email';

export interface StudentUser {
  userId: string;
  clerkId?: string;
  fullName: string;
  email: string;
  mobile: string;
  college: string;
  course: string;
  branch?: string;
  semester: string;
  academicYear?: string;
  enrollmentNo: string;
  avatarUrl: string;
  bio?: string;
  interests?: string[];
  skills?: string[];
  careerPreferences?: string[];
  verifiedBadge?: boolean;
  hasCompletedOnboarding?: boolean;
  role?: string;
}

export interface AuthResult {
  success: boolean;
  error?: string;
  message?: string;
  createdSessionId?: string | null;
  status?: string;
  verificationToken?: string;
}

export interface AuthContextType {
  user: StudentUser | null;
  token: string | null;
  isLoading: boolean;
  isAuthSubmitting: boolean;
  isAuthenticated: boolean;
  sessionInitTimedOut: boolean;
  restoreError: string | null;
  rememberedEmail: string;
  setRememberedEmail: (email: string | null) => Promise<void>;
  retrySessionRestore: () => void;
  bypassSessionInitWait: () => void;
  loginWithPassword: (email: string, password: string) => Promise<AuthResult>;
  sendEmailOtp: (email: string, purpose?: string) => Promise<AuthResult>;
  verifyOtpAndLogin: (email: string, code: string) => Promise<AuthResult>;
  verifyRegistrationOtp: (email: string, code: string) => Promise<AuthResult>;
  registerStudent: (formData: any) => Promise<AuthResult>;
  forgotPassword: (email: string) => Promise<AuthResult>;
  resetPassword: (email: string, code: string, newPass: string) => Promise<AuthResult>;
  logout: () => Promise<void>;
  updateProfile: (updates: Partial<StudentUser>) => Promise<void>;
  completeOnboarding: (updates: Partial<StudentUser>) => Promise<AuthResult>;
  syncBackendProfile: (profileData?: Partial<StudentUser>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function mapClerkUserToStudent(clerkUser: any): StudentUser {
  const meta = clerkUser?.unsafeMetadata || {};
  const primaryEmail = clerkUser?.primaryEmailAddress?.emailAddress || '';
  const firstName = clerkUser?.firstName || '';
  const lastName = clerkUser?.lastName || '';
  const derivedName = `${firstName} ${lastName}`.trim() || primaryEmail.split('@')[0] || 'KAMPUS Student';

  const hasExplicitFlag = typeof meta.hasCompletedOnboarding === 'boolean';
  const legacyCompleted = Boolean(meta.college && meta.course);

  return {
    userId: clerkUser?.id || 'usr_unknown',
    clerkId: clerkUser?.id || '',
    fullName: (meta.fullName as string) || clerkUser?.fullName || derivedName,
    email: primaryEmail,
    mobile: (meta.mobile as string) || clerkUser?.phoneNumbers?.[0]?.phoneNumber || '',
    college: (meta.college as string) || '',
    course: (meta.course as string) || '',
    branch: (meta.branch as string) || '',
    semester: (meta.semester as string) || '1',
    academicYear: (meta.academicYear as string) || '',
    enrollmentNo: (meta.enrollmentNo as string) || '',
    avatarUrl:
      clerkUser?.imageUrl ||
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
    bio: (meta.bio as string) || 'Passionate student navigating campus life & academic excellence.',
    interests: Array.isArray(meta.interests) ? meta.interests : [],
    skills: Array.isArray(meta.skills) ? meta.skills : [],
    careerPreferences: Array.isArray(meta.careerPreferences) ? meta.careerPreferences : [],
    verifiedBadge: true,
    hasCompletedOnboarding: hasExplicitFlag ? Boolean(meta.hasCompletedOnboarding) : legacyCompleted,
    role: 'student',
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isLoaded: isAuthLoaded, isSignedIn, userId, getToken, signOut } = useClerkAuth();
  const { user: clerkUser, isLoaded: isUserLoaded } = useClerkUser();
  const { isLoaded: isSignInLoaded, signIn, setActive: setSignInActive } = useSignIn();
  const { isLoaded: isSignUpLoaded, signUp, setActive: setSignUpActive } = useSignUp();

  const [user, setUser] = useState<StudentUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);
  const [sessionInitTimedOut, setSessionInitTimedOut] = useState(false);
  const [bypassInitWait, setBypassInitWait] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreNonce, setRestoreNonce] = useState(0);
  const [rememberedEmail, setRememberedEmailState] = useState('');

  const isSyncingRef = useRef(false);

  // Load non-sensitive remembered email once
  useEffect(() => {
    AsyncStorage.getItem(REMEMBER_EMAIL_STORAGE_KEY)
      .then((val) => {
        if (val) setRememberedEmailState(val);
      })
      .catch(() => {});
  }, []);

  const setRememberedEmail = useCallback(async (email: string | null) => {
    const clean = (email || '').trim().toLowerCase();
    setRememberedEmailState(clean);
    try {
      if (clean) {
        await AsyncStorage.setItem(REMEMBER_EMAIL_STORAGE_KEY, clean);
      } else {
        await AsyncStorage.removeItem(REMEMBER_EMAIL_STORAGE_KEY);
      }
    } catch {
      // ignore storage warning
    }
  }, []);

  // Launch failsafe timer so slow/offline cold start never traps the user on Splash forever
  useEffect(() => {
    if (isAuthLoaded && (!isSignedIn || isUserLoaded || Boolean(user))) {
      setSessionInitTimedOut(false);
      setRestoreError(null);
      return;
    }

    const timer = setTimeout(() => {
      if (!isAuthLoaded || (isSignedIn && !isUserLoaded && !user)) {
        setSessionInitTimedOut(true);
        setRestoreError('Authentication session restoration timed out. Check internet connectivity.');
      }
    }, 6500);

    return () => clearTimeout(timer);
  }, [isAuthLoaded, isSignedIn, isUserLoaded, user, restoreNonce]);

  const syncBackendProfileInternal = useCallback(
    async (profileData: Partial<StudentUser>, jwtToken?: string | null) => {
      try {
        const activeToken = jwtToken || token || (await getToken());
        const payload = {
          clerkId: profileData.clerkId || userId || clerkUser?.id,
          email: profileData.email || clerkUser?.primaryEmailAddress?.emailAddress,
          fullName: profileData.fullName,
          mobile: profileData.mobile,
          college: profileData.college,
          course: profileData.course,
          branch: profileData.branch,
          semester: profileData.semester,
          academicYear: profileData.academicYear,
          enrollmentNo: profileData.enrollmentNo,
          bio: profileData.bio,
          interests: profileData.interests,
          skills: profileData.skills,
          hasCompletedOnboarding: profileData.hasCompletedOnboarding,
        };

        const res = await fetch(`${API_BASE_URL}/api/auth/sync-profile`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
          },
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          const data = await res.json();
          if (data.success && data.user) {
            setUser((prev) =>
              prev
                ? {
                    ...prev,
                    ...data.user,
                    hasCompletedOnboarding:
                      typeof prev.hasCompletedOnboarding === 'boolean' && prev.hasCompletedOnboarding
                        ? true
                        : Boolean(data.hasCompletedOnboarding ?? data.user.hasCompletedOnboarding),
                  }
                : data.user
            );
          }
        }
      } catch (err: any) {
        // Non-blocking background sync: never break an active Clerk session offline
        console.warn('[Profile Backend Sync Notice]:', err?.message);
      }
    },
    [token, getToken, userId, clerkUser]
  );

  // Restore & sync Clerk session securely
  useEffect(() => {
    let isMounted = true;

    async function syncClerkSession() {
      if (!isAuthLoaded) return;

      if (!isSignedIn) {
        if (isMounted) {
          setUser(null);
          setToken(null);
          setRestoreError(null);
        }
        return;
      }

      try {
        const sessionToken = await getToken();
        if (!isMounted) return;
        setToken(sessionToken);

        if (clerkUser) {
          const mapped = mapClerkUserToStudent(clerkUser);
          if (isMounted) setUser(mapped);

          if (!isSyncingRef.current) {
            isSyncingRef.current = true;
            void syncBackendProfileInternal(mapped, sessionToken).finally(() => {
              isSyncingRef.current = false;
            });
          }
        } else if (userId) {
          setUser((prev) =>
            prev || {
              userId,
              clerkId: userId,
              fullName: 'KAMPUS Student',
              email: '',
              mobile: '',
              college: '',
              course: '',
              semester: '1',
              enrollmentNo: '',
              avatarUrl:
                'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
              verifiedBadge: true,
              hasCompletedOnboarding: false,
              role: 'student',
            }
          );
        }
      } catch (err: any) {
        if (isMounted) {
          setRestoreError(err?.message || 'Unable to restore previous session cleanly.');
        }
      }
    }

    void syncClerkSession();
    return () => {
      isMounted = false;
    };
  }, [isAuthLoaded, isSignedIn, clerkUser, userId, getToken, restoreNonce]);

  const retrySessionRestore = useCallback(() => {
    setSessionInitTimedOut(false);
    setRestoreError(null);
    setBypassInitWait(false);
    setRestoreNonce((n) => n + 1);
  }, []);

  const bypassSessionInitWait = useCallback(() => {
    setBypassInitWait(true);
    setSessionInitTimedOut(false);
  }, []);

  const syncBackendProfile = useCallback(
    async (profileData?: Partial<StudentUser>) => {
      if (profileData) {
        await syncBackendProfileInternal(profileData);
      } else if (user) {
        await syncBackendProfileInternal(user);
      }
    },
    [user, syncBackendProfileInternal]
  );

  const loginWithPassword = async (email: string, password: string): Promise<AuthResult> => {
    if (!isSignInLoaded || !signIn) {
      return { success: false, error: 'Authentication engine is initializing. Please retry in a moment.' };
    }

    setIsAuthSubmitting(true);
    try {
      const result = await signIn.create({
        identifier: email.trim().toLowerCase(),
        password,
      });

      if (result.status === 'complete') {
        if (setSignInActive) {
          await setSignInActive({ session: result.createdSessionId });
        }
        return { success: true, createdSessionId: result.createdSessionId };
      }

      if (result.status === 'needs_first_factor') {
        return {
          success: false,
          error: 'Additional verification required for this account.',
          status: result.status,
        };
      }

      return { success: false, error: `Login status: ${result.status}` };
    } catch (err: any) {
      return { success: false, error: parseClerkAuthError(err) };
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const sendEmailOtp = async (email: string): Promise<AuthResult> => {
    if (!isSignInLoaded || !signIn) {
      return { success: false, error: 'Authentication engine is initializing.' };
    }

    setIsAuthSubmitting(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const res = await signIn.create({ identifier: cleanEmail });
      const emailFactor: any = res.supportedFirstFactors?.find((f: any) => f.strategy === 'email_code');

      if (!emailFactor) {
        return {
          success: false,
          error: 'Email code login is not enabled for this account. Please use password login.',
        };
      }

      await signIn.prepareFirstFactor({
        strategy: 'email_code',
        emailAddressId: emailFactor.emailAddressId,
      });

      return { success: true, message: 'Verification code sent.' };
    } catch (err: any) {
      const clerkErr = err.errors?.[0];
      return {
        success: false,
        error: clerkErr?.longMessage || clerkErr?.message || err.message || 'Could not send OTP.',
      };
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const verifyOtpAndLogin = async (_email: string, code: string): Promise<AuthResult> => {
    if (!isSignInLoaded || !signIn) {
      return { success: false, error: 'Authentication engine is initializing.' };
    }

    setIsAuthSubmitting(true);
    try {
      const res = await signIn.attemptFirstFactor({
        strategy: 'email_code',
        code: code.trim(),
      });

      if (res.status === 'complete') {
        if (setSignInActive) {
          await setSignInActive({ session: res.createdSessionId });
        }
        return { success: true, createdSessionId: res.createdSessionId };
      }

      return { success: false, error: `Verification status: ${res.status}` };
    } catch (err: any) {
      const clerkErr = err.errors?.[0];
      return {
        success: false,
        error: clerkErr?.longMessage || clerkErr?.message || err.message || 'OTP verification failed.',
      };
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const registerStudent = async (formData: any): Promise<AuthResult> => {
    if (!isSignUpLoaded || !signUp) {
      return { success: false, error: 'Registration engine is initializing.' };
    }

    setIsAuthSubmitting(true);
    try {
      const emailClean = formData.email.trim().toLowerCase();
      const parts = (formData.fullName || '').trim().split(' ');
      const firstName = parts[0] || 'KAMPUS';
      const lastName = parts.slice(1).join(' ') || 'Student';

      await signUp.create({
        emailAddress: emailClean,
        password: formData.password,
        firstName,
        lastName,
        unsafeMetadata: {
          fullName: formData.fullName,
          mobile: formData.mobile || '',
          college: formData.college,
          course: formData.course,
          branch: formData.branch || '',
          semester: formData.semester || '1',
          academicYear: formData.academicYear || '',
          enrollmentNo: formData.enrollmentNo || '',
          hasCompletedOnboarding: false,
        },
      });

      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
      return { success: true, message: 'Verification code dispatched to your email.' };
    } catch (err: any) {
      return { success: false, error: parseClerkAuthError(err) };
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const verifyRegistrationOtp = async (_email: string, code: string): Promise<AuthResult> => {
    if (!isSignUpLoaded || !signUp) {
      return { success: false, error: 'Registration engine is initializing.' };
    }

    setIsAuthSubmitting(true);
    try {
      const completeSignUp = await signUp.attemptEmailAddressVerification({
        code: code.trim(),
      });

      if (completeSignUp.status === 'complete') {
        if (setSignUpActive) {
          await setSignUpActive({ session: completeSignUp.createdSessionId });
        }
        return { success: true, createdSessionId: completeSignUp.createdSessionId };
      }

      return { success: false, error: `Verification status: ${completeSignUp.status}` };
    } catch (err: any) {
      return { success: false, error: parseClerkAuthError(err) };
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const forgotPassword = async (email: string): Promise<AuthResult> => {
    if (!isSignInLoaded || !signIn) {
      return { success: false, error: 'Authentication engine is initializing.' };
    }

    setIsAuthSubmitting(true);
    try {
      await signIn.create({
        strategy: 'reset_password_email_code',
        identifier: email.trim().toLowerCase(),
      });
      return { success: true, message: 'Password reset code sent to your email.' };
    } catch (err: any) {
      return { success: false, error: parseClerkAuthError(err) };
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const resetPassword = async (_email: string, code: string, newPass: string): Promise<AuthResult> => {
    if (!isSignInLoaded || !signIn) {
      return { success: false, error: 'Authentication engine is initializing.' };
    }

    setIsAuthSubmitting(true);
    try {
      const result = await signIn.attemptFirstFactor({
        strategy: 'reset_password_email_code',
        code: code.trim(),
        password: newPass,
      });

      if (result.status === 'complete') {
        if (setSignInActive) {
          await setSignInActive({ session: result.createdSessionId });
        }
        return { success: true, createdSessionId: result.createdSessionId };
      }

      return { success: true, message: 'Password updated. Please sign in.' };
    } catch (err: any) {
      return { success: false, error: parseClerkAuthError(err) };
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const logout = async () => {
    try {
      setIsAuthSubmitting(true);
      await signOut();
      setUser(null);
      setToken(null);
    } catch (err: any) {
      console.warn('[Logout Notice]:', err?.message);
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const updateProfile = async (updates: Partial<StudentUser>) => {
    setUser((prev) => (prev ? { ...prev, ...updates } : null));
    if (clerkUser && typeof clerkUser.update === 'function') {
      try {
        await clerkUser.update({
          unsafeMetadata: {
            ...(clerkUser.unsafeMetadata || {}),
            ...(updates.fullName !== undefined ? { fullName: updates.fullName } : {}),
            ...(updates.mobile !== undefined ? { mobile: updates.mobile } : {}),
            ...(updates.college !== undefined ? { college: updates.college } : {}),
            ...(updates.course !== undefined ? { course: updates.course } : {}),
            ...(updates.branch !== undefined ? { branch: updates.branch } : {}),
            ...(updates.semester !== undefined ? { semester: updates.semester } : {}),
            ...(updates.enrollmentNo !== undefined ? { enrollmentNo: updates.enrollmentNo } : {}),
            ...(updates.bio !== undefined ? { bio: updates.bio } : {}),
            ...(updates.interests !== undefined ? { interests: updates.interests } : {}),
            ...(updates.skills !== undefined ? { skills: updates.skills } : {}),
          },
        });
      } catch (err: any) {
        console.warn('[Clerk Profile Update Warning]:', err?.message);
      }
    }
    await syncBackendProfile(updates);
  };

  const completeOnboarding = async (updates: Partial<StudentUser>): Promise<AuthResult> => {
    setIsAuthSubmitting(true);
    try {
      const merged: Partial<StudentUser> = {
        ...user,
        ...updates,
        hasCompletedOnboarding: true,
      };

      // Update Clerk user metadata first so session restores accurately across app launches
      if (clerkUser && typeof clerkUser.update === 'function') {
        try {
          await clerkUser.update({
            unsafeMetadata: {
              ...(clerkUser.unsafeMetadata || {}),
              fullName: merged.fullName,
              college: merged.college,
              course: merged.course,
              branch: merged.branch || '',
              semester: merged.semester || '1',
              academicYear: merged.academicYear || '',
              bio: merged.bio,
              interests: merged.interests || [],
              skills: merged.skills || [],
              hasCompletedOnboarding: true,
            },
          });
        } catch (clerkErr: any) {
          console.warn('[Clerk Onboarding Metadata Sync Warning]:', clerkErr?.message);
        }
      }

      // Persist to KAMPUS Backend /api/auth/complete-onboarding
      const activeToken = token || (await getToken());
      try {
        await fetch(`${API_BASE_URL}/api/auth/complete-onboarding`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
          },
          body: JSON.stringify({
            userId: user?.userId,
            clerkId: user?.clerkId || clerkUser?.id,
            fullName: merged.fullName,
            email: merged.email,
            onboardingData: {
              name: merged.fullName,
              email: merged.email,
              college: merged.college,
              course: merged.course,
              branch: merged.branch,
              semester: merged.semester,
              academicYear: merged.academicYear,
              bio: merged.bio,
              interests: merged.interests || [],
              skills: merged.skills || [],
            },
          }),
        });
      } catch (apiErr: any) {
        console.warn('[Backend Onboarding Sync Warning]:', apiErr?.message);
      }

      setUser((prev) => (prev ? { ...prev, ...merged, hasCompletedOnboarding: true } : (merged as StudentUser)));
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Could not finalize onboarding.' };
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  // Authoritative Launch Initialization Check: ONLY true during initial cold-start session restoration!
  // Form submits use `isAuthSubmitting` so NavigationContainer NEVER unmounts while logging in or registering.
  const isInitializing =
    !bypassInitWait && (!isAuthLoaded || (Boolean(isSignedIn) && !isUserLoaded && !user));
  const isAuthenticated = Boolean(isAuthLoaded && isSignedIn);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading: isInitializing,
        isAuthSubmitting,
        isAuthenticated,
        sessionInitTimedOut,
        restoreError,
        rememberedEmail,
        setRememberedEmail,
        retrySessionRestore,
        bypassSessionInitWait,
        loginWithPassword,
        sendEmailOtp,
        verifyOtpAndLogin,
        verifyRegistrationOtp,
        registerStudent,
        forgotPassword,
        resetPassword,
        logout,
        updateProfile,
        completeOnboarding,
        syncBackendProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
