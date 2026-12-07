import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Activity,
  Archive,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  Boxes,
  Briefcase,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  Database,
  Eye,
  EyeOff,
  FilePenLine,
  Globe2,
  GraduationCap,
  Grid2x2,
  Home,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Menu,
  PackageCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  Users,
  X,
} from 'lucide-react-native';
import { apiClient } from '../../config/api';
import { usePlatformConfig } from '../../context/PlatformConfigContext';
import { useTheme } from '../../theme/ThemeContext';

const CAMPUS_HERO_IMG = require('../../../assets/campus-hero.jpg');
const KAMPUS_LOGO_IMG = require('../../../assets/kampus-logo-clear.png');
const { width: SCREEN_WIDTH } = Dimensions.get('window');

type AdminNavTab = 'Home' | 'Users' | 'Modules' | 'Analytics' | 'Settings';
type WorkspaceModalKind =
  | null
  | 'drawer'
  | 'events'
  | 'career'
  | 'colleges'
  | 'study'
  | 'homepage'
  | 'notifications'
  | 'marketplace'
  | 'security'
  | 'releases'
  | 'content'
  | 'ai'
  | 'password';

const PALETTE = {
  bg: '#F7F7FC',
  surface: '#FFFFFF',
  surfaceSoft: '#F3F5FA',
  navy: '#101B35',
  navyMuted: '#4E5A70',
  textMuted: '#6D778D',
  gold: '#E99A00',
  goldDark: '#C47F00',
  goldTint: '#FFF1D9',
  goldText: '#9A6300',
  green: '#13852D',
  greenBg: '#DCFCE7',
  border: '#E7EBF2',
  danger: '#DC2626',
  dangerBg: '#FEE2E2',
};

interface OverviewMetrics {
  totalUsers: number;
  activeUsers: number;
  newRegistrations: number;
  suspendedUsers: number;
  totalPublishedContent: number;
  totalActiveFeatures: number;
  totalFeatures: number;
  totalEvents: number;
  totalColleges: number;
  totalJobPostings: number;
  totalInternships?: number;
  totalListings?: number;
  pendingReports: number;
  pendingSupportTickets: number;
}

interface SearchHit {
  kind: string;
  id: string;
  title: string;
  subtitle: string;
  section: string;
}

async function adminApiFetch<T = any>(
  endpoint: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${apiClient.baseUrl}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Token': token,
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let parsed: any = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { message: text };
  }
  if (!res.ok) {
    throw new Error(parsed?.message || `HTTP ${res.status}`);
  }
  return parsed as T;
}

function compactNumber(val: number | undefined): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(val || 0);
}

function relativeTime(timestamp?: string): string {
  if (!timestamp) return 'Just now';
  const diff = Date.now() - new Date(timestamp).getTime();
  if (!Number.isFinite(diff) || diff < 0) return 'Just now';
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function activityCategory(action?: string): string {
  const a = String(action || '').toUpperCase();
  if (a.includes('HOMEPAGE') || a.includes('PAGE') || a.includes('CONTENT')) return 'CMS';
  if (a.includes('EVENT')) return 'Events';
  if (a.includes('USER') || a.includes('ADMIN') || a.includes('PASSWORD')) return 'Users';
  if (a.includes('COLLEGE')) return 'Colleges';
  if (a.includes('CAREER')) return 'Career';
  if (a.includes('RELEASE')) return 'Android';
  return 'System';
}

export const AdminDashboardScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { updateAdminColors } = useTheme();
  const { refreshPlatformConfig } = usePlatformConfig();

  // Auth & Session state
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminProfile, setAdminProfile] = useState<{ email: string; name: string; roleId: string } | null>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Navigation & Dashboard State
  const [activeTab, setActiveTab] = useState<AdminNavTab>('Home');
  const [workspaceModal, setWorkspaceModal] = useState<WorkspaceModalKind>(null);
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchHit[]>([]);

  // Core Data
  const [metrics, setMetrics] = useState<OverviewMetrics | null>(null);
  const [systemHealth, setSystemHealth] = useState<any>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [features, setFeatures] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [eventsList, setEventsList] = useState<any[]>([]);
  const [careerList, setCareerList] = useState<any[]>([]);
  const [collegesList, setCollegesList] = useState<any[]>([]);
  const [studyResources, setStudyResources] = useState<any[]>([]);
  const [homepageDraft, setHomepageDraft] = useState<any[]>([]);
  const [marketListings, setMarketListings] = useState<any[]>([]);
  const [appReleases, setAppReleases] = useState<any[]>([]);
  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [securityData, setSecurityData] = useState<any>(null);

  // Forms inside CRUD modals
  const [userSearch, setUserSearch] = useState('');
  const [newModName, setNewModName] = useState('');
  const [newModCategory, setNewModCategory] = useState('tools');
  const [newModRoute, setNewModRoute] = useState('/toolkit');

  const [evTitle, setEvTitle] = useState('');
  const [evVenue, setEvVenue] = useState('Main Auditorium');
  const [evDate, setEvDate] = useState(new Date().toISOString().slice(0, 10));

  const [oppTitle, setOppTitle] = useState('');
  const [oppCompany, setOppCompany] = useState('Campus Placement & Career Cell');
  const [oppType, setOppType] = useState('Internship');

  const [colName, setColName] = useState('');
  const [colCity, setColCity] = useState('');
  const [colWeb, setColWeb] = useState('https://kampus.edu.in');

  const [resTitle, setResTitle] = useState('');
  const [resSubject, setResSubject] = useState('CS-301');

  const [notifTitle, setNotifTitle] = useState('');
  const [notifMsg, setNotifMsg] = useState('');

  const [siteName, setSiteName] = useState('KAMPUS');
  const [primaryColorHex, setPrimaryColorHex] = useState('#E99A00');
  const [maintMode, setMaintMode] = useState(false);

  const [curPwd, setCurPwd] = useState('');
  const [nextPwd, setNextPwd] = useState('');
  const [aiProvidersData, setAiProvidersData] = useState<any>(null);
  const [aiTestingId, setAiTestingId] = useState<string | null>(null);

  const topPad = Math.max(insets.top, 14);
  const botPad = Math.max(insets.bottom, 12);

  const loadDashboardData = useCallback(async (tok: string) => {
    setLoading(true);
    try {
      const [ovRes, featRes] = await Promise.all([
        adminApiFetch<any>('/api/admin/overview', tok),
        adminApiFetch<any>('/api/admin/features', tok),
      ]);
      setMetrics(ovRes.metrics || null);
      setSystemHealth(ovRes.systemHealth || ovRes.health || null);
      setAuditLogs(ovRes.recentAuditLogs || ovRes.recentAudits || []);
      setFeatures(featRes.features || []);
    } catch (e: any) {
      Alert.alert('Sync Notice', e?.message || 'Unable to refresh Super Admin metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTabData = useCallback(
    async (tab: AdminNavTab, tok: string) => {
      try {
        if (tab === 'Users') {
          const d = await adminApiFetch<any>('/api/admin/users', tok);
          setUsersList(d.users || []);
        } else if (tab === 'Analytics') {
          const d = await adminApiFetch<any>('/api/admin/analytics', tok);
          setAnalyticsData(d);
        } else if (tab === 'Settings') {
          const d = await adminApiFetch<any>('/api/admin/website', tok);
          if (d.config) {
            setSiteName(d.config.siteName || 'KAMPUS');
            setPrimaryColorHex(d.config.primaryColor || '#E99A00');
            setMaintMode(Boolean(d.config.maintenanceMode));
          }
        }
      } catch {
        // non-blocking
      }
    },
    []
  );

  const openWorkspace = async (kind: WorkspaceModalKind) => {
    setWorkspaceModal(kind);
    if (!adminToken || !kind || kind === 'drawer' || kind === 'password') return;
    try {
      if (kind === 'events') {
        const d = await adminApiFetch<any>('/api/admin/events', adminToken);
        setEventsList(d.events || []);
      } else if (kind === 'career') {
        const d = await adminApiFetch<any>('/api/admin/career', adminToken);
        setCareerList(d.opportunities || []);
      } else if (kind === 'colleges') {
        const d = await adminApiFetch<any>('/api/admin/colleges', adminToken);
        setCollegesList(d.colleges || []);
      } else if (kind === 'study') {
        const d = await adminApiFetch<any>('/api/admin/study-resources', adminToken);
        setStudyResources(d.resources || []);
      } else if (kind === 'homepage') {
        const d = await adminApiFetch<any>('/api/admin/homepage', adminToken);
        setHomepageDraft(d.draft || []);
      } else if (kind === 'marketplace') {
        const d = await adminApiFetch<any>('/api/admin/market', adminToken);
        setMarketListings(d.listings || []);
      } else if (kind === 'security') {
        const [sec, aud] = await Promise.all([
          adminApiFetch<any>('/api/admin/security', adminToken),
          adminApiFetch<any>('/api/admin/audit-logs', adminToken),
        ]);
        setSecurityData(sec);
        setAuditLogs(aud.logs || []);
      } else if (kind === 'releases') {
        const d = await adminApiFetch<any>('/api/admin/app-releases', adminToken);
        setAppReleases(d.releases || []);
      } else if (kind === 'ai') {
        const d = await adminApiFetch<any>('/api/admin/ai/providers', adminToken);
        setAiProvidersData(d);
      }
    } catch (e: any) {
      Alert.alert('Load Error', e?.message || 'Unable to load section records.');
    }
  };

  useEffect(() => {
    if (!adminToken) return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      adminApiFetch<{ results: SearchHit[] }>(`/api/admin/search?q=${encodeURIComponent(q)}`, adminToken)
        .then((res) => setSearchResults(res.results || []))
        .catch(() => setSearchResults([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery, adminToken]);

  const handleLogin = async () => {
    setLoginError('');
    if (!loginEmail.trim() || !loginPassword.trim()) {
      setLoginError('Administrator email and password are required.');
      return;
    }
    setLoginLoading(true);
    try {
      const res = await fetch(`${apiClient.baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data?.message || 'Invalid administrator credentials.');
        return;
      }
      setAdminToken(data.token);
      setAdminProfile(data.admin);
      setMustChangePassword(Boolean(data.mustChangePassword || data.admin?.mustChangePassword));
      setLoginPassword('');
      await loadDashboardData(data.token);
    } catch (e: any) {
      setLoginError(e?.message || 'Unable to reach KAMPUS server.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (adminToken) {
      try {
        await adminApiFetch('/api/admin/auth/logout', adminToken, { method: 'POST' });
      } catch {
        // ignore
      }
    }
    setAdminToken(null);
    setAdminProfile(null);
    setMetrics(null);
    setActiveTab('Home');
  };

  const onRefresh = async () => {
    if (!adminToken) return;
    setRefreshing(true);
    await loadDashboardData(adminToken);
    await loadTabData(activeTab, adminToken);
    setRefreshing(false);
  };

  const handleToggleUserStatus = async (u: any) => {
    if (!adminToken) return;
    const nextStatus = u.accountStatus === 'Suspended' ? 'Active' : 'Suspended';
    try {
      await adminApiFetch(`/api/admin/users/${encodeURIComponent(u.userId)}/status`, adminToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setUsersList((prev) => prev.map((x) => (x.userId === u.userId ? { ...x, accountStatus: nextStatus } : x)));
      Alert.alert('User Updated', `${u.name} is now ${nextStatus}.`);
    } catch (e: any) {
      Alert.alert('Failed', e?.message || 'Could not update student status.');
    }
  };

  const handleToggleFeature = async (f: any, field: 'enabled' | 'maintenanceMode') => {
    if (!adminToken) return;
    const nextVal = !f[field];
    setFeatures((prev) => prev.map((x) => (x.id === f.id ? { ...x, [field]: nextVal } : x)));
    try {
      await adminApiFetch(`/api/admin/features/${encodeURIComponent(f.id)}`, adminToken, {
        method: 'PUT',
        body: JSON.stringify({ [field]: nextVal }),
      });
      await refreshPlatformConfig();
    } catch (e: any) {
      setFeatures((prev) => prev.map((x) => (x.id === f.id ? f : x)));
      Alert.alert('Update Failed', e?.message || 'Could not update module.');
    }
  };

  const handleArchiveOrRestoreModule = async (f: any) => {
    if (!adminToken) return;
    try {
      if (f.archived) {
        const res = await adminApiFetch<any>(`/api/admin/features/${encodeURIComponent(f.id)}/restore`, adminToken, { method: 'POST' });
        setFeatures((prev) => prev.map((x) => (x.id === f.id ? res.feature : x)));
      } else {
        await adminApiFetch(`/api/admin/features/${encodeURIComponent(f.id)}`, adminToken, { method: 'DELETE' });
        setFeatures((prev) => prev.map((x) => (x.id === f.id ? { ...x, archived: true, enabled: false, visible: false } : x)));
      }
      await refreshPlatformConfig();
    } catch (e: any) {
      Alert.alert('Action Failed', e?.message || 'Could not update archive status.');
    }
  };

  const handleCreateCustomModule = async () => {
    if (!adminToken || !newModName.trim()) return;
    try {
      const res = await adminApiFetch<any>('/api/admin/features', adminToken, {
        method: 'POST',
        body: JSON.stringify({
          name: newModName.trim(),
          category: newModCategory,
          route: newModRoute.trim() || '/toolkit',
        }),
      });
      setFeatures((prev) => [...prev, res.feature]);
      setNewModName('');
      await refreshPlatformConfig();
      Alert.alert('Module Created', `${res.feature.name} added to platform registry.`);
    } catch (e: any) {
      Alert.alert('Create Failed', e?.message || 'Unable to register module.');
    }
  };

  const navigateFromSearchHit = (hit: SearchHit) => {
    setSearchQuery('');
    if (hit.section === 'users') {
      setActiveTab('Users');
      if (adminToken) void loadTabData('Users', adminToken);
    } else if (hit.section === 'features') {
      setActiveTab('Modules');
    } else if (hit.section === 'events') {
      void openWorkspace('events');
    } else if (hit.section === 'colleges') {
      void openWorkspace('colleges');
    } else if (hit.section === 'academic') {
      void openWorkspace('study');
    } else if (hit.section === 'homepage') {
      void openWorkspace('homepage');
    } else if (hit.section === 'marketplace') {
      void openWorkspace('marketplace');
    } else if (hit.section === 'app-releases') {
      void openWorkspace('releases');
    } else {
      setActiveTab('Settings');
    }
  };

  // ==========================================================
  // SUPER ADMIN SIGN-IN SCREEN
  // ==========================================================
  if (!adminToken) {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: PALETTE.bg }}
        contentContainerStyle={{ paddingTop: topPad, paddingBottom: botPad + 24, paddingHorizontal: 18, flexGrow: 1, justifyContent: 'center' }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.authBackBtn}>
          <ArrowLeft size={20} color={PALETTE.navy} />
          <Text style={styles.authBackTxt}>Back to Student App</Text>
        </TouchableOpacity>

        {/* Campus Hero Header matching Web & Dashboard */}
        <View style={styles.authHeroBanner}>
          <Image source={CAMPUS_HERO_IMG} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
          <LinearGradient
            colors={['rgba(16,27,53,0.90)', 'rgba(16,27,53,0.72)', 'rgba(16,27,53,0.35)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.authHeroOverlay}>
            <View style={styles.authLogoPill}>
              <Image source={KAMPUS_LOGO_IMG} style={{ width: 92, height: 34 }} resizeMode="contain" />
            </View>
            <View style={styles.authHeroBadge}>
              <ShieldCheck size={12} color="#101B35" />
              <Text style={styles.authHeroBadgeTxt}>SUPER ADMIN CONTROL CENTER</Text>
            </View>
            <Text style={styles.authHeroTitle}>One platform. Control everything.</Text>
          </View>
        </View>

        <View style={styles.authCard}>
          <View style={styles.authTitleRow}>
            <Text style={styles.authHeading}>Welcome Back, Super Admin</Text>
            <Crown size={20} color={PALETTE.goldDark} fill={PALETTE.gold} />
          </View>
          <Text style={styles.authSubtitle}>
            Sign in with your verified administrator account to manage modules, content, users, and Android updates.
          </Text>

          {loginError ? (
            <View style={styles.errBox}>
              <Text style={styles.errTxt}>{loginError}</Text>
            </View>
          ) : null}

          <Text style={styles.fieldLabel}>Administrator Email</Text>
          <View style={styles.inputWrap}>
            <Mail size={18} color={PALETTE.textMuted} />
            <TextInput
              style={styles.textField}
              value={loginEmail}
              onChangeText={setLoginEmail}
              placeholder="kumark04906@gmail.com"
              placeholderTextColor="#9AA3B4"
              autoCapitalize="none"
              keyboardType="email-address"
            />
          </View>

          <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Password</Text>
          <View style={styles.inputWrap}>
            <Lock size={18} color={PALETTE.textMuted} />
            <TextInput
              style={styles.textField}
              value={loginPassword}
              onChangeText={setLoginPassword}
              placeholder="Enter administrator password"
              placeholderTextColor="#9AA3B4"
              secureTextEntry={!showPwd}
            />
            <TouchableOpacity onPress={() => setShowPwd((v) => !v)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              {showPwd ? <EyeOff size={18} color={PALETTE.textMuted} /> : <Eye size={18} color={PALETTE.textMuted} />}
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.signInBtn, loginLoading && { opacity: 0.7 }]}
            onPress={handleLogin}
            disabled={loginLoading}
            activeOpacity={0.85}
          >
            {loginLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Text style={styles.signInBtnTxt}>Sign In to Control Center</Text>
                <ArrowRight size={18} color="#FFFFFF" />
              </>
            )}
          </TouchableOpacity>

          <View style={styles.authFootNote}>
            <ShieldCheck size={14} color={PALETTE.goldDark} />
            <Text style={styles.authFootTxt}>RBAC Protected • Centralized Audit Trail</Text>
          </View>
        </View>
      </ScrollView>
    );
  }

  // ==========================================================
  // AUTHENTICATED DASHBOARD METRICS & WIDGET HELPERS
  // ==========================================================
  const services = systemHealth?.services || {};
  const allHealthy = systemHealth?.appStatus === 'Healthy';
  const badgeAlerts = (metrics?.pendingReports || 0) + (metrics?.pendingSupportTickets || 0);
  const avatarInitials = (adminProfile?.name || 'SA')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const heroSlides = [
    {
      badge: 'Super Admin Control Center',
      titleTop: 'Manage KAMPUS',
      titleGold: 'Like Never Before',
      desc: 'Control all features, content and settings from one powerful panel.',
      onPress: () => setActiveTab('Modules'),
    },
    {
      badge: 'Live Campus Operations',
      titleTop: 'Events & Campus Life',
      titleGold: 'Synced Instantaneously',
      desc: 'Create, publish, unpublish or archive events reflected live in Student APKs.',
      onPress: () => void openWorkspace('events'),
    },
    {
      badge: 'Career & Placements',
      titleTop: 'Jobs & Internships',
      titleGold: 'Centralized Control',
      desc: 'Publish verified placement drives, fellowships and internship openings.',
      onPress: () => void openWorkspace('career'),
    },
    {
      badge: 'Homepage CMS Engine',
      titleTop: 'Edit Student Home',
      titleGold: 'With Version Safety',
      desc: 'Manage hero banners, section order, announcements and instant rollbacks.',
      onPress: () => void openWorkspace('homepage'),
    },
    {
      badge: 'Android Release Hub',
      titleTop: 'APK Update Delivery',
      titleGold: 'Signed & Verified',
      desc: 'Publish verified APK releases delivered straight to Student APK Settings.',
      onPress: () => void openWorkspace('releases'),
    },
  ];
  const currentHero = heroSlides[heroSlideIdx] || heroSlides[0];

  const managementGridItems = [
    { label: 'Homepage\nControl', icon: Home, onPress: () => void openWorkspace('homepage') },
    { label: 'Modules\nManagement', icon: Boxes, onPress: () => setActiveTab('Modules') },
    { label: 'Content\nManager', icon: FilePenLine, onPress: () => void openWorkspace('study') },
    { label: 'User\nManagement', icon: Users, onPress: () => { setActiveTab('Users'); void loadTabData('Users', adminToken); } },
    { label: 'System\nSettings', icon: Settings, onPress: () => { setActiveTab('Settings'); void loadTabData('Settings', adminToken); } },
    { label: 'Events\nManagement', icon: CalendarDays, onPress: () => void openWorkspace('events') },
    { label: 'Career\nManagement', icon: Briefcase, onPress: () => void openWorkspace('career') },
    { label: 'Marketplace\nControl', icon: Store, onPress: () => void openWorkspace('marketplace') },
    { label: 'Reports &\nAnalytics', icon: BarChart3, onPress: () => { setActiveTab('Analytics'); void loadTabData('Analytics', adminToken); } },
    { label: 'Notifications', icon: Bell, onPress: () => void openWorkspace('notifications') },
  ];

  const cardWidthStat = (SCREEN_WIDTH - 32 - 24) / 4;
  const gridCardWidth = (SCREEN_WIDTH - 32 - 28) / 5;

  const renderHomeScreen = () => (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 112 + botPad }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PALETTE.gold} />}
      showsVerticalScrollIndicator={false}
    >
      {mustChangePassword && (
        <TouchableOpacity
          onPress={() => setWorkspaceModal('password')}
          style={styles.firstLoginBanner}
          activeOpacity={0.85}
        >
          <KeyRound size={18} color={PALETTE.goldText} />
          <View style={{ flex: 1 }}>
            <Text style={styles.firstLoginTitle}>Initial Super Admin Password Active</Text>
            <Text style={styles.firstLoginSub}>Tap to rotate password for {adminProfile?.email}</Text>
          </View>
          <ArrowRight size={16} color={PALETTE.goldText} />
        </TouchableOpacity>
      )}

      {/* Search Bar Pill */}
      <View style={styles.searchPill}>
        <Search size={20} color={PALETTE.navy} />
        <TextInput
          style={styles.searchInput}
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search anything... (Users, Events, Modules, Settings)"
          placeholderTextColor="#8B94A7"
        />
        {searchQuery ? (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <X size={18} color={PALETTE.textMuted} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={() => setWorkspaceModal('drawer')}>
            <SlidersHorizontal size={20} color={PALETTE.gold} />
          </TouchableOpacity>
        )}
      </View>

      {searchQuery.trim().length >= 2 && (
        <View style={styles.searchDropdown}>
          {searchResults.length === 0 ? (
            <Text style={styles.searchEmptyTxt}>No matching records for "{searchQuery.trim()}"</Text>
          ) : (
            searchResults.slice(0, 8).map((hit) => (
              <TouchableOpacity
                key={`${hit.kind}-${hit.id}`}
                style={styles.searchHitRow}
                onPress={() => navigateFromSearchHit(hit)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.searchHitTitle} numberOfLines={1}>{hit.title}</Text>
                  <Text style={styles.searchHitSub} numberOfLines={1}>{hit.subtitle}</Text>
                </View>
                <View style={styles.catPill}>
                  <Text style={styles.catPillTxt}>{hit.kind}</Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>
      )}

      {/* Hero Banner Card matching screenshot */}
      <View style={styles.heroCard}>
        <Image source={CAMPUS_HERO_IMG} style={styles.heroImage} resizeMode="cover" />
        <LinearGradient
          colors={['#FFFFFF', 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0.22)', 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          locations={[0, 0.36, 0.7, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.heroContent}>
          <View style={styles.heroGoldBadge}>
            <Crown size={13} color="#FFFFFF" fill="#FFFFFF" />
            <Text style={styles.heroGoldBadgeTxt}>{currentHero.badge}</Text>
          </View>
          <Text style={styles.heroH1}>{currentHero.titleTop}</Text>
          <Text style={styles.heroH1Gold}>{currentHero.titleGold}</Text>
          <Text style={styles.heroDesc} numberOfLines={2}>{currentHero.desc}</Text>
          <TouchableOpacity style={styles.heroCtaBtn} onPress={currentHero.onPress} activeOpacity={0.85}>
            <Text style={styles.heroCtaTxt}>Go to Control Panel</Text>
            <ArrowRight size={15} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        <View style={styles.heroDotsRow}>
          {heroSlides.map((_, idx) => (
            <TouchableOpacity
              key={idx}
              onPress={() => setHeroSlideIdx(idx)}
              style={[styles.heroDot, idx === heroSlideIdx ? styles.heroDotActive : null]}
            />
          ))}
        </View>
      </View>

      {/* 4 Statistics Cards using LIVE database values */}
      <View style={styles.statsGrid}>
        {[
          {
            label: 'Total Users',
            value: compactNumber(metrics?.totalUsers),
            sub: `${metrics?.activeUsers ?? 0} active`,
            icon: Users,
            onPress: () => { setActiveTab('Users'); void loadTabData('Users', adminToken); },
          },
          {
            label: 'Colleges',
            value: compactNumber(metrics?.totalColleges),
            sub: 'Live directory',
            icon: Building2,
            onPress: () => void openWorkspace('colleges'),
          },
          {
            label: 'Events',
            value: compactNumber(metrics?.totalEvents),
            sub: 'Synced live',
            icon: CalendarDays,
            onPress: () => void openWorkspace('events'),
          },
          {
            label: 'Job Postings',
            value: compactNumber(metrics?.totalJobPostings),
            sub: `${metrics?.totalInternships ?? 0} intern`,
            icon: Briefcase,
            onPress: () => void openWorkspace('career'),
          },
        ].map((stat) => {
          const IconComp = stat.icon;
          return (
            <TouchableOpacity
              key={stat.label}
              style={[styles.statCard, { width: Math.max(cardWidthStat, 76) }]}
              onPress={stat.onPress}
              activeOpacity={0.85}
            >
              <IconComp size={24} color={PALETTE.goldDark} />
              <Text style={styles.statValue}>{stat.value}</Text>
              <Text style={styles.statLabel} numberOfLines={1}>{stat.label}</Text>
              <Text style={styles.statTrend} numberOfLines={1}>↑ {stat.sub}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Management Control 5x2 Quick Grid */}
      <View style={styles.sectionHeaderRow}>
        <View style={styles.sectionHeaderLeft}>
          <Grid2x2 size={20} color={PALETTE.gold} />
          <Text style={styles.sectionHeaderTitle}>Management Control</Text>
        </View>
        <TouchableOpacity style={styles.viewAllBtn} onPress={() => setWorkspaceModal('drawer')}>
          <Text style={styles.viewAllTxt}>View All</Text>
          <ArrowRight size={15} color={PALETTE.goldDark} />
        </TouchableOpacity>
      </View>

      <View style={styles.controlGrid}>
        {managementGridItems.map((item) => {
          const IconComp = item.icon;
          return (
            <TouchableOpacity
              key={item.label}
              style={[styles.controlTile, { width: Math.max(gridCardWidth, 62) }]}
              onPress={item.onPress}
              activeOpacity={0.8}
            >
              <IconComp size={23} color={PALETTE.navy} strokeWidth={1.9} />
              <Text style={styles.controlTileTxt}>{item.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Recent Admin Activities & System Status */}
      <View style={styles.twoColSection}>
        {/* Recent Admin Activities Card */}
        <View style={styles.panelCard}>
          <View style={styles.panelHeader}>
            <View style={styles.panelTitleRow}>
              <Clock size={18} color={PALETTE.navy} />
              <Text style={styles.panelTitle}>Recent Admin Activities</Text>
            </View>
            <TouchableOpacity style={styles.viewAllBtn} onPress={() => void openWorkspace('security')}>
              <Text style={styles.viewAllTxt}>View All</Text>
              <ArrowRight size={14} color={PALETTE.goldDark} />
            </TouchableOpacity>
          </View>

          {auditLogs.length === 0 ? (
            <Text style={styles.emptyNotice}>No administrative events logged yet.</Text>
          ) : (
            <View style={styles.timelineWrap}>
              {auditLogs.slice(0, 4).map((log) => (
                <TouchableOpacity
                  key={log.id}
                  style={styles.timelineRow}
                  onPress={() => void openWorkspace('security')}
                  activeOpacity={0.75}
                >
                  <View style={styles.timelineDot} />
                  <View style={styles.timelineThumb}>
                    <ShieldCheck size={16} color={PALETTE.navy} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.timelineTitle} numberOfLines={1}>
                      {log.action}{log.target ? `: ${log.target}` : ''}
                    </Text>
                    <Text style={styles.timelineTime}>{relativeTime(log.timestamp)}</Text>
                  </View>
                  <View style={styles.catPill}>
                    <Text style={styles.catPillTxt}>{activityCategory(log.action)}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* System Status Card */}
        <View style={styles.panelCard}>
          <View style={styles.panelHeader}>
            <View style={styles.panelTitleRow}>
              <Activity size={18} color={PALETTE.navy} />
              <Text style={styles.panelTitle}>System Status</Text>
            </View>
            <View style={[styles.statusBadge, { backgroundColor: allHealthy ? PALETTE.greenBg : PALETTE.goldTint }]}>
              <Text style={[styles.statusBadgeTxt, { color: allHealthy ? PALETTE.green : PALETTE.goldText }]}>
                {allHealthy ? 'All Systems Online •' : 'Attention'}
              </Text>
            </View>
          </View>

          {[
            { label: 'Database Connection', icon: Database, status: services?.database?.status || 'Healthy' },
            { label: 'API Services', icon: Globe2, status: services?.api?.status || 'Healthy' },
            { label: 'Web Application', icon: Boxes, status: services?.webApplication?.status || 'Healthy' },
            { label: 'Android App', icon: Smartphone, status: services?.androidApp?.status || 'Healthy' },
          ].map((srv) => {
            const IconComp = srv.icon;
            const ok = srv.status === 'Healthy';
            return (
              <View key={srv.label} style={styles.statusRow}>
                <IconComp size={18} color={PALETTE.navyMuted} />
                <Text style={styles.statusRowLabel}>{srv.label}</Text>
                <View style={[styles.statusChip, { backgroundColor: ok ? PALETTE.greenBg : PALETTE.goldTint }]}>
                  <Text style={[styles.statusChipTxt, { color: ok ? PALETTE.green : PALETTE.goldText }]}>
                    {srv.status}
                  </Text>
                </View>
              </View>
            );
          })}

          <View style={styles.statusFooterBanner}>
            <View style={styles.statusFooterCheck}>
              <Check size={14} color="#FFFFFF" />
            </View>
            <Text style={styles.statusFooterTxt}>
              {allHealthy ? 'Everything is running smoothly!' : 'Review service diagnostics'}
            </Text>
          </View>
        </View>
      </View>

      {/* Platform Security Banner */}
      <LinearGradient
        colors={['#FFF8E8', '#FFFDF8']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.securityBanner}
      >
        <ShieldCheck size={38} color={PALETTE.goldDark} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.securityTitle}>Platform Security</Text>
          <Text style={styles.securitySub}>Your platform is secure and protected.</Text>
        </View>
        <TouchableOpacity style={styles.securityBtn} onPress={() => void openWorkspace('security')}>
          <Text style={styles.securityBtnTxt}>View Details</Text>
          <ArrowRight size={14} color={PALETTE.navy} />
        </TouchableOpacity>
      </LinearGradient>
    </ScrollView>
  );

  const renderUsersTab = () => {
    const q = userSearch.trim().toLowerCase();
    const filtered = usersList.filter(
      (u) =>
        !q ||
        String(u.name || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.enrollmentNo || '').toLowerCase().includes(q)
    );
    return (
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 112 + botPad }}>
        <Text style={styles.tabHeading}>Student & User Directory ({filtered.length})</Text>
        <View style={[styles.searchPill, { marginTop: 10, marginBottom: 12 }]}>
          <Search size={18} color={PALETTE.navy} />
          <TextInput
            style={styles.searchInput}
            value={userSearch}
            onChangeText={setUserSearch}
            placeholder="Filter by student name, email, or ID..."
            placeholderTextColor="#8B94A7"
          />
        </View>
        {filtered.map((u) => (
          <View key={u.userId} style={styles.listCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.listCardTitle}>{u.name} {u.isVerified ? '✓' : ''}</Text>
              <Text style={styles.listCardSub}>{u.email || u.userId} · {u.college || 'KAMPUS'}</Text>
            </View>
            <TouchableOpacity
              onPress={() => handleToggleUserStatus(u)}
              style={[
                styles.smallActionBtn,
                { backgroundColor: u.accountStatus === 'Suspended' ? PALETTE.greenBg : PALETTE.dangerBg },
              ]}
            >
              <Text
                style={[
                  styles.smallActionTxt,
                  { color: u.accountStatus === 'Suspended' ? PALETTE.green : PALETTE.danger },
                ]}
              >
                {u.accountStatus === 'Suspended' ? 'Restore' : 'Suspend'}
              </Text>
            </TouchableOpacity>
          </View>
        ))}
      </ScrollView>
    );
  };

  const renderModulesTab = () => (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 112 + botPad }}>
      <Text style={styles.tabHeading}>Dynamic Module Registry ({features.length})</Text>
      <View style={styles.panelCard}>
        <Text style={styles.panelTitle}>Register New Module</Text>
        <TextInput
          style={[styles.modalInput, { marginTop: 10 }]}
          value={newModName}
          onChangeText={setNewModName}
          placeholder="Module name (e.g. Research Hub)"
          placeholderTextColor="#9AA3B4"
        />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <TextInput
            style={[styles.modalInput, { flex: 1 }]}
            value={newModCategory}
            onChangeText={setNewModCategory}
            placeholder="Category (learn/tools/campus)"
          />
          <TextInput
            style={[styles.modalInput, { flex: 1 }]}
            value={newModRoute}
            onChangeText={setNewModRoute}
            placeholder="/route"
          />
        </View>
        <TouchableOpacity style={[styles.goldPrimaryBtn, { marginTop: 10 }]} onPress={handleCreateCustomModule}>
          <Plus size={16} color="#FFFFFF" />
          <Text style={styles.goldPrimaryBtnTxt}>Create & Sync Module</Text>
        </TouchableOpacity>
      </View>

      {features.map((f) => (
        <View key={f.id} style={[styles.listCard, { marginTop: 10 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.listCardTitle}>
              #{f.number} {f.name} {f.archived ? '(Archived)' : ''}
            </Text>
            <Text style={styles.listCardSub}>
              {f.category} · {f.route} · Maint: {f.maintenanceMode ? 'On' : 'Off'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TouchableOpacity
                onPress={() => handleToggleFeature(f, 'maintenanceMode')}
                style={[styles.chipBtn, f.maintenanceMode ? { backgroundColor: PALETTE.goldTint } : null]}
              >
                <Text style={styles.chipBtnTxt}>{f.maintenanceMode ? 'Exit Maint' : 'Maint Mode'}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleArchiveOrRestoreModule(f)} style={styles.chipBtn}>
                <Text style={styles.chipBtnTxt}>{f.archived ? 'Restore' : 'Archive'}</Text>
              </TouchableOpacity>
            </View>
          </View>
          <Switch
            value={Boolean(f.enabled && !f.archived)}
            onValueChange={() => handleToggleFeature(f, 'enabled')}
            trackColor={{ false: '#CBD5E1', true: PALETTE.gold }}
            thumbColor="#FFFFFF"
          />
        </View>
      ))}
    </ScrollView>
  );

  const renderAnalyticsTab = () => (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 112 + botPad }}>
      <Text style={styles.tabHeading}>Platform Analytics & Growth</Text>
      <View style={styles.panelCard}>
        <Text style={styles.panelTitle}>Users & Content Summary</Text>
        <View style={styles.kvRow}><Text style={styles.kvKey}>Total Students</Text><Text style={styles.kvVal}>{metrics?.totalUsers ?? 0}</Text></View>
        <View style={styles.kvRow}><Text style={styles.kvKey}>Verified Accounts</Text><Text style={styles.kvVal}>{analyticsData?.usersSummary?.verifiedCount ?? 0}</Text></View>
        <View style={styles.kvRow}><Text style={styles.kvKey}>Active Modules</Text><Text style={styles.kvVal}>{metrics?.totalActiveFeatures ?? 0} / {metrics?.totalFeatures ?? 0}</Text></View>
        <View style={styles.kvRow}><Text style={styles.kvKey}>Marketplace Listings</Text><Text style={styles.kvVal}>{analyticsData?.marketplaceSummary?.totalListings ?? metrics?.totalListings ?? 0}</Text></View>
        <View style={styles.kvRow}><Text style={styles.kvKey}>Events Registrations</Text><Text style={styles.kvVal}>{analyticsData?.eventsSummary?.totalRegistrations ?? 0}</Text></View>
        <View style={styles.kvRow}><Text style={styles.kvKey}>Android Releases</Text><Text style={styles.kvVal}>{analyticsData?.appReleaseSummary?.publishedReleases ?? 0} published</Text></View>
      </View>

      <View style={[styles.panelCard, { marginTop: 12 }]}>
        <Text style={styles.panelTitle}>Records by Module</Text>
        {(analyticsData?.contentByModule || []).map((row: any) => (
          <View key={row.module} style={styles.kvRow}>
            <Text style={styles.kvKey}>{row.module}</Text>
            <Text style={styles.kvVal}>{row.count} items</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );

  const renderSettingsTab = () => (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 112 + botPad }}>
      <Text style={styles.tabHeading}>System Configuration & Security</Text>
      <View style={styles.panelCard}>
        <Text style={styles.panelTitle}>Platform Identity & Maintenance</Text>
        <Text style={[styles.fieldLabel, { marginTop: 10 }]}>App / Platform Name</Text>
        <TextInput style={styles.modalInput} value={siteName} onChangeText={setSiteName} />
        <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Primary Brand Accent (HEX)</Text>
        <TextInput style={styles.modalInput} value={primaryColorHex} onChangeText={setPrimaryColorHex} />
        <View style={[styles.kvRow, { marginTop: 10 }]}>
          <Text style={styles.kvKey}>Global Maintenance Mode</Text>
          <Switch value={maintMode} onValueChange={setMaintMode} trackColor={{ false: '#CBD5E1', true: PALETTE.gold }} />
        </View>
        <TouchableOpacity
          style={[styles.goldPrimaryBtn, { marginTop: 12 }]}
          onPress={async () => {
            if (!adminToken) return;
            try {
              await adminApiFetch('/api/admin/website', adminToken, {
                method: 'PUT',
                body: JSON.stringify({ siteName, primaryColor: primaryColorHex, maintenanceMode: maintMode }),
              });
              if (primaryColorHex.startsWith('#') && primaryColorHex.length === 7) {
                updateAdminColors({ primary: primaryColorHex });
              }
              await refreshPlatformConfig();
              Alert.alert('Saved', 'Global settings synced with Student APK.');
            } catch (e: any) {
              Alert.alert('Error', e?.message || 'Unable to save system settings.');
            }
          }}
        >
          <CheckCircle2 size={16} color="#FFFFFF" />
          <Text style={styles.goldPrimaryBtnTxt}>Save & Sync Settings</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.panelCard, { marginTop: 12, gap: 10 }]}>
        <TouchableOpacity style={styles.actionRowBtn} onPress={() => void openWorkspace('ai')}>
          <Sparkles size={18} color={PALETTE.goldDark} />
          <Text style={styles.actionRowTxt}>KAMPUS AI Providers & Fallback Control</Text>
          <ArrowRight size={16} color={PALETTE.textMuted} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionRowBtn} onPress={() => void openWorkspace('releases')}>
          <PackageCheck size={18} color={PALETTE.goldDark} />
          <Text style={styles.actionRowTxt}>Android APK Releases Center</Text>
          <ArrowRight size={16} color={PALETTE.textMuted} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionRowBtn} onPress={() => setWorkspaceModal('password')}>
          <KeyRound size={18} color={PALETTE.navy} />
          <Text style={styles.actionRowTxt}>Rotate Super Admin Password</Text>
          <ArrowRight size={16} color={PALETTE.textMuted} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionRowBtn} onPress={handleSignOut}>
          <LogOut size={18} color={PALETTE.danger} />
          <Text style={[styles.actionRowTxt, { color: PALETTE.danger }]}>Sign Out of Control Center</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );

  // ==========================================================
  // FULL CRUD WORKSPACE MODALS (Drawer, Events, Career, Colleges, Study, CMS, Releases, Security)
  // ==========================================================
  const renderWorkspaceModal = () => (
    <Modal
      visible={Boolean(workspaceModal)}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => setWorkspaceModal(null)}
    >
      <View style={{ flex: 1, backgroundColor: PALETTE.bg, paddingTop: 18 }}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalHeaderTitle}>
            {workspaceModal === 'drawer' ? 'All Control Center Sections' :
             workspaceModal === 'events' ? 'Events & Clubs CRUD' :
             workspaceModal === 'career' ? 'Career & Opportunities CRUD' :
             workspaceModal === 'colleges' ? 'Colleges Directory CRUD' :
             workspaceModal === 'study' ? 'Study Hub Resources CRUD' :
             workspaceModal === 'homepage' ? 'Homepage CMS & Versioning' :
             workspaceModal === 'notifications' ? 'Official Announcements' :
             workspaceModal === 'marketplace' ? 'Marketplace Moderation' :
             workspaceModal === 'security' ? 'Security & Audit Logs' :
             workspaceModal === 'releases' ? 'Android APK Releases' :
             workspaceModal === 'ai' ? 'KAMPUS AI Providers & Health' :
             workspaceModal === 'password' ? 'Change Super Admin Password' : 'Control Center'}
          </Text>
          <TouchableOpacity onPress={() => setWorkspaceModal(null)} style={styles.modalCloseBtn}>
            <X size={20} color={PALETTE.navy} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
          {workspaceModal === 'drawer' && (
            <View style={{ gap: 8 }}>
              {[
                { label: 'Events Management (Create / Publish / Archive)', icon: CalendarDays, act: () => void openWorkspace('events') },
                { label: 'Career & Internships Management', icon: Briefcase, act: () => void openWorkspace('career') },
                { label: 'Colleges & Universities Directory', icon: Building2, act: () => void openWorkspace('colleges') },
                { label: 'Study Hub Resources & Notes', icon: Sparkles, act: () => void openWorkspace('study') },
                { label: 'Homepage CMS & Layout Builder', icon: Home, act: () => void openWorkspace('homepage') },
                { label: 'Marketplace Moderation', icon: Store, act: () => void openWorkspace('marketplace') },
                { label: 'Notifications Broadcast Center', icon: Bell, act: () => void openWorkspace('notifications') },
                { label: 'Android APK Releases Center', icon: PackageCheck, act: () => void openWorkspace('releases') },
                { label: 'KAMPUS AI Providers & Health', icon: Sparkles, act: () => void openWorkspace('ai') },
                { label: 'Security Center & Audit Logs', icon: ShieldCheck, act: () => void openWorkspace('security') },
                { label: 'User & Role Management', icon: Users, act: () => { setWorkspaceModal(null); setActiveTab('Users'); if (adminToken) void loadTabData('Users', adminToken); } },
                { label: 'Modules Registry', icon: Boxes, act: () => { setWorkspaceModal(null); setActiveTab('Modules'); } },
                { label: 'Analytics & Reports', icon: BarChart3, act: () => { setWorkspaceModal(null); setActiveTab('Analytics'); if (adminToken) void loadTabData('Analytics', adminToken); } },
              ].map((entry) => {
                const Ico = entry.icon;
                return (
                  <TouchableOpacity key={entry.label} style={styles.actionRowBtn} onPress={entry.act}>
                    <Ico size={18} color={PALETTE.navy} />
                    <Text style={styles.actionRowTxt}>{entry.label}</Text>
                    <ArrowRight size={16} color={PALETTE.textMuted} />
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {workspaceModal === 'events' && adminToken && (
            <View style={{ gap: 12 }}>
              <View style={styles.panelCard}>
                <Text style={styles.panelTitle}>Add New Campus Event</Text>
                <TextInput style={[styles.modalInput, { marginTop: 8 }]} value={evTitle} onChangeText={setEvTitle} placeholder="Event title" />
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <TextInput style={[styles.modalInput, { flex: 1 }]} value={evVenue} onChangeText={setEvVenue} placeholder="Venue" />
                  <TextInput style={[styles.modalInput, { flex: 1 }]} value={evDate} onChangeText={setEvDate} placeholder="YYYY-MM-DD" />
                </View>
                <TouchableOpacity
                  style={[styles.goldPrimaryBtn, { marginTop: 10 }]}
                  onPress={async () => {
                    if (!evTitle.trim()) return;
                    try {
                      const d = await adminApiFetch<any>('/api/admin/events', adminToken, {
                        method: 'POST',
                        body: JSON.stringify({ title: evTitle.trim(), venue: evVenue.trim(), startDateISO: evDate.trim(), status: 'Upcoming' }),
                      });
                      setEventsList(d.events || []);
                      setEvTitle('');
                      Alert.alert('Published', 'Event created and synced with Student Campus Life.');
                    } catch (e: any) {
                      Alert.alert('Error', e?.message);
                    }
                  }}
                >
                  <Plus size={16} color="#FFFFFF" />
                  <Text style={styles.goldPrimaryBtnTxt}>Create & Publish Event</Text>
                </TouchableOpacity>
              </View>
              {eventsList.map((ev) => (
                <View key={ev.id} style={styles.listCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listCardTitle}>{ev.title}</Text>
                    <Text style={styles.listCardSub}>{ev.venue} · {ev.startDateISO || ev.dateISO} · {ev.status}</Text>
                    <View style={{ flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                      <TouchableOpacity
                        style={styles.chipBtn}
                        onPress={async () => {
                          const act = ev.status === 'Unpublished' || ev.status === 'Draft' ? 'publish' : 'unpublish';
                          const res = await adminApiFetch<any>(`/api/admin/events/${ev.id}/${act}`, adminToken, { method: 'POST' });
                          setEventsList((prev) => prev.map((x) => (x.id === ev.id ? res.event : x)));
                        }}
                      >
                        <Text style={styles.chipBtnTxt}>{ev.status === 'Unpublished' || ev.status === 'Draft' ? 'Publish' : 'Unpublish'}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.chipBtn}
                        onPress={async () => {
                          const act = ev.status === 'Archived' ? 'restore' : 'archive';
                          const res = await adminApiFetch<any>(`/api/admin/events/${ev.id}/${act}`, adminToken, { method: 'POST' });
                          setEventsList((prev) => prev.map((x) => (x.id === ev.id ? res.event : x)));
                        }}
                      >
                        <Text style={styles.chipBtnTxt}>{ev.status === 'Archived' ? 'Restore' : 'Archive'}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.chipBtn, { backgroundColor: PALETTE.dangerBg }]}
                        onPress={async () => {
                          const res = await adminApiFetch<any>(`/api/admin/events/${ev.id}`, adminToken, { method: 'DELETE' });
                          if (res.archived) setEventsList((prev) => prev.map((x) => (x.id === ev.id ? res.event : x)));
                          else setEventsList((prev) => prev.filter((x) => x.id !== ev.id));
                        }}
                      >
                        <Text style={[styles.chipBtnTxt, { color: PALETTE.danger }]}>Delete</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          )}

          {workspaceModal === 'career' && adminToken && (
            <View style={{ gap: 12 }}>
              <View style={styles.panelCard}>
                <Text style={styles.panelTitle}>Add Job / Internship</Text>
                <TextInput style={[styles.modalInput, { marginTop: 8 }]} value={oppTitle} onChangeText={setOppTitle} placeholder="Role title (e.g. Backend Intern)" />
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <TextInput style={[styles.modalInput, { flex: 1 }]} value={oppCompany} onChangeText={setOppCompany} placeholder="Organization" />
                  <TextInput style={[styles.modalInput, { flex: 1 }]} value={oppType} onChangeText={setOppType} placeholder="Internship / Full-Time" />
                </View>
                <TouchableOpacity
                  style={[styles.goldPrimaryBtn, { marginTop: 10 }]}
                  onPress={async () => {
                    if (!oppTitle.trim()) return;
                    const res = await adminApiFetch<any>('/api/admin/career', adminToken, {
                      method: 'POST',
                      body: JSON.stringify({ title: oppTitle.trim(), organizationName: oppCompany.trim(), opportunityType: oppType.trim() }),
                    });
                    setCareerList(res.opportunities || []);
                    setOppTitle('');
                    Alert.alert('Published', 'Career opportunity added to Student Career Portal.');
                  }}
                >
                  <Plus size={16} color="#FFFFFF" />
                  <Text style={styles.goldPrimaryBtnTxt}>Publish Opportunity</Text>
                </TouchableOpacity>
              </View>
              {careerList.map((opp) => (
                <View key={opp.id} style={styles.listCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listCardTitle}>{opp.title}</Text>
                    <Text style={styles.listCardSub}>{opp.organizationName} · {opp.opportunityType} · {opp.status}</Text>
                    <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                      <TouchableOpacity
                        style={styles.chipBtn}
                        onPress={async () => {
                          const act = opp.status === 'Unpublished' ? 'publish' : 'unpublish';
                          const r = await adminApiFetch<any>(`/api/admin/career/${opp.id}/${act}`, adminToken, { method: 'POST' });
                          setCareerList((prev) => prev.map((x) => (x.id === opp.id ? r.opportunity : x)));
                        }}
                      >
                        <Text style={styles.chipBtnTxt}>{opp.status === 'Unpublished' ? 'Publish' : 'Unpublish'}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.chipBtn}
                        onPress={async () => {
                          const act = opp.status === 'Archived' ? 'restore' : 'archive';
                          const r = await adminApiFetch<any>(`/api/admin/career/${opp.id}/${act}`, adminToken, { method: 'POST' });
                          setCareerList((prev) => prev.map((x) => (x.id === opp.id ? r.opportunity : x)));
                        }}
                      >
                        <Text style={styles.chipBtnTxt}>{opp.status === 'Archived' ? 'Restore' : 'Archive'}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          )}

          {workspaceModal === 'colleges' && adminToken && (
            <View style={{ gap: 12 }}>
              <View style={styles.panelCard}>
                <Text style={styles.panelTitle}>Add College / University</Text>
                <TextInput style={[styles.modalInput, { marginTop: 8 }]} value={colName} onChangeText={setColName} placeholder="Institution name" />
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <TextInput style={[styles.modalInput, { flex: 1 }]} value={colCity} onChangeText={setColCity} placeholder="City" />
                  <TextInput style={[styles.modalInput, { flex: 1 }]} value={colWeb} onChangeText={setColWeb} placeholder="Website" />
                </View>
                <TouchableOpacity
                  style={[styles.goldPrimaryBtn, { marginTop: 10 }]}
                  onPress={async () => {
                    if (!colName.trim()) return;
                    const res = await adminApiFetch<any>('/api/admin/colleges', adminToken, {
                      method: 'POST',
                      body: JSON.stringify({ name: colName.trim(), city: colCity.trim() || 'India', website: colWeb.trim(), verified: true }),
                    });
                    setCollegesList(res.colleges || []);
                    setColName('');
                    setColCity('');
                    Alert.alert('Saved', 'College added to Student College Explorer.');
                  }}
                >
                  <Plus size={16} color="#FFFFFF" />
                  <Text style={styles.goldPrimaryBtnTxt}>Add & Publish College</Text>
                </TouchableOpacity>
              </View>
              {collegesList.map((col) => (
                <View key={col.id} style={styles.listCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listCardTitle}>{col.name}</Text>
                    <Text style={styles.listCardSub}>{col.city} · {col.verificationStatus} · {col.publishStatus || 'Published'}</Text>
                    <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                      <TouchableOpacity
                        style={styles.chipBtn}
                        onPress={async () => {
                          const act = col.publishStatus === 'Unpublished' ? 'publish' : 'unpublish';
                          const r = await adminApiFetch<any>(`/api/admin/colleges/${col.id}/${act}`, adminToken, { method: 'POST' });
                          setCollegesList((prev) => prev.map((x) => (x.id === col.id ? r.college : x)));
                        }}
                      >
                        <Text style={styles.chipBtnTxt}>{col.publishStatus === 'Unpublished' ? 'Publish' : 'Unpublish'}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.chipBtn, { backgroundColor: PALETTE.dangerBg }]}
                        onPress={async () => {
                          await adminApiFetch(`/api/admin/colleges/${col.id}`, adminToken, { method: 'DELETE' });
                          setCollegesList((prev) => prev.filter((x) => x.id !== col.id));
                        }}
                      >
                        <Text style={[styles.chipBtnTxt, { color: PALETTE.danger }]}>Delete</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          )}

          {workspaceModal === 'study' && adminToken && (
            <View style={{ gap: 12 }}>
              <View style={styles.panelCard}>
                <Text style={styles.panelTitle}>Publish Study Hub Material</Text>
                <TextInput style={[styles.modalInput, { marginTop: 8 }]} value={resTitle} onChangeText={setResTitle} placeholder="Resource title (e.g. OS Notes Unit 1)" />
                <TextInput style={[styles.modalInput, { marginTop: 8 }]} value={resSubject} onChangeText={setResSubject} placeholder="Subject / Code" />
                <TouchableOpacity
                  style={[styles.goldPrimaryBtn, { marginTop: 10 }]}
                  onPress={async () => {
                    if (!resTitle.trim()) return;
                    const r = await adminApiFetch<any>('/api/admin/study-resources', adminToken, {
                      method: 'POST',
                      body: JSON.stringify({ title: resTitle.trim(), subjectCode: resSubject.trim(), subject: resSubject.trim(), status: 'Approved' }),
                    });
                    setStudyResources((prev) => [r.resource, ...prev]);
                    setResTitle('');
                    Alert.alert('Published', 'Study resource synced to Student Study Hub.');
                  }}
                >
                  <Plus size={16} color="#FFFFFF" />
                  <Text style={styles.goldPrimaryBtnTxt}>Publish Study Resource</Text>
                </TouchableOpacity>
              </View>
              {studyResources.map((r) => (
                <View key={r.id} style={styles.listCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listCardTitle}>{r.title}</Text>
                    <Text style={styles.listCardSub}>{r.subjectCode} · {r.category} · {r.status}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.chipBtn}
                    onPress={async () => {
                      const act = r.status === 'Approved' ? 'unpublish' : 'publish';
                      const res = await adminApiFetch<any>(`/api/admin/study-resources/${r.id}/${act}`, adminToken, { method: 'POST' });
                      setStudyResources((prev) => prev.map((x) => (x.id === r.id ? res.resource : x)));
                    }}
                  >
                    <Text style={styles.chipBtnTxt}>{r.status === 'Approved' ? 'Unpublish' : 'Publish'}</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          {workspaceModal === 'homepage' && adminToken && (
            <View style={{ gap: 12 }}>
              <TouchableOpacity
                style={styles.goldPrimaryBtn}
                onPress={async () => {
                  await adminApiFetch('/api/admin/homepage/publish', adminToken, {
                    method: 'POST',
                    body: JSON.stringify({ sections: homepageDraft, note: 'Published via Mobile Super Admin' }),
                  });
                  await refreshPlatformConfig();
                  Alert.alert('Published', 'Live Student Homepage updated.');
                }}
              >
                <CheckCircle2 size={16} color="#FFFFFF" />
                <Text style={styles.goldPrimaryBtnTxt}>Publish Homepage Live</Text>
              </TouchableOpacity>
              {homepageDraft.map((sec, idx) => (
                <View key={sec.id} style={styles.panelCard}>
                  <View style={styles.kvRow}>
                    <Text style={styles.listCardTitle}>#{idx + 1} {sec.label}</Text>
                    <Switch
                      value={Boolean(sec.visible)}
                      onValueChange={(val) =>
                        setHomepageDraft((prev) => prev.map((s) => (s.id === sec.id ? { ...s, visible: val } : s)))
                      }
                      trackColor={{ false: '#CBD5E1', true: PALETTE.gold }}
                    />
                  </View>
                  <TextInput
                    style={[styles.modalInput, { marginTop: 8 }]}
                    value={sec.heading}
                    onChangeText={(txt) =>
                      setHomepageDraft((prev) => prev.map((s) => (s.id === sec.id ? { ...s, heading: txt } : s)))
                    }
                  />
                </View>
              ))}
            </View>
          )}

          {workspaceModal === 'notifications' && adminToken && (
            <View style={styles.panelCard}>
              <Text style={styles.panelTitle}>Send Platform-Wide Announcement</Text>
              <TextInput style={[styles.modalInput, { marginTop: 10 }]} value={notifTitle} onChangeText={setNotifTitle} placeholder="Announcement title" />
              <TextInput style={[styles.modalInput, { marginTop: 10, minHeight: 84, textAlignVertical: 'top' }]} multiline value={notifMsg} onChangeText={setNotifMsg} placeholder="Detailed notice to students..." />
              <TouchableOpacity
                style={[styles.goldPrimaryBtn, { marginTop: 12 }]}
                onPress={async () => {
                  if (!notifTitle.trim() || !notifMsg.trim()) return;
                  const r = await adminApiFetch<any>('/api/admin/notifications/broadcast', adminToken, {
                    method: 'POST',
                    body: JSON.stringify({ title: notifTitle.trim(), message: notifMsg.trim(), priority: 'High' }),
                  });
                  setNotifTitle('');
                  setNotifMsg('');
                  Alert.alert('Broadcast Delivered', `Sent to ${r.deliveredCount || 0} student account(s).`);
                }}
              >
                <Bell size={16} color="#FFFFFF" />
                <Text style={styles.goldPrimaryBtnTxt}>Publish Official Notice</Text>
              </TouchableOpacity>
            </View>
          )}

          {workspaceModal === 'marketplace' && adminToken && (
            <View style={{ gap: 10 }}>
              {marketListings.map((lst) => (
                <View key={lst.id} style={styles.listCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listCardTitle}>{lst.title}</Text>
                    <Text style={styles.listCardSub}>₹{lst.price} · {lst.category} · {lst.status}</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.chipBtn, { backgroundColor: lst.status === 'Removed' ? PALETTE.greenBg : PALETTE.dangerBg }]}
                    onPress={async () => {
                      const act = lst.status === 'Removed' ? 'approve' : 'remove';
                      const r = await adminApiFetch<any>('/api/admin/market/action', adminToken, {
                        method: 'POST',
                        body: JSON.stringify({ id: lst.id, action: act }),
                      });
                      setMarketListings(r.listings || []);
                    }}
                  >
                    <Text style={[styles.chipBtnTxt, { color: lst.status === 'Removed' ? PALETTE.green : PALETTE.danger }]}>
                      {lst.status === 'Removed' ? 'Approve' : 'Remove'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          {workspaceModal === 'releases' && adminToken && (
            <View style={{ gap: 10 }}>
              {appReleases.length === 0 ? (
                <Text style={styles.emptyNotice}>No Android releases staged yet. Create releases from the web Release Center or CI pipeline.</Text>
              ) : (
                appReleases.map((rel) => (
                  <View key={rel.id} style={styles.panelCard}>
                    <Text style={styles.listCardTitle}>{rel.title} · v{rel.versionName} (code {rel.versionCode})</Text>
                    <Text style={styles.listCardSub}>Status: {rel.status} · {rel.mandatory ? 'Mandatory' : 'Optional'}</Text>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                      {rel.status !== 'Published' ? (
                        <TouchableOpacity
                          style={styles.chipBtn}
                          onPress={async () => {
                            try {
                              await adminApiFetch(`/api/admin/app-releases/${rel.id}/publish`, adminToken, { method: 'POST' });
                              const d = await adminApiFetch<any>('/api/admin/app-releases', adminToken);
                              setAppReleases(d.releases || []);
                            } catch (e: any) {
                              Alert.alert('Publish Blocked', e?.message);
                            }
                          }}
                        >
                          <Text style={styles.chipBtnTxt}>Publish</Text>
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          style={styles.chipBtn}
                          onPress={async () => {
                            await adminApiFetch(`/api/admin/app-releases/${rel.id}/unpublish`, adminToken, { method: 'POST' });
                            const d = await adminApiFetch<any>('/api/admin/app-releases', adminToken);
                            setAppReleases(d.releases || []);
                          }}
                        >
                          <Text style={styles.chipBtnTxt}>Unpublish</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                ))
              )}
            </View>
          )}

          {workspaceModal === 'security' && (
            <View style={{ gap: 12 }}>
              <View style={styles.panelCard}>
                <Text style={styles.panelTitle}>Active Security Snapshot</Text>
                <View style={styles.kvRow}><Text style={styles.kvKey}>Active Admin Sessions</Text><Text style={styles.kvVal}>{securityData?.signedInSessions?.length ?? 0}</Text></View>
                <View style={styles.kvRow}><Text style={styles.kvKey}>Failed Logins Recorded</Text><Text style={styles.kvVal}>{securityData?.failedAttemptsCount ?? 0}</Text></View>
                <View style={styles.kvRow}><Text style={styles.kvKey}>Suspended Accounts</Text><Text style={styles.kvVal}>{securityData?.suspendedUsers?.length ?? 0}</Text></View>
              </View>
              <View style={styles.panelCard}>
                <Text style={styles.panelTitle}>Recent Audit Log Trail ({auditLogs.length})</Text>
                {auditLogs.slice(0, 20).map((log) => (
                  <View key={log.id} style={[styles.kvRow, { borderBottomWidth: 1, borderBottomColor: PALETTE.border, paddingVertical: 8 }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.listCardTitle}>{log.action}</Text>
                      <Text style={styles.listCardSub}>{log.actor} · {log.target}</Text>
                    </View>
                    <Text style={styles.timelineTime}>{relativeTime(log.timestamp)}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {workspaceModal === 'ai' && adminToken && aiProvidersData?.diagnostics && (
            <View style={{ gap: 12 }}>
              <View style={[styles.panelCard, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.panelTitle}>KAMPUS AI Router</Text>
                  <Text style={styles.listCardSub}>
                    Operational: {aiProvidersData.diagnostics.operationalCount}/{aiProvidersData.diagnostics.configuredCount} configured
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.chipBtn}
                  onPress={async () => {
                    try {
                      const d = await adminApiFetch<any>('/api/admin/ai/providers/reset-circuit', adminToken, {
                        method: 'POST',
                        body: JSON.stringify({}),
                      });
                      setAiProvidersData(d);
                      Alert.alert('Circuits Reset', 'Provider circuit breakers cleared.');
                    } catch (e: any) {
                      Alert.alert('Error', e?.message);
                    }
                  }}
                >
                  <Text style={styles.chipBtnTxt}>Reset Circuits</Text>
                </TouchableOpacity>
              </View>

              {(aiProvidersData.settings?.providerPriority || ['gemini', 'deepseek', 'groq', 'openai']).map((pid: string, idx: number, arr: string[]) => {
                const p = aiProvidersData.diagnostics.providers?.[pid];
                if (!p) return null;
                return (
                  <View key={pid} style={styles.panelCard}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={styles.panelTitle}>#{idx + 1} {p.name} ({p.model})</Text>
                      <Text style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: p.status === 'healthy' ? PALETTE.green : p.status === 'unconfigured' ? PALETTE.textMuted : PALETTE.danger,
                      }}>
                        {String(p.status).toUpperCase()}
                      </Text>
                    </View>
                    <Text style={[styles.listCardSub, { marginTop: 4 }]}>
                      Requests: {p.stats?.requests ?? 0} · OK: {p.stats?.successes ?? 0} · Err: {p.stats?.failures ?? 0}
                    </Text>
                    {p.lastSafeError && (
                      <Text style={{ marginTop: 4, fontSize: 11, color: PALETTE.danger }}>{p.lastSafeError}</Text>
                    )}
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                      <TouchableOpacity
                        style={styles.chipBtn}
                        onPress={async () => {
                          const d = await adminApiFetch<any>('/api/admin/ai/providers', adminToken, {
                            method: 'PATCH',
                            body: JSON.stringify({ enabledProviders: { [pid]: !p.enabled } }),
                          });
                          setAiProvidersData(d);
                        }}
                      >
                        <Text style={styles.chipBtnTxt}>{p.enabled ? 'Disable' : 'Enable'}</Text>
                      </TouchableOpacity>
                      {idx > 0 && (
                        <TouchableOpacity
                          style={styles.chipBtn}
                          onPress={async () => {
                            const order = [...arr];
                            [order[idx - 1], order[idx]] = [order[idx], order[idx - 1]];
                            const d = await adminApiFetch<any>('/api/admin/ai/providers', adminToken, {
                              method: 'PATCH',
                              body: JSON.stringify({ providerPriority: order }),
                            });
                            setAiProvidersData(d);
                          }}
                        >
                          <Text style={styles.chipBtnTxt}>Promote Priority ↑</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        style={[styles.chipBtn, { backgroundColor: PALETTE.goldTint }]}
                        disabled={aiTestingId === pid}
                        onPress={async () => {
                          setAiTestingId(pid);
                          try {
                            const res = await adminApiFetch<any>(`/api/admin/ai/providers/${pid}/test`, adminToken, {
                              method: 'POST',
                              body: JSON.stringify({}),
                            });
                            if (res.snapshot) setAiProvidersData(res.snapshot);
                            Alert.alert(p.name, res.check?.safeMessage || 'Test complete');
                          } catch (e: any) {
                            Alert.alert('Test Error', e?.message);
                          } finally {
                            setAiTestingId(null);
                          }
                        }}
                      >
                        <Text style={[styles.chipBtnTxt, { color: PALETTE.goldText }]}>
                          {aiTestingId === pid ? 'Testing...' : 'Test Connection'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {workspaceModal === 'password' && adminToken && (
            <View style={styles.panelCard}>
              <Text style={styles.panelTitle}>Update Super Admin Password</Text>
              <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Current Password</Text>
              <TextInput style={styles.modalInput} secureTextEntry value={curPwd} onChangeText={setCurPwd} />
              <Text style={[styles.fieldLabel, { marginTop: 10 }]}>New Password (min 8 characters)</Text>
              <TextInput style={styles.modalInput} secureTextEntry value={nextPwd} onChangeText={setNextPwd} />
              <TouchableOpacity
                style={[styles.goldPrimaryBtn, { marginTop: 14 }]}
                onPress={async () => {
                  try {
                    await adminApiFetch('/api/admin/auth/change-password', adminToken, {
                      method: 'POST',
                      body: JSON.stringify({ currentPassword: curPwd, newPassword: nextPwd }),
                    });
                    setMustChangePassword(false);
                    setCurPwd('');
                    setNextPwd('');
                    setWorkspaceModal(null);
                    Alert.alert('Password Updated', 'Your Super Admin password has been changed.');
                  } catch (e: any) {
                    Alert.alert('Update Failed', e?.message);
                  }
                }}
              >
                <KeyRound size={16} color="#FFFFFF" />
                <Text style={styles.goldPrimaryBtnTxt}>Save New Password</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );

  // ==========================================================
  // MAIN MOBILE SHELL (HEADER + CONTENT + FLOATING BOTTOM BAR)
  // ==========================================================
  return (
    <View style={[styles.root, { paddingTop: topPad }]}>
      {/* Sticky Header matching screenshot */}
      <View style={styles.headerBar}>
        <TouchableOpacity onPress={() => setWorkspaceModal('drawer')} style={styles.headerMenuBtn}>
          <Menu size={24} color={PALETTE.navy} />
        </TouchableOpacity>

        <View style={styles.headerBrandBox}>
          <Image source={KAMPUS_LOGO_IMG} style={styles.headerLogoImg} resizeMode="contain" />
        </View>

        <View style={styles.headerDivider} />

        <View style={styles.headerWelcomeBox}>
          <View style={styles.headerWelcomeTop}>
            <Text style={styles.headerWelcomeMuted}>Welcome Back, </Text>
            <Text style={styles.headerWelcomeBold} numberOfLines={1}>Super Admin</Text>
            <Crown size={13} color={PALETTE.goldDark} fill={PALETTE.gold} />
          </View>
          <Text style={styles.headerMotto} numberOfLines={1}>Control. Manage. Grow KAMPUS.</Text>
        </View>

        <TouchableOpacity onPress={() => void openWorkspace('notifications')} style={styles.bellBtn}>
          <Bell size={22} color={PALETTE.navy} />
          {badgeAlerts > 0 && (
            <View style={styles.bellBadge}>
              <Text style={styles.bellBadgeTxt}>{badgeAlerts > 99 ? '99+' : badgeAlerts}</Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => void openWorkspace('security')} style={styles.avatarWrap}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarTxt}>{avatarInitials || 'SA'}</Text>
          </View>
          <View style={styles.avatarOnlineDot} />
        </TouchableOpacity>
      </View>

      {loading && !metrics ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={PALETTE.gold} />
        </View>
      ) : activeTab === 'Home' ? (
        renderHomeScreen()
      ) : activeTab === 'Users' ? (
        renderUsersTab()
      ) : activeTab === 'Modules' ? (
        renderModulesTab()
      ) : activeTab === 'Analytics' ? (
        renderAnalyticsTab()
      ) : (
        renderSettingsTab()
      )}

      {/* Floating Rounded White Bottom Navigation Bar matching screenshot */}
      <View style={[styles.bottomNavFloat, { bottom: Math.max(botPad, 10) }]}>
        {(
          [
            { tab: 'Home', icon: Home },
            { tab: 'Users', icon: Users },
            { tab: 'Modules', icon: Boxes },
            { tab: 'Analytics', icon: BarChart3 },
            { tab: 'Settings', icon: Settings },
          ] as const
        ).map(({ tab, icon: IconComp }) => {
          const focused = activeTab === tab;
          return (
            <TouchableOpacity
              key={tab}
              style={styles.bottomNavItem}
              onPress={() => {
                setActiveTab(tab);
                if (adminToken) void loadTabData(tab, adminToken);
              }}
              activeOpacity={0.75}
            >
              <IconComp size={21} color={focused ? PALETTE.gold : PALETTE.navy} strokeWidth={focused ? 2.4 : 1.9} />
              <Text style={[styles.bottomNavTxt, focused ? { color: PALETTE.gold, fontWeight: '800' } : null]}>
                {tab}
              </Text>
              {focused && <View style={styles.bottomNavUnderline} />}
            </TouchableOpacity>
          );
        })}
      </View>

      {renderWorkspaceModal()}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: PALETTE.bg },
  authContainer: { flex: 1, backgroundColor: PALETTE.bg, paddingHorizontal: 20, justifyContent: 'center' },
  authBackBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 16 },
  authBackTxt: { fontSize: 13, fontWeight: '700', color: PALETTE.navy },
  authHeroBanner: {
    height: 152,
    borderRadius: 22,
    overflow: 'hidden',
    marginBottom: 14,
    position: 'relative',
    justifyContent: 'flex-end',
    shadowColor: '#101B35',
    shadowOpacity: 0.14,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  authHeroOverlay: { padding: 16, zIndex: 2 },
  authLogoPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginBottom: 8,
  },
  authHeroBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F5C451',
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 6,
  },
  authHeroBadgeTxt: { fontSize: 10, fontWeight: '900', color: '#101B35', letterSpacing: 0.6 },
  authHeroTitle: { fontSize: 18, fontWeight: '900', color: '#FFFFFF' },
  authCard: {
    backgroundColor: PALETTE.surface,
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: PALETTE.border,
    shadowColor: '#101B35',
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  authLogoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
  authLogoImg: { width: 124, height: 46 },
  headerLogoImg: { width: 78, height: 32 },
  brandWordmark: { fontSize: 22, fontWeight: '900', color: PALETTE.goldDark, letterSpacing: 0.5 },
  brandSubmark: { fontSize: 11, fontWeight: '700', color: PALETTE.navyMuted },
  authTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  authHeading: { fontSize: 20, fontWeight: '900', color: PALETTE.navy },
  authSubtitle: { fontSize: 13, color: PALETTE.textMuted, lineHeight: 19, marginTop: 6, marginBottom: 16 },
  errBox: { backgroundColor: PALETTE.dangerBg, borderRadius: 10, padding: 10, marginBottom: 12 },
  errTxt: { color: PALETTE.danger, fontSize: 12, fontWeight: '700' },
  fieldLabel: { fontSize: 12, fontWeight: '800', color: PALETTE.navy, marginBottom: 6 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: '#D6DCE7',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
  },
  textField: { flex: 1, fontSize: 14, color: PALETTE.navy, fontWeight: '500' },
  signInBtn: {
    marginTop: 20,
    height: 50,
    borderRadius: 12,
    backgroundColor: PALETTE.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  signInBtnTxt: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  authFootNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 16 },
  authFootTxt: { fontSize: 11, fontWeight: '700', color: PALETTE.textMuted },

  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: PALETTE.surface,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.border,
  },
  headerMenuBtn: { padding: 4, marginRight: 6 },
  headerBrandBox: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerKampus: { fontSize: 15, fontWeight: '900', color: PALETTE.goldDark, lineHeight: 17 },
  headerTag: { fontSize: 8.5, fontWeight: '700', color: PALETTE.navyMuted, lineHeight: 10 },
  headerDivider: { width: 1, height: 28, backgroundColor: PALETTE.border, marginHorizontal: 8 },
  headerWelcomeBox: { flex: 1, minWidth: 0 },
  headerWelcomeTop: { flexDirection: 'row', alignItems: 'center', flexWrap: 'nowrap' },
  headerWelcomeMuted: { fontSize: 10.5, fontWeight: '600', color: PALETTE.textMuted },
  headerWelcomeBold: { fontSize: 11.5, fontWeight: '900', color: PALETTE.navy, marginRight: 3 },
  headerMotto: { fontSize: 9.5, fontWeight: '600', color: PALETTE.textMuted, marginTop: 1 },
  bellBtn: { padding: 6, position: 'relative', marginLeft: 4 },
  bellBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  bellBadgeTxt: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
  avatarWrap: { position: 'relative', marginLeft: 6 },
  avatarCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: PALETTE.navy,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: PALETTE.border,
  },
  avatarTxt: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  avatarOnlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#22C55E',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },

  firstLoginBanner: {
    marginTop: 12,
    backgroundColor: PALETTE.goldTint,
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#F3D291',
  },
  firstLoginTitle: { fontSize: 12, fontWeight: '800', color: PALETTE.goldText },
  firstLoginSub: { fontSize: 11, color: '#785000', marginTop: 1 },

  searchPill: {
    marginTop: 14,
    height: 48,
    borderRadius: 24,
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: PALETTE.border,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    shadowColor: '#142346',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  searchInput: { flex: 1, fontSize: 12.5, fontWeight: '600', color: PALETTE.navy },
  searchDropdown: {
    marginTop: 6,
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    padding: 8,
    borderWidth: 1,
    borderColor: PALETTE.border,
    elevation: 4,
  },
  searchEmptyTxt: { textAlign: 'center', paddingVertical: 14, fontSize: 12, color: PALETTE.textMuted },
  searchHitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.surfaceSoft,
  },
  searchHitTitle: { fontSize: 12.5, fontWeight: '700', color: PALETTE.navy },
  searchHitSub: { fontSize: 11, color: PALETTE.textMuted, marginTop: 1 },

  heroCard: {
    marginTop: 14,
    height: 198,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#EAEFF7',
    position: 'relative',
    shadowColor: '#142346',
    shadowOpacity: 0.1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  heroImage: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  heroContent: { padding: 16, maxWidth: '72%', zIndex: 2 },
  heroGoldBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: '#D88A00',
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  heroGoldBadgeTxt: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' },
  heroH1: { fontSize: 21, fontWeight: '900', color: PALETTE.navy, marginTop: 10, lineHeight: 24 },
  heroH1Gold: { fontSize: 20, fontWeight: '900', color: PALETTE.goldDark, lineHeight: 23 },
  heroDesc: { fontSize: 11, fontWeight: '600', color: PALETTE.navyMuted, marginTop: 6, lineHeight: 15 },
  heroCtaBtn: {
    marginTop: 11,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#D88A00',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 99,
  },
  heroCtaTxt: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },
  heroDotsRow: {
    position: 'absolute',
    bottom: 10,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 6,
    zIndex: 3,
  },
  heroDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(148,163,184,0.65)' },
  heroDotActive: { width: 18, backgroundColor: PALETTE.gold },

  statsGrid: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14, gap: 8 },
  statCard: {
    flex: 1,
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: PALETTE.border,
    shadowColor: '#142346',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  statValue: { fontSize: 18, fontWeight: '900', color: PALETTE.navy, marginTop: 6 },
  statLabel: { fontSize: 10.5, fontWeight: '700', color: PALETTE.navyMuted, marginTop: 2 },
  statTrend: { fontSize: 10, fontWeight: '800', color: PALETTE.green, marginTop: 3 },

  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 10 },
  sectionHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionHeaderTitle: { fontSize: 16.5, fontWeight: '900', color: PALETTE.navy },
  viewAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  viewAllTxt: { fontSize: 12, fontWeight: '800', color: PALETTE.goldDark },

  controlGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 7 },
  controlTile: {
    backgroundColor: PALETTE.surface,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 84,
    borderWidth: 1,
    borderColor: PALETTE.border,
    shadowColor: '#142346',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  controlTileTxt: { fontSize: 9.5, fontWeight: '700', color: PALETTE.navy, textAlign: 'center', marginTop: 6, lineHeight: 12 },

  twoColSection: { marginTop: 18, gap: 12 },
  panelCard: {
    backgroundColor: PALETTE.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: PALETTE.border,
    shadowColor: '#142346',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  panelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  panelTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  panelTitle: { fontSize: 14.5, fontWeight: '900', color: PALETTE.navy },
  emptyNotice: { fontSize: 12, color: PALETTE.textMuted, textAlign: 'center', paddingVertical: 14 },

  timelineWrap: { borderLeftWidth: 2, borderLeftColor: 'rgba(233,154,0,0.65)', marginLeft: 8, paddingLeft: 12 },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.surfaceSoft,
    position: 'relative',
  },
  timelineDot: {
    position: 'absolute',
    left: -17,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: PALETTE.gold,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  timelineThumb: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: PALETTE.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineTitle: { fontSize: 12, fontWeight: '700', color: PALETTE.navy },
  timelineTime: { fontSize: 10.5, color: PALETTE.textMuted, marginTop: 2 },
  catPill: { backgroundColor: PALETTE.goldTint, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  catPillTxt: { fontSize: 10, fontWeight: '800', color: PALETTE.goldText },

  statusBadge: { borderRadius: 99, paddingHorizontal: 9, paddingVertical: 4 },
  statusBadgeTxt: { fontSize: 10.5, fontWeight: '800' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  statusRowLabel: { flex: 1, fontSize: 12.5, fontWeight: '700', color: PALETTE.navyMuted },
  statusChip: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  statusChipTxt: { fontSize: 10.5, fontWeight: '800' },
  statusFooterBanner: {
    marginTop: 10,
    backgroundColor: '#ECFDF3',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  statusFooterCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: PALETTE.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusFooterTxt: { fontSize: 12, fontWeight: '800', color: PALETTE.navy },

  securityBanner: {
    marginTop: 16,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F1E3BD',
    flexDirection: 'row',
    alignItems: 'center',
  },
  securityTitle: { fontSize: 15, fontWeight: '900', color: PALETTE.navy },
  securitySub: { fontSize: 11.5, fontWeight: '600', color: PALETTE.navyMuted, marginTop: 2 },
  securityBtn: {
    borderRadius: 99,
    borderWidth: 1.5,
    borderColor: PALETTE.gold,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
  },
  securityBtnTxt: { fontSize: 11.5, fontWeight: '800', color: PALETTE.navy },

  bottomNavFloat: {
    position: 'absolute',
    left: 14,
    right: 14,
    height: 64,
    borderRadius: 20,
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: PALETTE.border,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#142346',
    shadowOpacity: 0.14,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  bottomNavItem: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center', position: 'relative' },
  bottomNavTxt: { fontSize: 10.5, fontWeight: '700', color: PALETTE.navy, marginTop: 3 },
  bottomNavUnderline: {
    position: 'absolute',
    bottom: 4,
    width: 38,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: PALETTE.gold,
  },

  tabHeading: { fontSize: 18, fontWeight: '900', color: PALETTE.navy, marginBottom: 10 },
  listCard: {
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: PALETTE.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  listCardTitle: { fontSize: 13.5, fontWeight: '800', color: PALETTE.navy },
  listCardSub: { fontSize: 11.5, color: PALETTE.textMuted, marginTop: 2 },
  smallActionBtn: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7 },
  smallActionTxt: { fontSize: 11.5, fontWeight: '800' },
  chipBtn: { backgroundColor: PALETTE.surfaceSoft, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  chipBtnTxt: { fontSize: 11, fontWeight: '800', color: PALETTE.navy },
  modalInput: {
    backgroundColor: PALETTE.surfaceSoft,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PALETTE.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: PALETTE.navy,
  },
  goldPrimaryBtn: {
    backgroundColor: PALETTE.goldDark,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  goldPrimaryBtnTxt: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  kvRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 7 },
  kvKey: { fontSize: 12.5, fontWeight: '700', color: PALETTE.navyMuted },
  kvVal: { fontSize: 13, fontWeight: '900', color: PALETTE.navy },
  actionRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: PALETTE.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  actionRowTxt: { flex: 1, fontSize: 13.5, fontWeight: '700', color: PALETTE.navy },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.border,
    backgroundColor: PALETTE.surface,
  },
  modalHeaderTitle: { fontSize: 16.5, fontWeight: '900', color: PALETTE.navy },
  modalCloseBtn: { padding: 6, borderRadius: 10, backgroundColor: PALETTE.surfaceSoft },
});
