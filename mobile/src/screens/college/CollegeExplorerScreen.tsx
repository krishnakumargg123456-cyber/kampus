import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Alert,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Bell,
  Bookmark,
  Compass,
  GitCompare,
  GraduationCap,
  Search,
  SlidersHorizontal,
  Sparkles,
  User,
  X,
  RotateCcw,
  ShieldCheck,
  Plus,
  ListChecks,
  WifiOff,
  ChevronLeft,
  ChevronRight,
  Award,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { BorderRadius, Shadows } from '../../theme/tokens';
import { notificationsApi } from '../../services/notificationsApi';
import {
  collegeExplorerApi,
  type ExplorerBootstrapData,
  type SearchCollegesParams,
} from '../../services/collegeExplorerApi';
import { CollegeCard } from './CollegeCard';
import { CollegeDetailModal } from './CollegeDetailModal';
import {
  AdmissionPlannerAndSavedView,
  AiRecommenderAndEligibilityView,
  CollegeCompareView,
  ExamsScholarshipsCareerView,
} from './CollegeExplorerSubViews';
import type { CollegeRecord, ReviewCategory } from '../../../../src/types/collegeExplorer';

type HubTab = 'discover' | 'search' | 'ai' | 'compare' | 'exams' | 'planner';

export const CollegeExplorerScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { user, token } = useAuth();
  const topPadding =
    Math.max(insets.top, Platform.OS === 'android' ? RNStatusBar.currentHeight || 28 : 44) + 8;

  const currentUserId = user?.userId || 'student_default';
  const currentUserName = user?.fullName || user?.email?.split('@')[0] || 'KAMPUS Student';
  const firstName = currentUserName.split(' ')[0];

  // Core data & lifecycle
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bootstrap, setBootstrap] = useState<ExplorerBootstrapData | null>(null);
  const [unreadNotifs, setUnreadNotifs] = useState(0);

  // Navigation & selections
  const [activeTab, setActiveTab] = useState<HubTab>('discover');
  const [selectedCollege, setSelectedCollege] = useState<CollegeRecord | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // Debounced search & paginated directory state
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filters, setFilters] = useState<SearchCollegesParams>({
    state: 'all',
    city: 'all',
    region: 'all',
    type: 'all',
    degree: 'all',
    stream: 'all',
    exam: 'all',
    maxFee: null,
    hostel: false,
    scholarship: false,
    sortBy: 'relevance',
    page: 1,
    limit: 6,
  });
  const [searchResults, setSearchResults] = useState<CollegeRecord[]>([]);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searchTotalPages, setSearchTotalPages] = useState(1);
  const [searching, setSearching] = useState(false);
  const [filterModalOpen, setFilterModalOpen] = useState(false);

  // Admin / Data curation modal
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [passkeyInput, setPasskeyInput] = useState('');
  const [newCollegeName, setNewCollegeName] = useState('');
  const [newCollegeCity, setNewCollegeCity] = useState('');
  const [newCollegeState, setNewCollegeState] = useState('');
  const [newCollegeCategory, setNewCollegeCategory] = useState<any>('Engineering College');
  const [newCollegeWebsite, setNewCollegeWebsite] = useState('https://');

  const debounceRef = useRef<any>(null);

  const loadWorkspace = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        setLoadError(null);

        const [bootData, notifCount] = await Promise.all([
          collegeExplorerApi.bootstrap(token, currentUserId),
          notificationsApi.getUnreadCount(token, currentUserId).catch(() => 0),
        ]);

        setBootstrap(bootData);
        setUnreadNotifs(notifCount);
        setSearchResults(bootData.colleges.slice(0, 6));
        setSearchTotal(bootData.colleges.length);
        setSearchTotalPages(Math.max(1, Math.ceil(bootData.colleges.length / 6)));
        setCompareIds((prev) =>
          prev.length > 0 ? prev : bootData.colleges.slice(0, 2).map((c) => c.id)
        );
      } catch (err: any) {
        setLoadError(err?.message || 'Unable to connect to College Explorer backend.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, currentUserId]
  );

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Debounce search text cleanly (300ms)
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [searchInput]);

  // Server-side filtered & paginated search execution
  const executeSearch = useCallback(
    async (overrideParams?: Partial<SearchCollegesParams>) => {
      if (!bootstrap) return;
      const merged: SearchCollegesParams = {
        ...filters,
        ...overrideParams,
        q: debouncedQuery,
      };
      setSearching(true);
      try {
        const res = await collegeExplorerApi.searchColleges(merged, token, currentUserId);
        setSearchResults(res.colleges);
        setSearchTotal(res.total);
        setSearchTotalPages(res.totalPages);
      } catch {
        // Offline client fallback filtering over cached snapshot
        const qLow = (merged.q || '').toLowerCase();
        const fallback = bootstrap.colleges.filter((c) => {
          if (qLow) {
            const hay = `${c.name} ${c.city} ${c.state} ${c.primaryCategory} ${c.courses.map((cr) => cr.name).join(' ')}`.toLowerCase();
            if (!hay.includes(qLow)) return false;
          }
          if (merged.state && merged.state !== 'all' && c.state !== merged.state) return false;
          if (merged.type && merged.type !== 'all' && c.primaryCategory !== merged.type && !c.collegeTypes.includes(merged.type as any)) return false;
          if (merged.hostel && !c.facilities.hostel) return false;
          if (merged.scholarship && !c.scholarshipAvailable) return false;
          return true;
        });
        const page = merged.page || 1;
        const limit = merged.limit || 6;
        setSearchTotal(fallback.length);
        setSearchTotalPages(Math.max(1, Math.ceil(fallback.length / limit)));
        setSearchResults(fallback.slice((page - 1) * limit, page * limit));
      } finally {
        setSearching(false);
      }
    },
    [bootstrap, filters, debouncedQuery, token, currentUserId]
  );

  useEffect(() => {
    if (activeTab === 'search' || debouncedQuery.length > 0) {
      executeSearch();
    }
  }, [activeTab, debouncedQuery, filters, executeSearch]);

  // Filter dropdown options derived dynamically from loaded colleges
  const filterOptions = useMemo(() => {
    const cols = bootstrap?.colleges || [];
    return {
      states: Array.from(new Set(cols.map((c) => c.state))).sort(),
      cities: Array.from(
        new Set(
          cols
            .filter((c) => !filters.state || filters.state === 'all' || c.state === filters.state)
            .map((c) => c.city)
        )
      ).sort(),
      types: Array.from(new Set(cols.flatMap((c) => c.collegeTypes))).sort(),
      exams: Array.from(new Set(cols.flatMap((c) => c.entranceExams))).sort(),
    };
  }, [bootstrap?.colleges, filters.state]);

  const savedIds = useMemo(
    () => (bootstrap?.savedColleges || []).map((s) => s.collegeId),
    [bootstrap?.savedColleges]
  );

  // Interaction handlers
  const handleOpenCollege = (college: CollegeRecord) => {
    setSelectedCollege(college);
    collegeExplorerApi
      .markViewed(college.id, token, currentUserId)
      .then((recentIds) => {
        if (recentIds.length > 0) {
          setBootstrap((prev) => (prev ? { ...prev, recentlyViewedIds: recentIds } : prev));
        }
      })
      .catch(() => {});
  };

  const handleToggleSave = async (collegeId: string) => {
    const isSaved = savedIds.includes(collegeId);
    try {
      const updated = await collegeExplorerApi.toggleSaveCollege(
        { collegeId, action: isSaved ? 'remove' : 'save', collectionName: 'Target Colleges' },
        token,
        currentUserId
      );
      setBootstrap((prev) => (prev ? { ...prev, savedColleges: updated } : prev));
    } catch (err: any) {
      Alert.alert('Save Error', err.message || 'Unable to update shortlist.');
    }
  };

  const handleToggleCompare = (collegeId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(collegeId)) return prev.filter((id) => id !== collegeId);
      if (prev.length >= 4) {
        Alert.alert('Compare Limit', 'You can compare up to 4 colleges side by side.');
        return prev;
      }
      return [...prev, collegeId];
    });
  };

  const handleAddToPlanner = async (college: CollegeRecord) => {
    try {
      const entry = await collegeExplorerApi.addAdmissionPlan(
        {
          collegeId: college.id,
          courseName: college.courses[0]?.name || 'General Admission',
          status: 'Interested',
          deadlineISO: college.nextDeadlineISO,
        },
        token,
        currentUserId
      );
      setBootstrap((prev) => {
        if (!prev) return prev;
        const exists = prev.admissions.some((a) => a.id === entry.id);
        return {
          ...prev,
          admissions: exists ? prev.admissions : [entry, ...prev.admissions],
        };
      });
      Alert.alert('Added to Planner', `${college.shortName} is now tracked in your Admission Planner.`);
    } catch (err: any) {
      Alert.alert('Planner Error', err.message || 'Could not add college to planner.');
    }
  };

  const applyQuickDiscoveryFilter = (preset: Partial<SearchCollegesParams>) => {
    setFilters((prev) => ({ ...prev, ...preset, page: 1 }));
    setActiveTab('search');
  };

  const resetAllFilters = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setFilters({
      state: 'all',
      city: 'all',
      region: 'all',
      type: 'all',
      degree: 'all',
      stream: 'all',
      exam: 'all',
      maxFee: null,
      hostel: false,
      scholarship: false,
      sortBy: 'relevance',
      page: 1,
      limit: 6,
    });
  };

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: keyof SearchCollegesParams; label: string }> = [];
    if (filters.state && filters.state !== 'all') chips.push({ key: 'state', label: `State: ${filters.state}` });
    if (filters.city && filters.city !== 'all') chips.push({ key: 'city', label: `City: ${filters.city}` });
    if (filters.type && filters.type !== 'all') chips.push({ key: 'type', label: filters.type });
    if (filters.exam && filters.exam !== 'all') chips.push({ key: 'exam', label: `Exam: ${filters.exam}` });
    if (filters.maxFee) chips.push({ key: 'maxFee', label: `<= ₹${(filters.maxFee / 1000).toFixed(0)}k/yr` });
    if (filters.hostel) chips.push({ key: 'hostel', label: 'Hostel Available' });
    if (filters.scholarship) chips.push({ key: 'scholarship', label: 'Scholarships' });
    return chips;
  }, [filters]);

  const handleRoleSwitch = async (revert = false) => {
    try {
      const roleInfo = await collegeExplorerApi.switchRoleSession(
        revert ? undefined : passkeyInput.trim(),
        revert,
        token,
        currentUserId
      );
      setBootstrap((prev) => (prev ? { ...prev, roleInfo } : prev));
      setPasskeyInput('');
      Alert.alert('Role Updated', revert ? 'Returned to Student mode.' : `Active Role: ${roleInfo.role}`);
    } catch (err: any) {
      Alert.alert('Access Denied', err.message || 'Invalid passkey.');
    }
  };

  const handleAdminAddCollege = async () => {
    if (!newCollegeName.trim() || !newCollegeCity.trim() || !newCollegeState.trim()) {
      Alert.alert('Required', 'Please fill Institution Name, City, and State.');
      return;
    }
    try {
      const created = await collegeExplorerApi.adminAddCollege(
        {
          name: newCollegeName.trim(),
          city: newCollegeCity.trim(),
          state: newCollegeState.trim(),
          primaryCategory: newCollegeCategory,
          officialWebsite: newCollegeWebsite.trim(),
          scholarshipAvailable: true,
          hostelAvailable: true,
        },
        token,
        currentUserId
      );
      setBootstrap((prev) =>
        prev ? { ...prev, colleges: [created, ...prev.colleges] } : prev
      );
      setNewCollegeName('');
      setNewCollegeCity('');
      setNewCollegeState('');
      Alert.alert('Published', `${created.name} added cleanly to directory.`);
    } catch (err: any) {
      Alert.alert('Admin Permission Error', err.message || 'Could not create record.');
    }
  };

  const colleges = bootstrap?.colleges || [];
  const featuredColleges = colleges.filter((c) => c.featured);
  const govtColleges = colleges.filter((c) =>
    c.collegeTypes.some((t) =>
      ['Government College', 'Central University', 'State University', 'Public University'].includes(t)
    )
  );
  const recentlyViewed = (bootstrap?.recentlyViewedIds || [])
    .map((id) => colleges.find((c) => c.id === id))
    .filter(Boolean) as CollegeRecord[];

  const isPrivileged =
    bootstrap?.roleInfo.role === 'Platform Admin' ||
    bootstrap?.roleInfo.role === 'Education Data Editor';

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Safe Area Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: topPadding,
            backgroundColor: colors.surface,
            borderBottomColor: colors.borderLight,
          },
        ]}
      >
        <View style={styles.headerTopRow}>
          <TouchableOpacity onPress={() => navigation?.goBack()} style={styles.backIcon}>
            <ArrowLeft size={21} color={colors.text} />
          </TouchableOpacity>
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>College Explorer</Text>
            <Text style={[styles.headerSub, { color: colors.textMuted }]} numberOfLines={1}>
              Hi {firstName} · Curated Indian Higher-Ed Discovery
            </Text>
          </View>

          <TouchableOpacity
            onPress={() => setActiveTab('compare')}
            style={[styles.headerIconBtn, { backgroundColor: colors.surfaceElevated }]}
          >
            <GitCompare size={17} color={colors.primary} />
            {compareIds.length > 0 && (
              <View style={[styles.countDot, { backgroundColor: colors.primary }]}>
                <Text style={styles.countDotTxt}>{compareIds.length}</Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => navigation?.navigate('Notifications')}
            style={[styles.headerIconBtn, { backgroundColor: colors.surfaceElevated, marginLeft: 6 }]}
          >
            <Bell size={17} color={colors.text} />
            {unreadNotifs > 0 && (
              <View style={[styles.countDot, { backgroundColor: colors.error }]}>
                <Text style={styles.countDotTxt}>{unreadNotifs > 9 ? '9+' : unreadNotifs}</Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setAdminModalOpen(true)}
            style={[styles.headerIconBtn, { backgroundColor: colors.surfaceElevated, marginLeft: 6 }]}
          >
            <ShieldCheck size={17} color={isPrivileged ? colors.success : colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Main Debounced Search Bar */}
        <View style={[styles.searchRow, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
          <Search size={17} color={colors.textMuted} />
          <TextInput
            placeholder="Find your perfect college, course or university..."
            placeholderTextColor={colors.textMuted}
            value={searchInput}
            onChangeText={(txt) => {
              setSearchInput(txt);
              if (txt.trim().length > 0 && activeTab !== 'search') {
                setActiveTab('search');
              }
            }}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {searchInput.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setSearchInput('');
                setDebouncedQuery('');
              }}
              style={{ marginRight: 6 }}
            >
              <X size={16} color={colors.textMuted} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => setFilterModalOpen(true)}
            style={[styles.filterTrigger, { backgroundColor: colors.primary }]}
          >
            <SlidersHorizontal size={14} color="#fff" />
          </TouchableOpacity>
        </View>

        {/* Hub Navigation Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabScroll}>
          {[
            { id: 'discover', label: 'Discover', icon: Compass },
            { id: 'search', label: `Search (${searchTotal || colleges.length})`, icon: Search },
            { id: 'ai', label: 'AI & Eligibility', icon: Sparkles },
            { id: 'compare', label: `Compare (${compareIds.length})`, icon: GitCompare },
            { id: 'exams', label: 'Exams & Aid', icon: Award },
            { id: 'planner', label: `Planner (${bootstrap?.admissions.length || 0})`, icon: ListChecks },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                onPress={() => setActiveTab(tab.id as HubTab)}
                style={[
                  styles.tabBtn,
                  active && { borderBottomColor: colors.primary, borderBottomWidth: 2.5 },
                ]}
              >
                <Icon size={14} color={active ? colors.primary : colors.textMuted} />
                <Text
                  style={[
                    styles.tabTxt,
                    { color: active ? colors.primary : colors.textMuted, fontWeight: active ? '800' : '600' },
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Offline Cache Warning Banner */}
      {bootstrap?.isOfflineCache && (
        <View style={[styles.offlineBanner, { backgroundColor: isDark ? '#451a03' : '#fffbeb', borderColor: colors.warning }]}>
          <WifiOff size={14} color={colors.warning} />
          <Text style={[styles.offlineText, { color: isDark ? '#fde68a' : '#92400e' }]}>
            Offline cached snapshot loaded — confirm current admission dates online.
          </Text>
        </View>
      )}

      {/* Main Content */}
      {loading ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.stateText, { color: colors.textMuted }]}>
            Loading verified colleges, courses & entrance directory...
          </Text>
        </View>
      ) : loadError && !bootstrap ? (
        <View style={styles.centerState}>
          <Text style={[styles.panelTitle, { color: colors.text }]}>Connection Interrupted</Text>
          <Text style={[styles.stateText, { color: colors.textMuted }]}>{loadError}</Text>
          <TouchableOpacity
            onPress={() => loadWorkspace()}
            style={[styles.retryBtn, { backgroundColor: colors.primary }]}
          >
            <RotateCcw size={15} color="#fff" />
            <Text style={{ color: '#fff', fontWeight: '700' }}>Retry Connection</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.bodyScroll}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => loadWorkspace(true)} tintColor={colors.primary} />
          }
        >
          {/* TAB 1: DISCOVER DASHBOARD */}
          {activeTab === 'discover' && (
            <View>
              {/* Popular & Recent Searches */}
              {((bootstrap?.popularSearches?.length || 0) > 0 || (bootstrap?.recentSearches?.length || 0) > 0) && (
                <View style={{ marginBottom: 14 }}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.sectionHeader, { color: colors.text }]}>Trending Searches</Text>
                    {(bootstrap?.recentSearches?.length || 0) > 0 && (
                      <TouchableOpacity
                        onPress={async () => {
                          await collegeExplorerApi.clearSearchHistory(token, currentUserId);
                          setBootstrap((prev) => (prev ? { ...prev, recentSearches: [] } : prev));
                        }}
                      >
                        <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>Clear History</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 6 }}>
                    {[...(bootstrap?.recentSearches || []), ...(bootstrap?.popularSearches || [])]
                      .filter((v, i, arr) => arr.indexOf(v) === i)
                      .slice(0, 8)
                      .map((term) => (
                        <TouchableOpacity
                          key={term}
                          onPress={() => {
                            setSearchInput(term);
                            setDebouncedQuery(term);
                            setActiveTab('search');
                          }}
                          style={[styles.quickChip, { backgroundColor: colors.surface, borderColor: colors.border }]}
                        >
                          <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '600' }}>{term}</Text>
                        </TouchableOpacity>
                      ))}
                  </ScrollView>
                </View>
              )}

              {/* Quick Stream & Institution Category Grid */}
              <Text style={[styles.sectionHeader, { color: colors.text, marginBottom: 8 }]}>
                Browse by Category
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 16 }}>
                {[
                  { label: 'Engineering', preset: { type: 'Engineering College' } },
                  { label: 'Medical & MBBS', preset: { type: 'Medical College' } },
                  { label: 'Management & MBA', preset: { type: 'Management College' } },
                  { label: 'Law (NLUs)', preset: { type: 'Law College' } },
                  { label: 'Commerce & Arts', preset: { type: 'Commerce College' } },
                  { label: 'Govt Colleges', preset: { type: 'Government College' } },
                  { label: 'Hostel Facilities', preset: { hostel: true } },
                  { label: 'Scholarships', preset: { scholarship: true } },
                ].map((cat) => (
                  <TouchableOpacity
                    key={cat.label}
                    onPress={() => applyQuickDiscoveryFilter(cat.preset)}
                    style={[styles.catPill, { backgroundColor: colors.primaryLight, borderColor: colors.primary + '30' }]}
                  >
                    <GraduationCap size={13} color={colors.primary} />
                    <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>{cat.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* AI Personalized CTA */}
              <TouchableOpacity
                onPress={() => setActiveTab('ai')}
                style={[styles.aiBanner, { backgroundColor: colors.primary }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.aiBannerTitle}>AI College Recommender & Eligibility</Text>
                  <Text style={styles.aiBannerSub}>
                    Match budget, preferred states, and exam targets honestly against official institution records.
                  </Text>
                </View>
                <Sparkles size={26} color="#fbbf24" />
              </TouchableOpacity>

              {/* Top Featured Colleges */}
              {featuredColleges.length > 0 && (
                <View style={{ marginTop: 16 }}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.sectionHeader, { color: colors.text }]}>
                      Top Verified Colleges ({featuredColleges.length})
                    </Text>
                    <TouchableOpacity onPress={() => setActiveTab('search')}>
                      <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>See All →</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={{ marginTop: 10 }}>
                    {featuredColleges.map((col) => (
                      <CollegeCard
                        key={col.id}
                        college={col}
                        isSaved={savedIds.includes(col.id)}
                        isCompared={compareIds.includes(col.id)}
                        onPressDetails={() => handleOpenCollege(col)}
                        onToggleSave={() => handleToggleSave(col.id)}
                        onToggleCompare={() => handleToggleCompare(col.id)}
                      />
                    ))}
                  </View>
                </View>
              )}

              {/* Government & Central Institutions */}
              {govtColleges.length > 0 && (
                <View style={{ marginTop: 8 }}>
                  <Text style={[styles.sectionHeader, { color: colors.text, marginBottom: 10 }]}>
                    Central, State & Public Institutions
                  </Text>
                  {govtColleges.slice(0, 3).map((col) => (
                    <CollegeCard
                      key={col.id}
                      college={col}
                      isSaved={savedIds.includes(col.id)}
                      isCompared={compareIds.includes(col.id)}
                      onPressDetails={() => handleOpenCollege(col)}
                      onToggleSave={() => handleToggleSave(col.id)}
                      onToggleCompare={() => handleToggleCompare(col.id)}
                    />
                  ))}
                </View>
              )}

              {/* Recently Viewed */}
              {recentlyViewed.length > 0 && (
                <View style={{ marginTop: 10 }}>
                  <Text style={[styles.sectionHeader, { color: colors.text, marginBottom: 8 }]}>
                    Recently Viewed Institutions
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                    {recentlyViewed.map((c) => (
                      <TouchableOpacity
                        key={c.id}
                        onPress={() => handleOpenCollege(c)}
                        style={[styles.recentMiniCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                      >
                        <Text style={{ color: colors.text, fontWeight: '800', fontSize: 13 }} numberOfLines={1}>
                          {c.shortName}
                        </Text>
                        <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }} numberOfLines={1}>
                          {c.city}, {c.state}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}

              {/* Admission Updates Feed */}
              {(bootstrap?.admissionUpdates?.length || 0) > 0 && (
                <View style={{ marginTop: 16 }}>
                  <Text style={[styles.sectionHeader, { color: colors.text, marginBottom: 8 }]}>
                    Counselling & Admission Advisories
                  </Text>
                  {bootstrap?.admissionUpdates.map((upd) => (
                    <View
                      key={upd.id}
                      style={[styles.updateCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                    >
                      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{upd.title}</Text>
                      <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '600', marginTop: 2 }}>
                        {upd.collegeName}
                      </Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4, lineHeight: 17 }}>
                        {upd.summary}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}

          {/* TAB 2: PAGINATED BACKEND SEARCH & ADVANCED FILTER */}
          {activeTab === 'search' && (
            <View>
              <View style={styles.rowBetween}>
                <Text style={[styles.sectionHeader, { color: colors.text }]}>
                  Showing {searchResults.length} of {searchTotal} Institutions
                </Text>
                <TouchableOpacity onPress={resetAllFilters}>
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Reset Filters</Text>
                </TouchableOpacity>
              </View>

              {/* Active Filter Indicators */}
              {activeFilterChips.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 8 }}>
                  {activeFilterChips.map((chip) => (
                    <TouchableOpacity
                      key={chip.key}
                      onPress={() =>
                        setFilters((prev) => ({
                          ...prev,
                          [chip.key]: typeof prev[chip.key] === 'boolean' ? false : chip.key === 'maxFee' ? null : 'all',
                          page: 1,
                        }))
                      }
                      style={[styles.activeFilterPill, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]}
                    >
                      <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>{chip.label}</Text>
                      <X size={12} color={colors.primary} />
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              {searching ? (
                <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                  <ActivityIndicator size="large" color={colors.primary} />
                  <Text style={[styles.stateText, { color: colors.textMuted }]}>Filtering colleges...</Text>
                </View>
              ) : searchResults.length === 0 ? (
                <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                  <Search size={42} color={colors.textMuted} />
                  <Text style={[styles.panelTitle, { color: colors.text, marginTop: 10 }]}>No Matching Colleges Found</Text>
                  <Text style={[styles.stateText, { color: colors.textMuted }]}>
                    Try loosening your budget ceiling, state, or course filters.
                  </Text>
                </View>
              ) : (
                <View style={{ marginTop: 12 }}>
                  {searchResults.map((col) => (
                    <CollegeCard
                      key={col.id}
                      college={col}
                      isSaved={savedIds.includes(col.id)}
                      isCompared={compareIds.includes(col.id)}
                      onPressDetails={() => handleOpenCollege(col)}
                      onToggleSave={() => handleToggleSave(col.id)}
                      onToggleCompare={() => handleToggleCompare(col.id)}
                    />
                  ))}

                  {/* Pagination Bar */}
                  {searchTotalPages > 1 && (
                    <View style={styles.paginationBar}>
                      <TouchableOpacity
                        disabled={(filters.page || 1) <= 1}
                        onPress={() => setFilters((p) => ({ ...p, page: Math.max(1, (p.page || 1) - 1) }))}
                        style={[styles.pageBtn, { borderColor: colors.border, opacity: (filters.page || 1) <= 1 ? 0.4 : 1 }]}
                      >
                        <ChevronLeft size={16} color={colors.text} />
                        <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Prev</Text>
                      </TouchableOpacity>

                      <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '700' }}>
                        Page {filters.page || 1} of {searchTotalPages}
                      </Text>

                      <TouchableOpacity
                        disabled={(filters.page || 1) >= searchTotalPages}
                        onPress={() =>
                          setFilters((p) => ({ ...p, page: Math.min(searchTotalPages, (p.page || 1) + 1) }))
                        }
                        style={[styles.pageBtn, { borderColor: colors.border, opacity: (filters.page || 1) >= searchTotalPages ? 0.4 : 1 }]}
                      >
                        <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Next</Text>
                        <ChevronRight size={16} color={colors.text} />
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )}
            </View>
          )}

          {/* TAB 3: AI RECOMMENDER & ELIGIBILITY CHECKER */}
          {activeTab === 'ai' && (
            <AiRecommenderAndEligibilityView
              colleges={colleges}
              savedIds={savedIds}
              compareIds={compareIds}
              initialPreferences={bootstrap?.preferences || null}
              token={token}
              userId={currentUserId}
              onOpenCollege={handleOpenCollege}
              onToggleSave={handleToggleSave}
              onToggleCompare={handleToggleCompare}
              onPreferencesSaved={(prefs) =>
                setBootstrap((prev) => (prev ? { ...prev, preferences: prefs } : prev))
              }
            />
          )}

          {/* TAB 4: SIDE-BY-SIDE COMPARISON */}
          {activeTab === 'compare' && (
            <CollegeCompareView
              allColleges={colleges}
              compareIds={compareIds}
              token={token}
              userId={currentUserId}
              onRemoveCompare={(id) => setCompareIds((p) => p.filter((x) => x !== id))}
              onAddCompare={handleToggleCompare}
              onClearCompare={() => setCompareIds([])}
              onOpenCollege={handleOpenCollege}
            />
          )}

          {/* TAB 5: EXAMS, SCHOLARSHIPS & CAREER GUIDANCE */}
          {activeTab === 'exams' && (
            <ExamsScholarshipsCareerView
              exams={bootstrap?.exams || []}
              scholarships={bootstrap?.scholarships || []}
              scholarshipStatuses={bootstrap?.scholarshipStatuses || []}
              careerGuides={bootstrap?.careerGuides || []}
              token={token}
              userId={currentUserId}
              onUpdateScholarshipStatuses={(statuses) =>
                setBootstrap((prev) => (prev ? { ...prev, scholarshipStatuses: statuses } : prev))
              }
            />
          )}

          {/* TAB 6: ADMISSION PLANNER & SAVED SHORTLISTS */}
          {activeTab === 'planner' && (
            <AdmissionPlannerAndSavedView
              colleges={colleges}
              admissions={bootstrap?.admissions || []}
              savedColleges={bootstrap?.savedColleges || []}
              collections={bootstrap?.collections || []}
              token={token}
              userId={currentUserId}
              onAdmissionsChange={(list) =>
                setBootstrap((prev) => (prev ? { ...prev, admissions: list } : prev))
              }
              onSavedChange={(list) =>
                setBootstrap((prev) => (prev ? { ...prev, savedColleges: list } : prev))
              }
              onCollectionsChange={(list) =>
                setBootstrap((prev) => (prev ? { ...prev, collections: list } : prev))
              }
              onOpenCollege={handleOpenCollege}
              onToggleCompare={handleToggleCompare}
            />
          )}
        </ScrollView>
      )}

      {/* ADVANCED FILTER MODAL */}
      <Modal visible={filterModalOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.filterSheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.rowBetween, { marginBottom: 12 }]}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>Advanced Search Filters</Text>
              <TouchableOpacity onPress={() => setFilterModalOpen(false)}>
                <X size={20} color={colors.text} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={[styles.filterLbl, { color: colors.textSecondary }]}>State</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
                {['all', ...filterOptions.states].map((st) => (
                  <TouchableOpacity
                    key={st}
                    onPress={() => setFilters((p) => ({ ...p, state: st, city: 'all', page: 1 }))}
                    style={[styles.filterChip, { backgroundColor: filters.state === st ? colors.primary : colors.surfaceElevated }]}
                  >
                    <Text style={{ color: filters.state === st ? '#fff' : colors.textSecondary, fontSize: 12 }}>
                      {st === 'all' ? 'All States' : st}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={[styles.filterLbl, { color: colors.textSecondary, marginTop: 10 }]}>Institution Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
                {['all', ...filterOptions.types].map((t) => (
                  <TouchableOpacity
                    key={t}
                    onPress={() => setFilters((p) => ({ ...p, type: t, page: 1 }))}
                    style={[styles.filterChip, { backgroundColor: filters.type === t ? colors.primary : colors.surfaceElevated }]}
                  >
                    <Text style={{ color: filters.type === t ? '#fff' : colors.textSecondary, fontSize: 12 }}>
                      {t === 'all' ? 'All Types' : t}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={[styles.filterLbl, { color: colors.textSecondary, marginTop: 10 }]}>Entrance Examination</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
                {['all', ...filterOptions.exams].map((ex) => (
                  <TouchableOpacity
                    key={ex}
                    onPress={() => setFilters((p) => ({ ...p, exam: ex, page: 1 }))}
                    style={[styles.filterChip, { backgroundColor: filters.exam === ex ? colors.primary : colors.surfaceElevated }]}
                  >
                    <Text style={{ color: filters.exam === ex ? '#fff' : colors.textSecondary, fontSize: 12 }}>
                      {ex === 'all' ? 'Any Exam' : ex}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={[styles.filterLbl, { color: colors.textSecondary, marginTop: 10 }]}>Max Annual Fee Ceiling</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 6 }}>
                {[
                  { label: 'Any Fee', val: null },
                  { label: '<= ₹50k', val: 50000 },
                  { label: '<= ₹1.5L', val: 150000 },
                  { label: '<= ₹3L', val: 300000 },
                  { label: '<= ₹6L', val: 600000 },
                ].map((opt) => (
                  <TouchableOpacity
                    key={opt.label}
                    onPress={() => setFilters((p) => ({ ...p, maxFee: opt.val, page: 1 }))}
                    style={[styles.filterChip, { backgroundColor: filters.maxFee === opt.val ? colors.primary : colors.surfaceElevated }]}
                  >
                    <Text style={{ color: filters.maxFee === opt.val ? '#fff' : colors.textSecondary, fontSize: 12 }}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.filterLbl, { color: colors.textSecondary, marginTop: 10 }]}>Sort Order</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 6 }}>
                {[
                  { id: 'relevance', lbl: 'Relevance' },
                  { id: 'nirf', lbl: 'NIRF Rank' },
                  { id: 'fees-asc', lbl: 'Fees: Low to High' },
                  { id: 'name-asc', lbl: 'Name (A–Z)' },
                ].map((s) => (
                  <TouchableOpacity
                    key={s.id}
                    onPress={() => setFilters((p) => ({ ...p, sortBy: s.id as any, page: 1 }))}
                    style={[styles.filterChip, { backgroundColor: filters.sortBy === s.id ? colors.primary : colors.surfaceElevated }]}
                  >
                    <Text style={{ color: filters.sortBy === s.id ? '#fff' : colors.textSecondary, fontSize: 12 }}>
                      {s.lbl}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <TouchableOpacity
                  onPress={() => setFilters((p) => ({ ...p, hostel: !p.hostel, page: 1 }))}
                  style={[styles.filterChip, { backgroundColor: filters.hostel ? colors.primary : colors.surfaceElevated }]}
                >
                  <Text style={{ color: filters.hostel ? '#fff' : colors.textSecondary, fontSize: 12 }}>Hostel Available</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setFilters((p) => ({ ...p, scholarship: !p.scholarship, page: 1 }))}
                  style={[styles.filterChip, { backgroundColor: filters.scholarship ? colors.primary : colors.surfaceElevated }]}
                >
                  <Text style={{ color: filters.scholarship ? '#fff' : colors.textSecondary, fontSize: 12 }}>Scholarships</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <TouchableOpacity
                onPress={() => {
                  resetAllFilters();
                  setFilterModalOpen(false);
                }}
                style={[styles.modalBtnSec, { borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700' }}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setFilterModalOpen(false);
                  setActiveTab('search');
                }}
                style={[styles.modalBtnPrim, { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: '#fff', fontWeight: '700' }}>Apply Filters</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* COLLEGE DATA CURATION & ROLE SESSION MODAL */}
      <Modal visible={adminModalOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.filterSheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.rowBetween, { marginBottom: 12 }]}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>
                Explorer Data Governance ({bootstrap?.roleInfo.role || 'Student'})
              </Text>
              <TouchableOpacity onPress={() => setAdminModalOpen(false)}>
                <X size={20} color={colors.text} />
              </TouchableOpacity>
            </View>

            {!isPrivileged ? (
              <View>
                <Text style={[styles.stateText, { color: colors.textSecondary, textAlign: 'left', marginBottom: 10 }]}>
                  Only authorized Platform Admins or Education Data Editors can add or verify college records. Enter passkey to elevate session:
                </Text>
                <TextInput
                  placeholder="Enter Admin / Editor Passkey"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry
                  value={passkeyInput}
                  onChangeText={setPasskeyInput}
                  style={[styles.adminInput, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
                />
                <TouchableOpacity
                  onPress={() => handleRoleSwitch(false)}
                  style={[styles.modalBtnPrim, { backgroundColor: colors.primary, marginTop: 12 }]}
                >
                  <Text style={{ color: '#fff', fontWeight: '700' }}>Verify Role Session</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <ScrollView>
                <TouchableOpacity onPress={() => handleRoleSwitch(true)} style={{ marginBottom: 12 }}>
                  <Text style={{ color: colors.error, fontSize: 12, fontWeight: '700' }}>
                    Revert to Student Role
                  </Text>
                </TouchableOpacity>
                <Text style={[styles.filterLbl, { color: colors.text }]}>Publish Verified Institution Record</Text>
                <TextInput
                  placeholder="Official College / University Name"
                  placeholderTextColor={colors.textMuted}
                  value={newCollegeName}
                  onChangeText={setNewCollegeName}
                  style={[styles.adminInput, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    placeholder="City"
                    placeholderTextColor={colors.textMuted}
                    value={newCollegeCity}
                    onChangeText={setNewCollegeCity}
                    style={[styles.adminInput, { flex: 1, backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
                  />
                  <TextInput
                    placeholder="State"
                    placeholderTextColor={colors.textMuted}
                    value={newCollegeState}
                    onChangeText={setNewCollegeState}
                    style={[styles.adminInput, { flex: 1, backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
                  />
                </View>
                <TextInput
                  placeholder="Official Website (https://...)"
                  placeholderTextColor={colors.textMuted}
                  value={newCollegeWebsite}
                  onChangeText={setNewCollegeWebsite}
                  style={[styles.adminInput, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
                />
                <TouchableOpacity
                  onPress={handleAdminAddCollege}
                  style={[styles.modalBtnPrim, { backgroundColor: colors.primary, marginTop: 12 }]}
                >
                  <Text style={{ color: '#fff', fontWeight: '700' }}>+ Publish College Record</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* COMPLETE 12-SECTION COLLEGE PROFILE MODAL */}
      <CollegeDetailModal
        visible={Boolean(selectedCollege)}
        college={selectedCollege}
        reviews={bootstrap?.reviews || []}
        scholarships={bootstrap?.scholarships || []}
        currentUserId={currentUserId}
        currentUserName={currentUserName}
        isSaved={selectedCollege ? savedIds.includes(selectedCollege.id) : false}
        isCompared={selectedCollege ? compareIds.includes(selectedCollege.id) : false}
        onClose={() => setSelectedCollege(null)}
        onToggleSave={handleToggleSave}
        onToggleCompare={handleToggleCompare}
        onAddToPlanner={handleAddToPlanner}
        onSubmitReview={async (payload) => {
          const created = await collegeExplorerApi.submitReview(
            { ...payload, authorName: currentUserName },
            token,
            currentUserId
          );
          setBootstrap((prev) =>
            prev ? { ...prev, reviews: [created, ...prev.reviews] } : prev
          );
        }}
        onDeleteReview={async (reviewId) => {
          await collegeExplorerApi.deleteOwnReview(reviewId, token, currentUserId);
          setBootstrap((prev) =>
            prev ? { ...prev, reviews: prev.reviews.filter((r) => r.id !== reviewId) } : prev
          );
        }}
        onToggleHelpful={async (reviewId) => {
          const updated = await collegeExplorerApi.toggleHelpfulReview(
            reviewId,
            token,
            currentUserId
          );
          setBootstrap((prev) =>
            prev
              ? { ...prev, reviews: prev.reviews.map((r) => (r.id === reviewId ? updated : r)) }
              : prev
          );
        }}
        onReportReview={async (reviewId, reason) => {
          await collegeExplorerApi.reportReview(
            reviewId,
            reason,
            'Reported via mobile College Explorer',
            token,
            currentUserId
          );
          Alert.alert('Report Submitted', 'Our moderation team will review this post.');
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 14,
    borderBottomWidth: 1,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  backIcon: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  headerSub: {
    fontSize: 11,
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  countDot: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  countDotTxt: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '800',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingLeft: 10,
    paddingRight: 4,
    height: 42,
    marginBottom: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    marginLeft: 8,
  },
  filterTrigger: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabScroll: {
    gap: 6,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  tabTxt: {
    fontSize: 12,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  offlineText: {
    fontSize: 11,
    fontWeight: '600',
    flex: 1,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  stateText: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 19,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    marginTop: 14,
  },
  bodyScroll: {
    padding: 14,
    paddingBottom: 42,
  },
  sectionHeader: {
    fontSize: 15,
    fontWeight: '800',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  aiBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: BorderRadius.lg,
  },
  aiBannerTitle: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '800',
  },
  aiBannerSub: {
    color: '#dbeafe',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 3,
  },
  recentMiniCard: {
    width: 150,
    padding: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  updateCard: {
    padding: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: 8,
  },
  activeFilterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  paginationBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 16,
  },
  pageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  filterSheet: {
    maxHeight: '82%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: 18,
  },
  panelTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  filterLbl: {
    fontSize: 12,
    fontWeight: '700',
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: BorderRadius.full,
    marginRight: 6,
  },
  modalBtnSec: {
    flex: 1,
    height: 44,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnPrim: {
    flex: 2,
    height: 44,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminInput: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 13,
    marginTop: 8,
  },
});
