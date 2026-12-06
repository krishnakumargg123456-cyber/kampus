import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Switch,
  Alert,
  Modal,
  TextInput,
  ActivityIndicator,
  Share,
  Platform,
  StatusBar as RNStatusBar,
  Image,
  KeyboardAvoidingView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Award,
  Calendar,
  Check,
  Shield,
  Moon,
  Sun,
  Smartphone,
  Bell,
  Lock,
  Download,
  Trash2,
  LogOut,
  ChevronRight,
  Globe,
  Eye,
  HelpCircle,
  ShieldCheck,
  User,
  CheckCircle2,
  AlertTriangle,
  X,
  Send,
  FileText,
  BookOpen,
  Sparkles,
  RefreshCw,
  PackageCheck,
} from 'lucide-react-native';
import * as Updates from 'expo-updates';
import {
  getOtaDiagnostics,
  checkAndDownloadUpdateSafely,
  applyPendingUpdateNow,
} from '../../services/otaUpdates';
import { useTheme, ThemePreference } from '../../theme/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import {
  AppRelease,
  downloadAndOpenAppRelease,
  getAppReleaseHistory,
  getInstalledAppVersionCode,
  getLatestAppRelease,
  reportAppReleaseAdoption,
} from '../../services/appReleases';
import {
  settingsApi,
  accountApi,
  AccountSummary,
  NotificationPreferences,
  ProfileVisibility,
} from '../../services/profileSettingsApi';

interface CachedSettingsSnapshot {
  notifications?: NotificationPreferences;
  profileVisibility?: ProfileVisibility;
  showNotes?: boolean;
  showAchievements?: boolean;
  showEvents?: boolean;
  searchableByStudents?: boolean;
  language?: 'en' | 'hi';
  reduceMotion?: boolean;
}

const SUPPORT_CATEGORIES = ['General Help', 'Bug Report', 'Account & Login', 'Feature Request'] as const;

const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  studyReminders: true,
  assignmentDeadlines: true,
  campusEvents: true,
  communityAlerts: true,
  announcements: true,
  general: true,
};

export const SettingsScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark, themePreference, setThemePreference } = useTheme();
  const { user, token, logout } = useAuth();

  // Settings State
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncState, setSyncState] = useState<'idle' | 'saving' | 'saved' | 'local'>('idle');
  const [accountSummary, setAccountSummary] = useState<AccountSummary | null>(null);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Notifications
  const [notifications, setNotifications] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFS);

  // Privacy
  const [profileVisibility, setProfileVisibility] = useState<ProfileVisibility>('KAMPUS Members');
  const [showNotes, setShowNotes] = useState(true);
  const [showAchievements, setShowAchievements] = useState(true);
  const [showEvents, setShowEvents] = useState(true);
  const [searchableByStudents, setSearchableByStudents] = useState(true);

  // App & Regional
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [reduceMotion, setReduceMotion] = useState(false);

  // Modals
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deleteConfirmationInput, setDeleteConfirmationInput] = useState('');
  const [deleteReason, setDeleteReason] = useState('Graduating');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  const [supportModalVisible, setSupportModalVisible] = useState(false);
  const [supportCategory, setSupportCategory] = useState<string>('General Help');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [isSubmittingSupport, setIsSubmittingSupport] = useState(false);

  const [isExporting, setIsExporting] = useState(false);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [isCheckingApkUpdate, setIsCheckingApkUpdate] = useState(false);
  const [isDownloadingApkUpdate, setIsDownloadingApkUpdate] = useState(false);
  const [apkDownloadProgress, setApkDownloadProgress] = useState(0);
  const [availableAppRelease, setAvailableAppRelease] = useState<AppRelease | null>(null);
  const [apkUpdateHistory, setApkUpdateHistory] = useState<AppRelease[]>([]);
  const [apkUpdateAvailable, setApkUpdateAvailable] = useState(false);
  const { isUpdatePending, isDownloading: isOtaDownloading } = Updates.useUpdates();
  const otaInfo = getOtaDiagnostics();

  useEffect(() => {
    let active = true;
    const reportInstalledRelease = async () => {
      try {
        const pending = await AsyncStorage.getItem('@kampus_pending_app_release');
        if (!pending) return;
        const parsed = JSON.parse(pending) as { releaseId?: string; versionCode?: number };
        if (!parsed.releaseId || typeof parsed.versionCode !== 'number' ||
          !Number.isSafeInteger(parsed.versionCode) || getInstalledAppVersionCode() < parsed.versionCode) return;
        await reportAppReleaseAdoption({ id: parsed.releaseId }, token);
        if (active) await AsyncStorage.removeItem('@kampus_pending_app_release');
      } catch (error) {
        console.warn('Unable to report installed APK update:', error instanceof Error ? error.message : error);
      }
    };
    if (token) void reportInstalledRelease();
    return () => { active = false; };
  }, [token]);

  const cacheKey = `@kampus_settings_cache_${user?.userId || 'default'}`;

  const markSyncStatus = useCallback((status: 'saved' | 'local') => {
    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current);
    }
    setSyncState(status);
    syncTimerRef.current = setTimeout(() => {
      setSyncState('idle');
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current);
      }
    };
  }, []);

  const persistLocalCache = useCallback(
    async (partial: Partial<CachedSettingsSnapshot>) => {
      try {
        const raw = await AsyncStorage.getItem(cacheKey);
        const existing: CachedSettingsSnapshot = raw ? JSON.parse(raw) : {};
        const merged: CachedSettingsSnapshot = {
          ...existing,
          ...partial,
          notifications: partial.notifications
            ? { ...(existing.notifications || {}), ...partial.notifications } as NotificationPreferences
            : existing.notifications,
        };
        await AsyncStorage.setItem(cacheKey, JSON.stringify(merged));
      } catch {
        // non-fatal local storage fallback
      }
    },
    [cacheKey]
  );

  // Load Settings from Local Cache first, then Sync from Backend
  const loadSettings = useCallback(
    async (isPullRefresh = false) => {
      if (isPullRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        // 1. Hydrate fast from AsyncStorage cache
        let cached: CachedSettingsSnapshot | null = null;
        try {
          const rawCache = await AsyncStorage.getItem(cacheKey);
          if (rawCache) {
            cached = JSON.parse(rawCache) as CachedSettingsSnapshot;
            if (cached.notifications) {
              setNotifications((prev) => ({ ...prev, ...cached!.notifications }));
            }
            if (cached.profileVisibility) {
              setProfileVisibility(cached.profileVisibility);
            }
            if (typeof cached.showNotes === 'boolean') setShowNotes(cached.showNotes);
            if (typeof cached.showAchievements === 'boolean') setShowAchievements(cached.showAchievements);
            if (typeof cached.showEvents === 'boolean') setShowEvents(cached.showEvents);
            if (typeof cached.searchableByStudents === 'boolean') {
              setSearchableByStudents(cached.searchableByStudents);
            }
            if (cached.language === 'en' || cached.language === 'hi') {
              setLanguage(cached.language);
            }
            if (typeof cached.reduceMotion === 'boolean') {
              setReduceMotion(cached.reduceMotion);
            }
          }
        } catch {
          // ignore corrupted cache
        }

        // 2. Fetch live state from backend
        const [data, notifs, account] = await Promise.all([
          settingsApi.getSettings(token, user?.userId).catch(() => null),
          settingsApi.getNotifications(token, user?.userId).catch(() => null),
          accountApi.getAccount(token, user?.userId).catch(() => null),
        ]);

        if (account) {
          setAccountSummary(account);
        }

        const mergedSnapshot: CachedSettingsSnapshot = { ...(cached || {}) };

        const resolvedNotifs = notifs || data?.notifications;
        if (resolvedNotifs) {
          const mergedNotifs: NotificationPreferences = {
            ...DEFAULT_NOTIFICATION_PREFS,
            ...(cached?.notifications || {}),
            ...resolvedNotifs,
          };
          setNotifications(mergedNotifs);
          mergedSnapshot.notifications = mergedNotifs;
        }

        if (data) {
          if (data.privacy?.profileVisibility) {
            setProfileVisibility(data.privacy.profileVisibility);
            mergedSnapshot.profileVisibility = data.privacy.profileVisibility;
          }
          if (data.privacy?.activityVisibility) {
            const notesVal = Boolean(data.privacy.activityVisibility.notes);
            const achVal = Boolean(data.privacy.activityVisibility.achievements);
            const eventsVal = Boolean(data.privacy.activityVisibility.events);
            setShowNotes(notesVal);
            setShowAchievements(achVal);
            setShowEvents(eventsVal);
            mergedSnapshot.showNotes = notesVal;
            mergedSnapshot.showAchievements = achVal;
            mergedSnapshot.showEvents = eventsVal;
          }
          if (data.privacy?.discovery) {
            const discVal = Boolean(data.privacy.discovery.searchableByStudents);
            setSearchableByStudents(discVal);
            mergedSnapshot.searchableByStudents = discVal;
          }
          if (data.appearance?.reduceMotion !== undefined) {
            const rmVal = Boolean(data.appearance.reduceMotion);
            setReduceMotion(rmVal);
            mergedSnapshot.reduceMotion = rmVal;
          }
          if (data.languageRegion?.language === 'en' || data.languageRegion?.language === 'hi') {
            setLanguage(data.languageRegion.language);
            mergedSnapshot.language = data.languageRegion.language;
          }
        }

        await persistLocalCache(mergedSnapshot);
      } catch (err: any) {
        console.warn('Failed to load settings:', err?.message || err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, user?.userId, cacheKey, persistLocalCache]
  );

  useEffect(() => {
    void loadSettings(false);
  }, [loadSettings]);

  const handleBack = () => {
    if (navigation?.canGoBack?.()) {
      navigation.goBack();
    } else {
      navigation?.navigate?.('MainTabs');
    }
  };

  // Appearance Handlers
  const handleSelectTheme = async (pref: ThemePreference) => {
    setThemePreference(pref);
    setSyncState('saving');
    try {
      await settingsApi.updateSettings(
        { appearance: { theme: pref } as any },
        token,
        user?.userId
      );
      markSyncStatus('saved');
    } catch {
      markSyncStatus('local');
    }
  };

  const handleToggleReduceMotion = async (nextVal: boolean) => {
    setReduceMotion(nextVal);
    await persistLocalCache({ reduceMotion: nextVal });
    setSyncState('saving');
    try {
      await settingsApi.updateSettings(
        {
          appearance: { reduceMotion: nextVal } as any,
          accessibility: { reduceMotion: nextVal } as any,
        },
        token,
        user?.userId
      );
      markSyncStatus('saved');
    } catch {
      markSyncStatus('local');
    }
  };

  // Handle Notification Toggle
  const handleToggleNotification = async (key: keyof NotificationPreferences) => {
    const previous = notifications;
    const updated = !notifications[key];
    const newPrefs = { ...notifications, [key]: updated };
    setNotifications(newPrefs);
    await persistLocalCache({ notifications: newPrefs });

    try {
      setSyncState('saving');
      await settingsApi.updateNotifications({ [key]: updated }, token, user?.userId);
      markSyncStatus('saved');
    } catch (err: any) {
      const httpStatus = Number(err?.status || 0);
      if (httpStatus >= 400 && httpStatus < 500) {
        setNotifications(previous);
        await persistLocalCache({ notifications: previous });
        setSyncState('idle');
        Alert.alert('Update Failed', err?.message || 'Failed to update notification preference.');
        return;
      }
      // Resilient fallback: also sync via /api/settings and keep saved locally
      try {
        await settingsApi.updateSettings({ notifications: newPrefs } as any, token, user?.userId);
        markSyncStatus('saved');
      } catch {
        markSyncStatus('local');
      }
    }
  };

  // Handle Privacy Change
  const handleChangeVisibility = async (val: ProfileVisibility) => {
    const prev = profileVisibility;
    setProfileVisibility(val);
    await persistLocalCache({ profileVisibility: val });
    try {
      setSyncState('saving');
      await settingsApi.updatePrivacy({ profileVisibility: val }, token, user?.userId);
      markSyncStatus('saved');
    } catch (err: any) {
      const httpStatus = Number(err?.status || 0);
      if (httpStatus >= 400 && httpStatus < 500) {
        setProfileVisibility(prev);
        await persistLocalCache({ profileVisibility: prev });
        setSyncState('idle');
        Alert.alert('Error', err?.message || 'Failed to update profile visibility.');
      } else {
        markSyncStatus('local');
      }
    }
  };

  const handleToggleActivity = async (key: 'notes' | 'achievements' | 'events', currentVal: boolean) => {
    const nextVal = !currentVal;
    const cachePatch: Partial<CachedSettingsSnapshot> =
      key === 'notes'
        ? { showNotes: nextVal }
        : key === 'achievements'
        ? { showAchievements: nextVal }
        : { showEvents: nextVal };

    if (key === 'notes') setShowNotes(nextVal);
    if (key === 'achievements') setShowAchievements(nextVal);
    if (key === 'events') setShowEvents(nextVal);
    await persistLocalCache(cachePatch);

    try {
      setSyncState('saving');
      await settingsApi.updatePrivacy(
        { activityVisibility: { [key]: nextVal } as any },
        token,
        user?.userId
      );
      markSyncStatus('saved');
    } catch (err: any) {
      const httpStatus = Number(err?.status || 0);
      if (httpStatus >= 400 && httpStatus < 500) {
        if (key === 'notes') setShowNotes(currentVal);
        if (key === 'achievements') setShowAchievements(currentVal);
        if (key === 'events') setShowEvents(currentVal);
        await persistLocalCache(
          key === 'notes'
            ? { showNotes: currentVal }
            : key === 'achievements'
            ? { showAchievements: currentVal }
            : { showEvents: currentVal }
        );
        setSyncState('idle');
        Alert.alert('Error', err?.message || 'Failed to update activity visibility.');
      } else {
        markSyncStatus('local');
      }
    }
  };

  const handleToggleSearchable = async () => {
    const prevVal = searchableByStudents;
    const nextVal = !prevVal;
    setSearchableByStudents(nextVal);
    await persistLocalCache({ searchableByStudents: nextVal });
    try {
      setSyncState('saving');
      await settingsApi.updatePrivacy(
        { discovery: { searchableByStudents: nextVal } as any },
        token,
        user?.userId
      );
      markSyncStatus('saved');
    } catch (err: any) {
      const httpStatus = Number(err?.status || 0);
      if (httpStatus >= 400 && httpStatus < 500) {
        setSearchableByStudents(prevVal);
        await persistLocalCache({ searchableByStudents: prevVal });
        setSyncState('idle');
        Alert.alert('Error', err?.message || 'Failed to update discovery settings.');
      } else {
        markSyncStatus('local');
      }
    }
  };

  // Language Handler
  const handleChangeLanguage = async (nextLang: 'en' | 'hi') => {
    if (language === nextLang) return;
    setLanguage(nextLang);
    await persistLocalCache({ language: nextLang });
    setSyncState('saving');
    try {
      await settingsApi.updateSettings(
        { languageRegion: { language: nextLang } as any },
        token,
        user?.userId
      );
      markSyncStatus('saved');
    } catch {
      markSyncStatus('local');
    }
  };

  // Export User Data
  const handleExportData = async () => {
    try {
      setIsExporting(true);
      const data = await accountApi.exportData(token, user?.userId);
      const jsonString = JSON.stringify(data, null, 2);

      await Share.share({
        title: 'KAMPUS_Student_Data_Export.json',
        message: jsonString,
      });
    } catch (err: any) {
      Alert.alert('Export Failed', err.message || 'Could not export account data.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleCheckUpdates = async () => {
    if (isCheckingUpdate) return;
    if (isUpdatePending) {
      Alert.alert(
        'Update Ready to Apply',
        'A newer KAMPUS update has already been downloaded in the background. Restart KAMPUS now to activate it.',
        [
          { text: 'Later', style: 'cancel' },
          {
            text: 'Restart & Update Now',
            onPress: () => {
              void applyPendingUpdateNow().catch(() => {});
            },
          },
        ]
      );
      return;
    }

    setIsCheckingUpdate(true);
    try {
      const result = await checkAndDownloadUpdateSafely();
      if (result.status === 'downloaded') {
        Alert.alert(
          'Update Downloaded',
          'A new KAMPUS update is ready. Restart now or apply automatically on your next launch.',
          [
            { text: 'Next Launch', style: 'cancel' },
            {
              text: 'Restart Now',
              onPress: () => {
                void applyPendingUpdateNow().catch(() => {});
              },
            },
          ]
        );
      } else if (result.status === 'up-to-date') {
        Alert.alert(
          'KAMPUS is Up to Date',
          `Version ${otaInfo.appVersion} (Runtime ${otaInfo.runtimeVersion} • Channel: ${otaInfo.channel}${otaInfo.updateId ? ` • OTA ${otaInfo.updateId.slice(0, 8)}` : ' • Embedded'})`
        );
      } else if (result.status === 'timeout') {
        Alert.alert('Network Timeout', 'Could not reach the update server right now. Try again on stable Wi-Fi or mobile data.');
      } else if (result.status === 'unsupported') {
        Alert.alert('Development Runtime', result.reason || 'OTA updates are enabled in preview/production APK builds.');
      } else {
        Alert.alert('Update Check', result.reason || 'Unable to check for updates right now.');
      }
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const handleCheckApkUpdates = async () => {
    if (isCheckingApkUpdate) return;
    setIsCheckingApkUpdate(true);
    try {
      const [check, history] = await Promise.all([getLatestAppRelease(), getAppReleaseHistory()]);
      setAvailableAppRelease(check.release);
      setApkUpdateAvailable(check.updateAvailable);
      setApkUpdateHistory(history);
      if (check.endpointUnavailable) {
        await handleCheckUpdates();
      } else if (!check.release || !check.updateAvailable) {
        Alert.alert('KAMPUS is up to date', `Installed Android version code: ${getInstalledAppVersionCode()}.`);
      }
    } catch (error) {
      Alert.alert(
        'Could not check APK updates',
        error instanceof Error ? error.message : 'The release service is unavailable. Try again later.'
      );
    } finally {
      setIsCheckingApkUpdate(false);
    }
  };

  const handleInstallApkUpdate = async () => {
    if (!availableAppRelease || isDownloadingApkUpdate) return;
    setIsDownloadingApkUpdate(true);
    setApkDownloadProgress(0);
    try {
      await downloadAndOpenAppRelease(
        availableAppRelease,
        setApkDownloadProgress,
        () => AsyncStorage.setItem('@kampus_pending_app_release', JSON.stringify({
          releaseId: availableAppRelease.id,
          versionCode: availableAppRelease.versionCode,
        }))
      );
      setApkDownloadProgress(1);
    } catch (error) {
      Alert.alert(
        'APK update not installed',
        error instanceof Error ? error.message : 'KAMPUS could not verify or open the Android installer.'
      );
    } finally {
      setIsDownloadingApkUpdate(false);
    }
  };

  // Account Deletion
  const handleConfirmDelete = async () => {
    if (deleteConfirmationInput.trim() !== 'DELETE MY ACCOUNT') {
      Alert.alert('Validation Error', 'Please type "DELETE MY ACCOUNT" exactly as shown.');
      return;
    }

    try {
      setIsDeletingAccount(true);
      await accountApi.deleteAccount('DELETE MY ACCOUNT', deleteReason, token, user?.userId);
      setDeleteModalVisible(false);
      Alert.alert(
        'Account Deleted',
        'Your KAMPUS account and all associated data have been permanently removed.',
        [
          {
            text: 'OK',
            onPress: async () => {
              await logout();
            },
          },
        ]
      );
    } catch (err: any) {
      Alert.alert('Deletion Failed', err.message || 'Could not delete account.');
    } finally {
      setIsDeletingAccount(false);
    }
  };

  // Support Submission (Real Backend Endpoint)
  const handleSubmitSupport = async () => {
    if (!supportSubject.trim() || !supportMessage.trim()) {
      Alert.alert('Required Fields', 'Please provide both a subject and a detailed message.');
      return;
    }

    try {
      setIsSubmittingSupport(true);
      const ticket = await settingsApi.submitSupportTicket(
        {
          userId: user?.userId || 'student_default',
          category: supportCategory,
          subject: supportSubject.trim(),
          description: supportMessage.trim(),
        },
        token,
        user?.userId
      );
      setSupportModalVisible(false);
      setSupportSubject('');
      setSupportMessage('');
      setSupportCategory('General Help');
      Alert.alert(
        'Support Ticket Created',
        `Ticket ${ticket.id} has been logged under "${ticket.category}". Our student support team will review your query within 24 hours.`
      );
    } catch (err: any) {
      Alert.alert('Submission Failed', err?.message || 'Unable to submit support ticket right now. Please try again.');
    } finally {
      setIsSubmittingSupport(false);
    }
  };

  // Logout
  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to log out of KAMPUS?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await logout();
        },
      },
    ]);
  };

  const statusBarHeight = Platform.OS === 'android' ? (RNStatusBar.currentHeight || 0) : 0;
  const safeTopPadding = Platform.OS === 'ios'
    ? Math.max(insets.top, 44)
    : Math.max(insets.top, statusBarHeight, 38) + 8;

  const displayName = accountSummary?.fullName || user?.fullName || 'KAMPUS Student';
  const displayEmail = accountSummary?.email || user?.email || 'student@kampus.edu';
  const isVerifiedAccount = Boolean(accountSummary?.emailVerified || user?.verifiedBadge);
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={colors.surface} translucent={true} />

      {/* Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: safeTopPadding,
            backgroundColor: colors.surface,
            borderBottomColor: '#F7941D',
            borderBottomWidth: 2,
          },
        ]}
      >
        <View style={styles.headerRow}>
          <TouchableOpacity
            style={[
              styles.headerBackBtn,
              { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight },
            ]}
            onPress={handleBack}
            activeOpacity={0.7}
            accessibilityLabel="Go back"
          >
            <ArrowLeft size={20} color={colors.text} />
          </TouchableOpacity>

          <View style={styles.headerTextWrap}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Settings & Privacy</Text>
            <Text style={[styles.headerSubtitle, { color: colors.textMuted }]} numberOfLines={1}>
              Account Security, Preferences & Data Controls
            </Text>
          </View>

          {(loading || syncState !== 'idle') && (
            <View
              style={[
                styles.syncStatusPill,
                {
                  backgroundColor:
                    syncState === 'local'
                      ? 'rgba(247, 148, 29, 0.14)'
                      : 'rgba(16, 185, 129, 0.12)',
                },
              ]}
            >
              {loading || syncState === 'saving' ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Check size={12} color={syncState === 'local' ? '#F7941D' : '#10b981'} />
              )}
              <Text
                style={[
                  styles.syncStatusText,
                  {
                    color:
                      loading || syncState === 'saving'
                        ? colors.primary
                        : syncState === 'local'
                        ? '#D97706'
                        : '#10b981',
                  },
                ]}
              >
                {loading
                  ? 'Syncing'
                  : syncState === 'saving'
                  ? 'Saving'
                  : syncState === 'local'
                  ? 'On Device'
                  : 'Saved'}
              </Text>
            </View>
          )}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadSettings(true)}
            tintColor="#F7941D"
            colors={['#F7941D', '#092653']}
          />
        }
      >
        {/* 1. User Identity Header Card */}
        <View style={[styles.identityCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.identityRow}>
            {user?.avatarUrl ? (
              <Image source={{ uri: user.avatarUrl }} style={styles.identityAvatar} />
            ) : (
              <View style={[styles.identityAvatarFallback, { backgroundColor: colors.primary }]}>
                <Text style={styles.identityAvatarFallbackText}>{initials || 'KS'}</Text>
              </View>
            )}

            <View style={styles.identityTexts}>
              <View style={styles.identityNameRow}>
                <Text style={[styles.identityName, { color: colors.text }]} numberOfLines={1}>
                  {displayName}
                </Text>
                <ShieldCheck size={16} color={isVerifiedAccount ? '#10b981' : '#F7941D'} />
              </View>
              <Text style={[styles.identityEmail, { color: colors.textMuted }]} numberOfLines={1}>
                {displayEmail}
              </Text>
              <View
                style={[
                  styles.identityVerifiedPill,
                  !isVerifiedAccount && { backgroundColor: 'rgba(247, 148, 29, 0.14)' },
                ]}
              >
                <Text
                  style={[
                    styles.identityVerifiedPillText,
                    !isVerifiedAccount && { color: '#D97706' },
                  ]}
                >
                  {isVerifiedAccount ? 'Verified Student Account' : 'Standard Student Account'}
                </Text>
              </View>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.viewProfileBtn, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight }]}
            onPress={() => navigation.navigate('Profile')}
            activeOpacity={0.7}
          >
            <User size={16} color={colors.primary} />
            <Text style={[styles.viewProfileBtnText, { color: colors.primary }]}>Manage Student Profile</Text>
            <ChevronRight size={16} color={colors.primary} />
          </TouchableOpacity>
        </View>

        {/* 2. Appearance Section */}
        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>APPEARANCE</Text>
        <View style={[styles.cardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.groupSubtitle, { color: colors.textMuted }]}>Choose your preferred color theme</Text>
          <View style={styles.themeSelectorRow}>
            {/* System */}
            <TouchableOpacity
              style={[
                styles.themeOptionBtn,
                { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight },
                themePreference === 'system' && [styles.themeOptionBtnActive, { borderColor: colors.primary }],
              ]}
              onPress={() => void handleSelectTheme('system')}
              activeOpacity={0.7}
            >
              <Smartphone size={20} color={themePreference === 'system' ? colors.primary : colors.textMuted} />
              <Text
                style={[
                  styles.themeOptionText,
                  { color: themePreference === 'system' ? colors.primary : colors.text },
                ]}
              >
                System
              </Text>
            </TouchableOpacity>

            {/* Dark */}
            <TouchableOpacity
              style={[
                styles.themeOptionBtn,
                { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight },
                themePreference === 'dark' && [styles.themeOptionBtnActive, { borderColor: colors.primary }],
              ]}
              onPress={() => void handleSelectTheme('dark')}
              activeOpacity={0.7}
            >
              <Moon size={20} color={themePreference === 'dark' ? colors.primary : colors.textMuted} />
              <Text
                style={[
                  styles.themeOptionText,
                  { color: themePreference === 'dark' ? colors.primary : colors.text },
                ]}
              >
                Dark
              </Text>
            </TouchableOpacity>

            {/* Light */}
            <TouchableOpacity
              style={[
                styles.themeOptionBtn,
                { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight },
                themePreference === 'light' && [styles.themeOptionBtnActive, { borderColor: colors.primary }],
              ]}
              onPress={() => void handleSelectTheme('light')}
              activeOpacity={0.7}
            >
              <Sun size={20} color={themePreference === 'light' ? colors.primary : colors.textMuted} />
              <Text
                style={[
                  styles.themeOptionText,
                  { color: themePreference === 'light' ? colors.primary : colors.text },
                ]}
              >
                Light
              </Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          <View style={styles.settingRow}>
            <View style={styles.rowLeft}>
              <Sparkles size={20} color="#F7941D" />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Reduce Animations</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  Minimizes motion effects across transitions
                </Text>
              </View>
            </View>
            <Switch
              value={reduceMotion}
              onValueChange={(val) => void handleToggleReduceMotion(val)}
              trackColor={{ false: colors.borderLight, true: colors.primary }}
              thumbColor="#ffffff"
            />
          </View>
        </View>

        {/* 3. Account Security Section */}
        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>ACCOUNT & SECURITY</Text>
        <View style={[styles.cardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.settingRow}>
            <View style={styles.rowLeft}>
              <ShieldCheck size={20} color={isVerifiedAccount ? '#10b981' : '#F7941D'} />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Email Verification</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  {displayEmail} ({isVerifiedAccount ? 'Verified' : 'Active Session'})
                </Text>
              </View>
            </View>
            <CheckCircle2 size={18} color={isVerifiedAccount ? '#10b981' : '#F7941D'} />
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          <TouchableOpacity
            style={styles.settingRow}
            onPress={() =>
              Alert.alert(
                'Password Security',
                'Your account is secured via Clerk SSO. To update your password, use the "Forgot Password" link on the sign-in screen or request a password reset email.',
                [{ text: 'OK' }]
              )
            }
            activeOpacity={0.7}
          >
            <View style={styles.rowLeft}>
              <Lock size={20} color={colors.primary} />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Password & Authentication</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  Protected via Clerk secure auth
                </Text>
              </View>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* 4. Notifications Section */}
        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>CAMPUS NOTIFICATIONS</Text>
        <View style={[styles.cardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {/* Study Reminders */}
          <View style={styles.settingRow}>
            <View style={styles.rowLeft}>
              <BookOpen size={20} color={colors.primary} />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Study Reminders</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  Planner alerts & daily flashcard notifications
                </Text>
              </View>
            </View>
            <Switch
              value={notifications.studyReminders}
              onValueChange={() => handleToggleNotification('studyReminders')}
              trackColor={{ false: colors.borderLight, true: colors.primary }}
              thumbColor="#ffffff"
            />
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          {/* Assignment Deadlines */}
          <View style={styles.settingRow}>
            <View style={styles.rowLeft}>
              <AlertTriangle size={20} color="#f59e0b" />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Assignment Deadlines</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  Urgent submission and exam reminders
                </Text>
              </View>
            </View>
            <Switch
              value={notifications.assignmentDeadlines}
              onValueChange={() => handleToggleNotification('assignmentDeadlines')}
              trackColor={{ false: colors.borderLight, true: colors.primary }}
              thumbColor="#ffffff"
            />
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          {/* Campus Events */}
          <View style={styles.settingRow}>
            <View style={styles.rowLeft}>
              <Bell size={20} color="#ec4899" />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Campus Events & Clubs</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  Hackathons, cultural fests & workshops
                </Text>
              </View>
            </View>
            <Switch
              value={notifications.campusEvents}
              onValueChange={() => handleToggleNotification('campusEvents')}
              trackColor={{ false: colors.borderLight, true: colors.primary }}
              thumbColor="#ffffff"
            />
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          {/* Community Alerts */}
          <View style={styles.settingRow}>
            <View style={styles.rowLeft}>
              <Globe size={20} color="#10b981" />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Community Replies</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  Responses to your notes & discussions
                </Text>
              </View>
            </View>
            <Switch
              value={notifications.communityAlerts}
              onValueChange={() => handleToggleNotification('communityAlerts')}
              trackColor={{ false: colors.borderLight, true: colors.primary }}
              thumbColor="#ffffff"
            />
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          {/* System Announcements */}
          <View style={styles.settingRow}>
            <View style={styles.rowLeft}>
              <ShieldCheck size={20} color="#F7941D" />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>System Announcements</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  Platform updates and security notices
                </Text>
              </View>
            </View>
            <Switch
              value={notifications.announcements}
              onValueChange={() => handleToggleNotification('announcements')}
              trackColor={{ false: colors.borderLight, true: colors.primary }}
              thumbColor="#ffffff"
            />
          </View>
        </View>

        {/* 5. Privacy & DPDP Act Controls */}
        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>PRIVACY & DATA PROTECTION</Text>
        <View style={[styles.cardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.groupSubtitle, { color: colors.textMuted }]}>Profile Visibility</Text>
          <View style={styles.visibilityOptionsRow}>
            {(['Public', 'KAMPUS Members', 'Private'] as ProfileVisibility[]).map((mode) => (
              <TouchableOpacity
                key={mode}
                style={[
                  styles.visibilityBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight },
                  profileVisibility === mode && [styles.visibilityBtnActive, { borderColor: colors.primary }],
                ]}
                onPress={() => handleChangeVisibility(mode)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.visibilityBtnText,
                    { color: profileVisibility === mode ? colors.primary : colors.text },
                  ]}
                >
                  {mode}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          <View style={styles.settingRow}>
            <View style={styles.rowLeft}>
              <Eye size={20} color={colors.primary} />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Share Notes in Profile</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  Display shared study notes to classmates
                </Text>
              </View>
            </View>
            <Switch
              value={showNotes}
              onValueChange={() => void handleToggleActivity('notes', showNotes)}
              trackColor={{ false: colors.borderLight, true: colors.primary }}
              thumbColor="#ffffff"
            />
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          <View style={styles.settingRow}>
            <View style={styles.rowLeft}>
              <Award size={20} color="#F7941D" />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Share Achievements</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  Show verified badges & certificates on profile
                </Text>
              </View>
            </View>
            <Switch
              value={showAchievements}
              onValueChange={() => void handleToggleActivity('achievements', showAchievements)}
              trackColor={{ false: colors.borderLight, true: colors.primary }}
              thumbColor="#ffffff"
            />
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          <View style={styles.settingRow}>
            <View style={styles.rowLeft}>
              <Calendar size={20} color="#10b981" />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Show Event Activity</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  Display campus events & hackathons attended
                </Text>
              </View>
            </View>
            <Switch
              value={showEvents}
              onValueChange={() => void handleToggleActivity('events', showEvents)}
              trackColor={{ false: colors.borderLight, true: colors.primary }}
              thumbColor="#ffffff"
            />
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          <View style={styles.settingRow}>
            <View style={styles.rowLeft}>
              <Shield size={20} color="#F7941D" />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Discoverable by Students</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  Allow classmates to search by name or branch
                </Text>
              </View>
            </View>
            <Switch
              value={searchableByStudents}
              onValueChange={() => void handleToggleSearchable()}
              trackColor={{ false: colors.borderLight, true: colors.primary }}
              thumbColor="#ffffff"
            />
          </View>
        </View>

        {/* 6. Language & Regional */}
        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>LANGUAGE & REGION</Text>
        <View style={[styles.cardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.settingRow}>
            <View style={styles.rowLeft}>
              <Globe size={20} color={colors.primary} />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>App Language</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  {language === 'en' ? 'English (India)' : 'हिन्दी (Hindi)'}
                </Text>
              </View>
            </View>
            <View style={styles.langButtonsRow}>
              <TouchableOpacity
                style={[
                  styles.langBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight },
                  language === 'en' && [
                    styles.langBtnActive,
                    { backgroundColor: colors.primary, borderColor: colors.primary },
                  ],
                ]}
                onPress={() => void handleChangeLanguage('en')}
              >
                <Text style={[styles.langBtnText, { color: language === 'en' ? '#fff' : colors.text }]}>
                  EN
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.langBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight },
                  language === 'hi' && [
                    styles.langBtnActive,
                    { backgroundColor: colors.primary, borderColor: colors.primary },
                  ],
                ]}
                onPress={() => void handleChangeLanguage('hi')}
              >
                <Text style={[styles.langBtnText, { color: language === 'hi' ? '#fff' : colors.text }]}>
                  HI
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* 7. Support & About */}
        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>SUPPORT & ABOUT</Text>
        <View style={[styles.cardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <TouchableOpacity
            style={styles.settingRow}
            onPress={() => setSupportModalVisible(true)}
            activeOpacity={0.7}
          >
            <View style={styles.rowLeft}>
              <HelpCircle size={20} color="#F7941D" />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Help & Student Support</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>Submit queries or report issues</Text>
              </View>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </TouchableOpacity>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          <TouchableOpacity
            style={styles.settingRow}
            onPress={() =>
              Alert.alert(
                'Privacy Policy',
                'KAMPUS is compliant with India’s Digital Personal Data Protection (DPDP) Act 2023. Student data is never sold and is strictly utilized for academic collaboration and campus services.',
                [{ text: 'Close' }]
              )
            }
            activeOpacity={0.7}
          >
            <View style={styles.rowLeft}>
              <FileText size={20} color="#94a3b8" />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Privacy Policy</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>DPDP Act 2023 Compliant</Text>
              </View>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </TouchableOpacity>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          <View style={styles.settingRow}>
            <View style={styles.rowLeft}>
              <Shield size={20} color="#F7941D" />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>KAMPUS Application</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  v{otaInfo.appVersion} • Runtime {otaInfo.runtimeVersion} • Channel: {otaInfo.channel}
                  {Platform.OS === 'android' ? ` • Version code ${getInstalledAppVersionCode()}` : ''}
                  {otaInfo.updateId ? ` • OTA ${otaInfo.updateId.slice(0, 8)}` : ' • Embedded'}
                </Text>
              </View>
            </View>
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          {Platform.OS === 'android' && (
            <>
              <TouchableOpacity
                style={styles.settingRow}
                onPress={handleCheckApkUpdates}
                disabled={isCheckingApkUpdate || isDownloadingApkUpdate}
                activeOpacity={0.7}
              >
            <View style={styles.rowLeft}>
              <PackageCheck size={20} color={colors.primary} />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Android App Updates</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  {isCheckingApkUpdate
                    ? 'Checking for updates…'
                    : isDownloadingApkUpdate
                    ? `Downloading update… ${Math.round(apkDownloadProgress * 100)}%`
                    : availableAppRelease && apkUpdateAvailable
                    ? availableAppRelease.mandatory
                      ? `Update required: v${availableAppRelease.versionName}`
                      : `New update available: v${availableAppRelease.versionName}`
                    : availableAppRelease
                    ? 'You are using the latest version'
                    : 'Check for signed app versions and full release notes'}
                </Text>
              </View>
            </View>
            {isCheckingApkUpdate || isDownloadingApkUpdate ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <ChevronRight size={18} color={colors.textMuted} />
            )}
              </TouchableOpacity>

              {(availableAppRelease || apkUpdateHistory.length > 0) && (
                <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
              {availableAppRelease && (
                <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 14, marginBottom: 12 }}>
                  <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>
                    {availableAppRelease.title} · v{availableAppRelease.versionName}
                  </Text>
                  <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 5 }}>
                    {availableAppRelease.description}
                  </Text>
                  <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 6 }}>
                    Installed v{otaInfo.appVersion} (code {getInstalledAppVersionCode()}) · Latest code {availableAppRelease.versionCode} · Released {availableAppRelease.releaseDate.slice(0, 10)}
                    {availableAppRelease.apkSizeBytes
                      ? ` · ${(availableAppRelease.apkSizeBytes / 1024 / 1024).toFixed(1)} MB`
                      : ' · Download size unavailable'}
                  </Text>
                  <Text style={{ color: apkUpdateAvailable ? (availableAppRelease.mandatory ? colors.error : colors.primary) : '#13852D', fontSize: 11, fontWeight: '700', marginTop: 5 }}>
                    {apkUpdateAvailable
                      ? availableAppRelease.mandatory
                        ? 'Update required'
                        : 'New update available'
                      : 'You are using the latest version'} · {availableAppRelease.mandatory ? 'Mandatory' : 'Optional'}
                  </Text>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600', marginTop: 10 }}>
                    {availableAppRelease.whatsNew}
                  </Text>
                  {availableAppRelease.mandatory && apkUpdateAvailable && (
                    <Text style={{ color: colors.error, fontSize: 12, fontWeight: '700', marginTop: 8 }}>
                      Required update · Minimum supported version code {availableAppRelease.minSupportedVersionCode}
                    </Text>
                  )}
                  {(
                    [
                      ['New features', availableAppRelease.releaseNotes.newFeatures],
                      ['Improvements', availableAppRelease.releaseNotes.improvements],
                      ['Bug fixes', availableAppRelease.releaseNotes.bugFixes],
                      ['Security updates', availableAppRelease.releaseNotes.securityUpdates],
                    ] as const
                  ).map(([heading, notes]) => notes.length > 0 && (
                    <View key={heading} style={{ marginTop: 10 }}>
                      <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>{heading}</Text>
                      {notes.map((note, index) => (
                        <Text key={`${heading}-${index}`} style={{ color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 2 }}>
                          {'• '}{note}
                        </Text>
                      ))}
                    </View>
                  ))}
                  {apkUpdateAvailable ? (
                    <View>
                      <TouchableOpacity
                        onPress={handleInstallApkUpdate}
                        disabled={isDownloadingApkUpdate}
                        activeOpacity={0.8}
                        style={{ minHeight: 44, marginTop: 14, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, opacity: isDownloadingApkUpdate ? 0.6 : 1 }}
                      >
                        {isDownloadingApkUpdate ? <ActivityIndicator color="#fff" /> : <Download size={17} color="#fff" />}
                        <Text style={{ color: '#fff', fontSize: 13, fontWeight: '700' }}>
                          {isDownloadingApkUpdate ? 'Verifying APK…' : 'Download and install update'}
                        </Text>
                      </TouchableOpacity>
                      <Text style={{ color: colors.textMuted, fontSize: 10, lineHeight: 15, marginTop: 6 }}>
                        If signed in, a pseudonymous version confirmation is sent after installation to measure rollout adoption; account email is not stored for this metric.
                      </Text>
                    </View>
                  ) : (
                    <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 12 }}>
                      This is the latest published Android release.
                    </Text>
                  )}
                </View>
              )}
              {apkUpdateHistory.length > 0 && (
                <View>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700', marginBottom: 8 }}>Published release history</Text>
                  {apkUpdateHistory.map((release) => (
                    <View key={release.id} style={{ borderLeftWidth: 2, borderLeftColor: colors.border, paddingLeft: 10, paddingVertical: 5, marginBottom: 5 }}>
                      <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>v{release.versionName} · {release.title}</Text>
                      <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>{release.releaseDate.slice(0, 10)} · {release.whatsNew}</Text>
                      {([
                        ...release.releaseNotes.newFeatures,
                        ...release.releaseNotes.improvements,
                        ...release.releaseNotes.bugFixes,
                        ...release.releaseNotes.securityUpdates,
                      ]).map((note, index) => (
                        <Text key={`release-note-${release.id}-${index}`} style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>{'• '}{note}</Text>
                      ))}
                    </View>
                  ))}
                </View>
              )}
                </View>
              )}

              <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />
            </>
          )}

          <TouchableOpacity
            style={styles.settingRow}
            onPress={handleCheckUpdates}
            disabled={isCheckingUpdate}
            activeOpacity={0.7}
          >
            <View style={styles.rowLeft}>
              <RefreshCw size={20} color={colors.primary} />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Check for Updates</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  {isCheckingUpdate || isOtaDownloading
                    ? 'Updating KAMPUS...'
                    : isUpdatePending
                    ? 'Update downloaded — Tap to restart now'
                    : otaInfo.isEmergencyLaunch
                    ? 'Recovered to safe embedded version'
                    : 'Tap to check & install latest OTA update'}
                </Text>
              </View>
            </View>
            {isCheckingUpdate || isOtaDownloading ? (
              <ActivityIndicator size="small" color="#F7941D" />
            ) : (
              <ChevronRight size={18} color={colors.textMuted} />
            )}
          </TouchableOpacity>
        </View>

        {/* 8. Data Export & Danger Zone */}
        <Text style={[styles.sectionHeading, { color: colors.error }]}>DATA & ACCOUNT ACTIONS</Text>
        <View style={[styles.cardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {/* Download My Data */}
          <TouchableOpacity
            style={styles.settingRow}
            onPress={handleExportData}
            disabled={isExporting}
            activeOpacity={0.7}
          >
            <View style={styles.rowLeft}>
              <Download size={20} color={colors.primary} />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Download My Data</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  {isExporting ? 'Compiling JSON archive...' : 'Export verified notes, timetable & logs'}
                </Text>
              </View>
            </View>
            {isExporting ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <ChevronRight size={18} color={colors.textMuted} />
            )}
          </TouchableOpacity>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          {/* Sign Out */}
          <TouchableOpacity style={styles.settingRow} onPress={handleLogout} activeOpacity={0.7}>
            <View style={styles.rowLeft}>
              <LogOut size={20} color="#f59e0b" />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: '#f59e0b' }]}>Sign Out</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  Log out of this device session
                </Text>
              </View>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </TouchableOpacity>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          {/* Delete Account */}
          <TouchableOpacity
            style={styles.settingRow}
            onPress={() => {
              setDeleteConfirmationInput('');
              setDeleteModalVisible(true);
            }}
            activeOpacity={0.7}
          >
            <View style={styles.rowLeft}>
              <Trash2 size={20} color={colors.error} />
              <View style={styles.rowTexts}>
                <Text style={[styles.rowTitle, { color: colors.error }]}>Permanently Delete Account</Text>
                <Text style={[styles.rowDesc, { color: colors.textMuted }]}>
                  Irreversible removal of all student data
                </Text>
              </View>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Delete Account Modal */}
      <Modal
        visible={deleteModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setDeleteModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalContent, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <View style={styles.dangerIconBadge}>
                <AlertTriangle size={24} color="#ef4444" />
              </View>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Delete KAMPUS Account?</Text>
              <Text style={[styles.modalDesc, { color: colors.textMuted }]}>
                This action is permanent and cannot be undone. All notes, digital locker certificates, and verified ID records will be erased.
              </Text>
            </View>

            <View style={styles.modalBody}>
              <Text style={[styles.inputLabel, { color: colors.textMuted }]}>
                Type <Text style={{ color: '#ef4444', fontWeight: '700' }}>DELETE MY ACCOUNT</Text> to confirm:
              </Text>
              <TextInput
                style={[
                  styles.modalInput,
                  { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.borderLight },
                ]}
                value={deleteConfirmationInput}
                onChangeText={setDeleteConfirmationInput}
                placeholder="DELETE MY ACCOUNT"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="characters"
              />
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalCancelBtn, { backgroundColor: colors.surfaceElevated }]}
                onPress={() => setDeleteModalVisible(false)}
                disabled={isDeletingAccount}
              >
                <Text style={[styles.modalCancelBtnText, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modalDeleteBtn,
                  deleteConfirmationInput.trim() !== 'DELETE MY ACCOUNT' && styles.modalDeleteBtnDisabled,
                ]}
                onPress={handleConfirmDelete}
                disabled={deleteConfirmationInput.trim() !== 'DELETE MY ACCOUNT' || isDeletingAccount}
              >
                {isDeletingAccount ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.modalDeleteBtnText}>Delete Permanently</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Support Ticket Modal */}
      <Modal
        visible={supportModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setSupportModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalContent, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Help & Support</Text>
              <TouchableOpacity onPress={() => setSupportModalVisible(false)}>
                <X size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={[styles.inputLabel, { color: colors.textMuted }]}>CATEGORY</Text>
              <View style={styles.categoryChipsRow}>
                {SUPPORT_CATEGORIES.map((cat) => {
                  const selected = supportCategory === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      style={[
                        styles.categoryChip,
                        {
                          backgroundColor: selected ? colors.primary : colors.surfaceElevated,
                          borderColor: selected ? colors.primary : colors.borderLight,
                        },
                      ]}
                      onPress={() => setSupportCategory(cat)}
                      activeOpacity={0.75}
                    >
                      <Text
                        style={[
                          styles.categoryChipText,
                          { color: selected ? '#ffffff' : colors.textSecondary },
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.inputLabel, { color: colors.textMuted, marginTop: 12 }]}>SUBJECT</Text>
              <TextInput
                style={[
                  styles.modalInput,
                  { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.borderLight },
                ]}
                value={supportSubject}
                onChangeText={setSupportSubject}
                placeholder="Brief summary of your issue..."
                placeholderTextColor={colors.textMuted}
              />

              <Text style={[styles.inputLabel, { color: colors.textMuted, marginTop: 12 }]}>MESSAGE</Text>
              <TextInput
                style={[
                  styles.modalTextArea,
                  { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.borderLight },
                ]}
                value={supportMessage}
                onChangeText={setSupportMessage}
                placeholder="Describe what happened or request assistance..."
                placeholderTextColor={colors.textMuted}
                multiline={true}
                numberOfLines={4}
              />
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalSubmitBtn, { backgroundColor: colors.primary }]}
                onPress={() => void handleSubmitSupport()}
                disabled={isSubmittingSupport}
              >
                {isSubmittingSupport ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <>
                    <Send size={16} color="#ffffff" />
                    <Text style={styles.modalSubmitBtnText}>Submit Query</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#092653',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#667085',
    marginTop: 2,
  },
  syncStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  syncStatusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  identityCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  identityAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: '#F7941D',
    marginRight: 14,
  },
  identityAvatarFallback: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#F7941D',
    marginRight: 14,
  },
  identityAvatarFallbackText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#ffffff',
  },
  identityTexts: {
    flex: 1,
  },
  identityNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  identityName: {
    fontSize: 17,
    fontWeight: '700',
  },
  identityEmail: {
    fontSize: 13,
    marginTop: 2,
  },
  identityVerifiedPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    marginTop: 6,
  },
  identityVerifiedPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#10b981',
  },
  viewProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  viewProfileBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 8,
    marginLeft: 4,
  },
  cardGroup: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  groupSubtitle: {
    fontSize: 12,
    marginBottom: 12,
  },
  themeSelectorRow: {
    flexDirection: 'row',
    gap: 10,
  },
  themeOptionBtn: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  themeOptionBtnActive: {
    borderWidth: 2,
    backgroundColor: 'rgba(247, 148, 29, 0.08)',
  },
  themeOptionText: {
    fontSize: 12,
    fontWeight: '600',
  },
  visibilityOptionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  visibilityBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
  },
  visibilityBtnActive: {
    borderWidth: 2,
    backgroundColor: 'rgba(247, 148, 29, 0.08)',
  },
  visibilityBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
    gap: 12,
  },
  rowTexts: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  rowDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  rowDivider: {
    height: 1,
    marginVertical: 12,
  },
  langButtonsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  langBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  langBtnActive: {
    backgroundColor: '#092653',
  },
  langBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  categoryChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  categoryChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalContent: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 16,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  dangerIconBadge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  modalDesc: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  modalBody: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  modalInput: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  modalTextArea: {
    minHeight: 80,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
  },
  modalCancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  modalDeleteBtn: {
    flex: 1.3,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalDeleteBtnDisabled: {
    opacity: 0.5,
  },
  modalDeleteBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
  modalSubmitBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modalSubmitBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
  },
});
