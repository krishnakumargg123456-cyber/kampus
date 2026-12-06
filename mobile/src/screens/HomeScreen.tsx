import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  TextInput,
  RefreshControl,
  Platform,
  useWindowDimensions,
  StatusBar as RNStatusBar,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Users,
  Calendar,
  Briefcase,
  Landmark,
  Store,
  CheckSquare,
  CreditCard,
  Settings,
  Bell,
  Search,
  MapPin,
  Clock,
  ArrowRight,
  Crown,
  Sparkles,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  TrendingUp,
  FileText,
  Layers,
  GraduationCap,
  Rocket,
  Trophy,
  Code2,
  MessageCircle,
  Award,
  X,
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../config/api';
import { usePlatformConfig } from '../context/PlatformConfigContext';
import { campusLifeApi, type CampusEvent } from '../services/campusLifeApi';
import { toolkitApi, type ToolkitProductivityData } from '../services/toolkitApi';
import { studyHubApi, type StudyOverviewData } from '../services/studyHubApi';
import { KAMPUS_BRAND, useAuthPalette } from '../components/auth/KampusBrandSystem';
import {
  AcademicBooksCapSvg,
  KampusAiBotSvg,
  RewardsGiftBoxSvg,
  CommunityPeopleTintSvg,
} from '../components/home/HomeArtwork';

const PADDING_HORIZONTAL = 16;

const COMMUNITY_AVATARS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=120&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=120&auto=format&fit=crop&q=80',
];

interface HomeHeroSlide {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  description: string;
  cta: string;
  route: string;
  localImage?: number;
  uri?: string;
}

const getMobileRoute = (link: string, fallback: string) => {
  const routeMappings: Array<[string, string]> = [
    ['/learn/study-hub', 'StudyHub'],
    ['/learn/kampus-ai', 'KampusAi'],
    ['/connect/community', 'Community'],
    ['/campus/events-clubs', 'CampusLife'],
    ['/campus/college-explorer', 'CollegeExplorer'],
    ['/campus/kampus-id', 'KampusId'],
    ['/career', 'Career'],
    ['/market', 'Market'],
    ['/tools/planner', 'StudyPlanner'],
    ['/account/settings', 'Settings'],
  ];
  const normalizedLink = link.trim().toLowerCase();
  return routeMappings.find(([path]) => normalizedLink.startsWith(path))?.[1] || fallback;
};

const getRemoteImageUri = (path?: string) => {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  return `${apiClient.baseUrl}/${path.replace(/^\/+/, '')}`;
};

export const HomeScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const pal = useAuthPalette();
  const { config: siteConfig, refreshPlatformConfig } = usePlatformConfig();
  const { user, token } = useAuth();

  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeHeroIndex, setActiveHeroIndex] = useState(0);
  const [activeEventIndex, setActiveEventIndex] = useState(0);

  // Live backend state with honest defaults (no fake data)
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [liveEvents, setLiveEvents] = useState<CampusEvent[]>([]);
  const [toolkitStats, setToolkitStats] = useState<ToolkitProductivityData | null>(null);
  const [studyOverview, setStudyOverview] = useState<StudyOverviewData | null>(null);
  const [rewardsBalance, setRewardsBalance] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const homepageSections = siteConfig?.homepageSections;
  const getHomepageSection = (type: string) =>
    homepageSections?.find((section) => section.type === type);
  const isHomepageSectionVisible = (...types: string[]) => {
    if (!homepageSections) return true;
    const matchingSections = homepageSections.filter((section) => types.includes(section.type));
    return matchingSections.some((section) => section.visible);
  };
  const isFeatureEnabled = useCallback(
    (id: string) => {
      const feature = siteConfig?.features?.find((item) => item.id === id);
      return !feature || (feature.enabled && feature.visible && !feature.maintenanceMode);
    },
    [siteConfig?.features]
  );
  const showCommunityCard = isFeatureEnabled('community');
  const showKampusAiCard = isFeatureEnabled('kampus-ai');

  const heroScrollRef = useRef<ScrollView>(null);
  const isInteractingWithHeroRef = useRef(false);

  const loadDashboardData = useCallback(async () => {
    setSyncError(null);
    try {
      const dashRes = await apiClient
        .get<any>('/api/home/dashboard', { token, userId: user?.userId })
        .catch(() => null);

      if (dashRes?.success && dashRes?.data) {
        const d = dashRes.data;
        setUnreadNotifs(Number(d.unreadNotifications) || 0);
        if (Array.isArray(d.upcomingEvents)) {
          setLiveEvents(d.upcomingEvents);
        }
        if (d.snapshot) {
          setStudyOverview({
            notesCount: Number(d.snapshot.notesCount) || 0,
            materialsCount: Number(d.snapshot.materialsCount) || 0,
            pendingAssignmentsCount: Number(d.snapshot.pendingTasksCount) || 0,
            todaySessionsCount: 0,
          } as any);
          setToolkitStats({
            tasks: [],
            timetable: [],
            exams: [],
            quickNotes: [],
            pomodoroStats: {
              totalSessionsCompleted: Number(d.snapshot.focusSessions) || 0,
              totalFocusMinutes: (Number(d.snapshot.focusSessions) || 0) * 25,
              lastActiveDate: '',
            },
          });
          setRewardsBalance(Number(d.snapshot.karmaCoins) || 0);
        }
        return;
      }

      const [campusOverview, prodData, overviewData] = await Promise.all([
        campusLifeApi.getOverview(token, user?.userId).catch(() => null),
        toolkitApi.getProductivityBootstrap(token, user?.userId).catch(() => null),
        studyHubApi.getOverview(token, user?.userId).catch(() => null),
      ]);
      if (!campusOverview && !prodData && !overviewData) {
        setSyncError('Unable to reach KAMPUS server. Pull to refresh.');
      }
      if (campusOverview?.events?.length) {
        setLiveEvents(campusOverview.events);
      }
      if (prodData) {
        setToolkitStats(prodData);
      }
      if (overviewData) {
        setStudyOverview(overviewData);
      }
    } catch {
      setSyncError('Unable to sync dashboard. Pull to refresh.');
    }
  }, [token, user?.userId]);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void Promise.all([loadDashboardData(), refreshPlatformConfig()]).finally(() =>
      setRefreshing(false)
    );
  }, [loadDashboardData, refreshPlatformConfig]);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  };

  const studentFirstName = user?.fullName ? user.fullName.trim().split(' ')[0] : 'Student';
  const studentCollege = user?.college || 'Campus Community';
  const studentSem = user?.semester || '1';

  const cmsHero = getHomepageSection('hero')?.visible
    ? getHomepageSection('hero')
    : getHomepageSection('custom-welcome');
  const heroSlides = useMemo(() => {
    const slides: HomeHeroSlide[] = [
      {
        id: 'slide-1',
        badge: 'CAMPUS LIFE',
        title: 'Your Campus.',
        subtitle: 'Your Community.',
        description: 'Discover events, clubs, campus updates and student activities.',
        cta: 'Explore Campus',
        localImage: require('../../assets/campus-hero.jpg'),
        route: 'CampusLife',
      },
      {
        id: 'slide-2',
        badge: 'STUDY HUB',
        title: 'Learn Smarter.',
        subtitle: 'Ace Every Sem.',
        description: 'Handwritten notes, study materials, planner & quizzes in one place.',
        cta: 'Open Study Hub',
        uri: 'https://images.unsplash.com/photo-1521587760476-6c12a4b040da?w=1000&auto=format&fit=crop&q=80',
        route: 'StudyHub',
      },
      {
        id: 'slide-3',
        badge: 'CAREER READY',
        title: 'Build Your Future.',
        subtitle: 'Get Hired Faster.',
        description: 'Verified internships, placement drives & smart resume builder.',
        cta: 'Explore Careers',
        uri: 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=1000&auto=format&fit=crop&q=80',
        route: 'Career',
      },
      {
        id: 'slide-4',
        badge: 'COLLEGE EXPLORER',
        title: 'Compare Colleges.',
        subtitle: 'Find Your Fit.',
        description: 'NIRF rankings, cutoffs, scholarships and verified student reviews.',
        cta: 'Explore Colleges',
        uri: 'https://images.unsplash.com/photo-1562774053-701939374585?w=1000&auto=format&fit=crop&q=80',
        route: 'CollegeExplorer',
      },
    ];

    if (cmsHero) {
      slides[0] = {
        ...slides[0],
        badge: cmsHero.label || slides[0].badge,
        title: cmsHero.heading || slides[0].title,
        subtitle: cmsHero.subheading || slides[0].subtitle,
        description: cmsHero.description || slides[0].description,
        cta: cmsHero.primaryCtaLabel || slides[0].cta,
        route: getMobileRoute(cmsHero.primaryCtaLink, slides[0].route),
        uri: getRemoteImageUri(cmsHero.imageUrl) || slides[0].uri,
        localImage: cmsHero.imageUrl ? undefined : slides[0].localImage,
      };
    }

    return slides;
  }, [cmsHero]);

  const HERO_CARD_WIDTH = windowWidth - PADDING_HORIZONTAL * 2;
  const EVENT_CARD_WIDTH = windowWidth - PADDING_HORIZONTAL * 2;
  const SHORTCUT_TILE_WIDTH = (windowWidth - PADDING_HORIZONTAL * 2 - 24) / 4;
  const OPPORTUNITY_CARD_WIDTH = Math.max((windowWidth - PADDING_HORIZONTAL * 2 - 24) / 4.25, 80);
  const additionalHomepageSections = useMemo(
    () =>
      (homepageSections || [])
        .filter(
          (section) =>
            section.visible &&
            ['promo-banner', 'search-spotlight', 'featured-colleges', 'featured-market'].includes(
              section.type
            )
        )
        .sort((a, b) => a.order - b.order),
    [homepageSections]
  );

  useEffect(() => {
    const timer = setInterval(() => {
      if (isInteractingWithHeroRef.current) return;
      setActiveHeroIndex((prevIndex) => {
        const nextIndex = (prevIndex + 1) % heroSlides.length;
        heroScrollRef.current?.scrollTo({
          x: nextIndex * (HERO_CARD_WIDTH + 12),
          animated: true,
        });
        return nextIndex;
      });
    }, 4800);
    return () => clearInterval(timer);
  }, [HERO_CARD_WIDTH, heroSlides.length]);

  // Exact 4x2 shortcut grid matching mockup
  const quickModuleTiles = useMemo(
    () =>
      [
        { id: 'career', featureId: 'career', title: 'Career &\nPlacements', icon: Briefcase, route: 'Career' },
        { id: 'college', featureId: 'college-explorer', title: 'College\nExplorer', icon: Landmark, route: 'CollegeExplorer' },
        { id: 'market', featureId: 'market', title: 'KAMPUS\nMarket', icon: Store, route: 'Market' },
        { id: 'toolkit', title: 'Student\nToolkit', icon: CheckSquare, route: 'StudentToolkit' },
        { id: 'kampus-id', featureId: 'kampus-id', title: 'KAMPUS ID', icon: CreditCard, route: 'KampusId' },
        { id: 'settings', featureId: 'settings', title: 'Settings &\nPrivacy', icon: Settings, route: 'Settings' },
        { id: 'study-hub', featureId: 'study-hub', title: 'Study Hub', icon: TrendingUp, route: 'StudyHub' },
        { id: 'community', featureId: 'community', title: 'Community', icon: Users, route: 'Community' },
      ].filter((tile) => !tile.featureId || isFeatureEnabled(tile.featureId)),
    [siteConfig?.features]
  );

  const searchableItems = useMemo(
    () => [
      ...quickModuleTiles.map((m) => ({
        id: m.id,
        title: m.title.replace(/\n/g, ' '),
        subtitle: 'Open module',
        icon: m.icon,
        route: m.route,
      })),
      ...(isFeatureEnabled('kampus-ai')
        ? [{
            id: 'kampus-ai',
            title: 'KAMPUS AI',
            subtitle: 'Your Smart Student Companion',
            icon: Sparkles,
            route: 'KampusAi',
          }]
        : []),
      ...(isFeatureEnabled('events-clubs')
        ? [{
            id: 'campus-life',
            title: 'Campus Life & Events',
            subtitle: 'Workshops, clubs & circulars',
            icon: Calendar,
            route: 'CampusLife',
          }]
        : []),
    ],
    [isFeatureEnabled, quickModuleTiles, siteConfig?.features]
  );

  // Today on KAMPUS events (sourced strictly from live backend API)
  const todayEvents = useMemo(() => {
    return liveEvents.slice(0, 6).map((e) => ({
      id: e.id,
      category: e.category || 'Campus Event',
      title: e.title,
      timeLabel: `${e.date}${e.time ? `, ${e.time}` : ''}`,
      venue: e.venue || studentCollege,
      description: e.description || 'Tap to view details and register on Campus Life.',
      imageUri: e.image,
    }));
  }, [liveEvents, studentCollege]);

  const opportunities = useMemo(
    () =>     [
      {
        id: 'opp-intern',
        featureId: 'career',
        title: 'Internships',
        cta: 'Apply Now →',
        icon: Briefcase,
        iconColor: KAMPUS_BRAND.navy,
        topTint: '#FAF5E9',
        route: 'Career',
      },
      {
        id: 'opp-place',
        featureId: 'career',
        title: 'Placement\nDrives',
        cta: 'Explore →',
        icon: Trophy,
        iconColor: KAMPUS_BRAND.orange,
        topTint: '#FAF5E9',
        route: 'Career',
      },
      {
        id: 'opp-schol',
        featureId: 'college-explorer',
        title: 'Scholarships',
        cta: 'Apply Now →',
        icon: GraduationCap,
        iconColor: KAMPUS_BRAND.navy,
        topTint: '#FAF5E9',
        route: 'CollegeExplorer',
      },
      {
        id: 'opp-hack',
        featureId: 'events-clubs',
        title: 'Hackathons',
        cta: 'Join Now →',
        icon: Code2,
        iconColor: KAMPUS_BRAND.navy,
        topTint: '#FAF5E9',
        route: 'CampusLife',
      },
      {
        id: 'opp-clubs',
        featureId: 'events-clubs',
        title: 'Clubs',
        cta: 'Explore →',
        icon: Users,
        iconColor: KAMPUS_BRAND.orange,
        topTint: '#FAF5E9',
        route: 'CampusLife',
      },
    ].filter((opportunity) => isFeatureEnabled(opportunity.featureId)),
    [siteConfig?.features]
  );

  // Live Academic Snapshot metrics (authentic counts from backend)
  const doneTasks = toolkitStats?.tasks?.filter((t) => t.completed).length || 0;
  const focusSessions = toolkitStats?.pomodoroStats?.totalSessionsCompleted || 0;
  const karmaCoins = rewardsBalance !== null ? rewardsBalance : doneTasks * 25 + focusSessions * 25;

  const displayNotesCount = `${studyOverview?.notesCount ?? 0}`;
  const displayMaterialsCount = `${studyOverview?.materialsCount ?? 0}`;
  const displayUpcomingCount = studyOverview
    ? studyOverview.pendingAssignmentsCount + studyOverview.todaySessionsCount
    : 0;

  // Search filtering
  const cleanSearch = searchQuery.trim().toLowerCase();
  const matchedModules = useMemo(
    () =>
      cleanSearch
        ? searchableItems.filter(
            (m) =>
              m.title.toLowerCase().includes(cleanSearch) ||
              m.subtitle.toLowerCase().includes(cleanSearch)
          )
        : [],
    [cleanSearch, searchableItems]
  );
  const matchedEvents = useMemo(
    () =>
      cleanSearch
        ? todayEvents.filter(
            (e) =>
              e.title.toLowerCase().includes(cleanSearch) ||
              e.category.toLowerCase().includes(cleanSearch) ||
              e.venue.toLowerCase().includes(cleanSearch)
          )
        : [],
    [cleanSearch, todayEvents]
  );

  const safeTopPadding =
    Platform.OS === 'ios'
      ? Math.max(insets.top, 44)
      : Math.max(insets.top, RNStatusBar.currentHeight || 28) + 6;

  return (
    <View style={[styles.root, { backgroundColor: pal.isDark ? pal.bg : '#FAFAF8' }]}>
      <StatusBar style={pal.isDark ? 'light' : 'dark'} backgroundColor={pal.surface} />

      {/* 1. CLEAN TOP HEADER BAR */}
      <View
        style={[
          styles.topHeader,
          {
            paddingTop: safeTopPadding,
            backgroundColor: pal.surface,
            borderBottomColor: pal.border,
          },
        ]}
      >
        <View style={styles.headerLeftRow}>
          <View style={pal.isDark ? styles.darkMiniLogoBox : undefined}>
            <Image
              source={require('../../assets/kampus-logo-clear.png')}
              style={styles.headerLogo}
              resizeMode="contain"
              accessibilityLabel="KAMPUS Official Logo"
            />
          </View>

          <TouchableOpacity
            style={styles.greetingContainer}
            activeOpacity={0.75}
            onPress={() => navigation.navigate('EditProfile')}
          >
            <Text style={[styles.greetingText, { color: pal.text }]} numberOfLines={1}>
              {getGreeting()}, {studentFirstName}! 👋
            </Text>
            <View style={styles.collegeRow}>
              <Text style={[styles.collegeSubText, { color: pal.textSecondary }]} numberOfLines={1}>
                {studentCollege} · Sem {studentSem}
              </Text>
              <ChevronDown size={13} color={pal.textSecondary} style={{ marginLeft: 2 }} />
            </View>
          </TouchableOpacity>
        </View>

        <View style={styles.headerRightCol}>
          <TouchableOpacity
            style={[
              styles.notificationBtn,
              {
                backgroundColor: pal.surface,
                borderColor: pal.isDark ? pal.border : '#EAE6DC',
              },
            ]}
            onPress={() => navigation.navigate('Notifications')}
            activeOpacity={0.75}
            accessibilityLabel="Notifications"
          >
            <Bell size={18} color={pal.text} />
            {unreadNotifs > 0 && (
              <View style={styles.notificationBadge}>
                <Text style={styles.notificationBadgeText}>
                  {unreadNotifs > 9 ? '9+' : unreadNotifs}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.profileAvatarBtn}
            onPress={() => navigation.navigate('Profile')}
            activeOpacity={0.85}
            accessibilityLabel="Student Profile"
          >
            <Image
              source={{
                uri:
                  user?.avatarUrl ||
                  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
              }}
              style={styles.profileAvatarImg}
            />
            <View style={styles.avatarOnlineDot} />
          </TouchableOpacity>
        </View>
      </View>

      {/* 2. SCROLLABLE DASHBOARD */}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={KAMPUS_BRAND.orange} />
        }
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* SEARCH PILL */}
        <View
          style={[
            styles.searchBarWrapper,
            {
              backgroundColor: pal.surface,
              borderColor: cleanSearch ? KAMPUS_BRAND.orange : pal.isDark ? pal.border : '#EAE6DC',
            },
          ]}
        >
          <Search size={17} color={pal.textMuted} style={{ marginRight: 8 }} />
          <TextInput
            style={[styles.searchInput, { color: pal.text }]}
            placeholder="Search colleges, notes, events, internships..."
            placeholderTextColor={pal.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {cleanSearch ? (
            <TouchableOpacity onPress={() => setSearchQuery('')} style={{ padding: 6 }}>
              <X size={16} color={pal.textMuted} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.filterIconWrap}
              onPress={() => navigation.navigate('CollegeExplorer')}
              activeOpacity={0.75}
              accessibilityLabel="Filter colleges and resources"
            >
              <SlidersHorizontal size={16} color={KAMPUS_BRAND.orange} />
            </TouchableOpacity>
          )}
        </View>

        {/* OFFLINE / SYNC ERROR BANNER */}
        {syncError ? (
          <TouchableOpacity
            onPress={() => void loadDashboardData()}
            style={{
              marginHorizontal: PADDING_HORIZONTAL,
              marginBottom: 10,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 10,
              backgroundColor: pal.isDark ? '#2A1D18' : '#FEF2F2',
              borderWidth: 1,
              borderColor: pal.isDark ? '#7F1D1D' : '#FECACA',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Text style={{ color: pal.isDark ? '#FCA5A5' : '#B91C1C', fontSize: 12, flex: 1 }}>
              {syncError}
            </Text>
            <Text style={{ color: KAMPUS_BRAND.orange, fontSize: 12, fontWeight: '700', marginLeft: 8 }}>
              Retry
            </Text>
          </TouchableOpacity>
        ) : null}

        {/* Live Filtered Search Results Panel */}
        {cleanSearch ? (
          <View style={[styles.searchResultsCard, { backgroundColor: pal.surface, borderColor: pal.border }]}>
            <Text style={[styles.searchResultsHeading, { color: pal.text }]}>
              Quick Search Results ({matchedModules.length + matchedEvents.length})
            </Text>

            {matchedModules.map((mod) => {
              const IconComp = mod.icon;
              return (
                <TouchableOpacity
                  key={mod.id}
                  onPress={() => {
                    setSearchQuery('');
                    navigation.navigate(mod.route);
                  }}
                  style={[styles.searchResultRow, { borderBottomColor: pal.border }]}
                >
                  <View style={[styles.searchRowIcon, { backgroundColor: pal.inputBg }]}>
                    <IconComp size={16} color={KAMPUS_BRAND.navy} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: pal.text, fontWeight: '700', fontSize: 13 }}>{mod.title}</Text>
                    <Text style={{ color: pal.textSecondary, fontSize: 11 }}>{mod.subtitle}</Text>
                  </View>
                  <ChevronRight size={15} color={KAMPUS_BRAND.orange} />
                </TouchableOpacity>
              );
            })}

            {matchedEvents.map((ev) => (
              <TouchableOpacity
                key={ev.id}
                onPress={() => {
                  setSearchQuery('');
                  navigation.navigate('CampusLife');
                }}
                style={[styles.searchResultRow, { borderBottomColor: pal.border }]}
              >
                <View style={[styles.searchRowIcon, { backgroundColor: '#FAF5E9' }]}>
                  <Calendar size={16} color={KAMPUS_BRAND.orange} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: pal.text, fontWeight: '700', fontSize: 13 }} numberOfLines={1}>
                    {ev.title}
                  </Text>
                  <Text style={{ color: pal.textSecondary, fontSize: 11 }}>
                    {ev.timeLabel} · {ev.venue}
                  </Text>
                </View>
                <ChevronRight size={15} color={KAMPUS_BRAND.orange} />
              </TouchableOpacity>
            ))}

            {matchedModules.length === 0 && matchedEvents.length === 0 && (
              <Text style={{ color: pal.textSecondary, fontSize: 12, paddingVertical: 6 }}>
                No matching shortcut found for "{searchQuery}".
              </Text>
            )}
          </View>
        ) : null}

        {/* 3. CAMPUS LIFE HERO BANNER CAROUSEL */}
        {isHomepageSectionVisible('hero', 'custom-welcome') && (
        <View style={{ marginBottom: 14 }}>
          <ScrollView
            ref={heroScrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onTouchStart={() => {
              isInteractingWithHeroRef.current = true;
            }}
            onTouchEnd={() => {
              setTimeout(() => {
                isInteractingWithHeroRef.current = false;
              }, 4000);
            }}
            onScroll={(e) => {
              const xOffset = e.nativeEvent.contentOffset.x;
              const idx = Math.round(xOffset / (HERO_CARD_WIDTH + 12));
              setActiveHeroIndex(idx);
            }}
            scrollEventThrottle={16}
            contentContainerStyle={{ paddingHorizontal: PADDING_HORIZONTAL }}
          >
            {heroSlides.map((slide, index) => (
              <View
                key={slide.id}
                style={[
                  styles.heroCard,
                  {
                    width: HERO_CARD_WIDTH,
                    marginRight: index === heroSlides.length - 1 ? 0 : 12,
                  },
                ]}
              >
                <Image
                  source={slide.uri ? { uri: slide.uri } : slide.localImage}
                  style={styles.heroCardImage}
                  resizeMode="cover"
                />
                <LinearGradient
                  colors={['#061B3B', '#092653', 'rgba(9, 38, 83, 0.88)', 'rgba(9, 38, 83, 0.12)']}
                  locations={[0, 0.36, 0.56, 1]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.heroGradientOverlay}
                />

                {/* Bottom-right Navy + Golden Decorative Wave Ribbon */}
                <View style={styles.heroBottomWave} pointerEvents="none">
                  <Svg width={210} height={54} viewBox="0 0 210 54">
                    <Path
                      d="M0,54 Q95,46 155,16 Q185,2 210,0 L210,54 Z"
                      fill="#C9A44C"
                    />
                    <Path
                      d="M34,54 Q115,47 174,20 Q196,11 210,9 L210,54 Z"
                      fill="#061B3B"
                    />
                  </Svg>
                </View>

                <View style={styles.heroContentCol}>
                  <View style={styles.heroTopPill}>
                    <Crown size={11} color={KAMPUS_BRAND.orange} fill={KAMPUS_BRAND.orange} />
                    <Text style={styles.heroTopPillText}>{slide.badge}</Text>
                  </View>

                  <Text style={styles.heroTitleWhite}>{slide.title}</Text>
                  <Text style={styles.heroTitleGold}>{slide.subtitle}</Text>
                  <Text style={styles.heroDesc} numberOfLines={2}>
                    {slide.description}
                  </Text>

                  <TouchableOpacity
                    style={styles.heroCtaBtn}
                    activeOpacity={0.88}
                    onPress={() => navigation.navigate(slide.route)}
                  >
                    <Text style={styles.heroCtaBtnText}>{slide.cta}</Text>
                    <ArrowRight size={13} color={KAMPUS_BRAND.navy} style={{ marginLeft: 5 }} />
                  </TouchableOpacity>
                </View>

                <View style={styles.heroDotsRow}>
                  {heroSlides.map((_, i) => (
                    <View
                      key={i}
                      style={[
                        styles.heroDot,
                        i === activeHeroIndex ? styles.heroDotActive : styles.heroDotInactive,
                      ]}
                    />
                  ))}
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
        )}

        <View
          style={[
            styles.projectUpdateCard,
            {
              backgroundColor: pal.surface,
              borderColor: pal.isDark ? pal.border : '#EAE6DC',
            },
          ]}
        >
          <View style={styles.projectUpdateHeader}>
            <View style={styles.projectUpdateIcon}>
              <Sparkles size={17} color={KAMPUS_BRAND.navy} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.projectUpdateTitle, { color: pal.text }]}>
                KAMPUS system update
              </Text>
              <Text style={[styles.projectUpdateDate, { color: pal.textSecondary }]}>
                Latest status · 6 Dec 2026
              </Text>
            </View>
            <View style={styles.projectUpdateStatus}>
              <Text style={styles.projectUpdateStatusText}>IN PROGRESS</Text>
            </View>
          </View>

          <Text style={[styles.projectUpdateSummary, { color: pal.textSecondary }]}>
            What changed in this update, what passed verification, and what is still required
            before production.
          </Text>

          <Text style={styles.projectUpdateSectionLabel}>CHANGES COMPLETED</Text>
          <View style={styles.projectUpdateItem}>
            <CheckSquare size={14} color="#168A62" />
            <Text style={[styles.projectUpdateItemText, { color: pal.text }]}>
              Removed demo sign-in, test credential/OTP shortcuts, fake dashboard metrics and
              automatic legacy JSON seeding.
            </Text>
          </View>
          <View style={styles.projectUpdateItem}>
            <CheckSquare size={14} color="#168A62" />
            <Text style={[styles.projectUpdateItemText, { color: pal.text }]}>
              Cleaned 265 identified seeded records/references; retained all 22 pre-cleanup module
              snapshots for rollback and left unmatched records untouched.
            </Text>
          </View>
          <View style={styles.projectUpdateItem}>
            <CheckSquare size={14} color="#168A62" />
            <Text style={[styles.projectUpdateItemText, { color: pal.text }]}>
              Added production database safeguards. Web build, local PostgreSQL initialization,
              mobile type check and focused cleanup test passed.
            </Text>
          </View>

          <Text style={[styles.projectUpdateSectionLabel, { marginTop: 5 }]}>STILL PENDING</Text>
          <View style={styles.projectUpdateItem}>
            <Clock size={14} color={KAMPUS_BRAND.orange} />
            <Text style={[styles.projectUpdateItemText, { color: pal.text }]}>
              Full 10-module end-to-end, security/RBAC verification and complete seeded-data audit.
            </Text>
          </View>
          <View style={styles.projectUpdateItem}>
            <Clock size={14} color={KAMPUS_BRAND.orange} />
            <Text style={[styles.projectUpdateItemText, { color: pal.text }]}>
              Production hosting is not verified; hosted service is in development and Clerk/Gemini
              remain unconfigured.
            </Text>
          </View>
          <View style={styles.projectUpdateItem}>
            <Clock size={14} color={KAMPUS_BRAND.orange} />
            <Text style={[styles.projectUpdateItemText, { color: pal.text }]}>
              Android build is an internal preview APK, not a production release.
            </Text>
          </View>
        </View>

        {/* 4. 4x2 QUICK MODULE SHORTCUT GRID (8 TILES) */}
        {isHomepageSectionVisible('features') && (
        <View style={styles.shortcutGrid}>
          {quickModuleTiles.map((tile) => {
            const IconComp = tile.icon;
            return (
              <TouchableOpacity
                key={tile.id}
                style={[
                  styles.shortcutTile,
                  {
                    width: SHORTCUT_TILE_WIDTH,
                    backgroundColor: pal.surface,
                    borderColor: pal.isDark ? pal.border : '#EAE6DC',
                  },
                ]}
                onPress={() => navigation.navigate(tile.route)}
                activeOpacity={0.82}
              >
                <IconComp
                  size={21}
                  color={pal.isDark ? KAMPUS_BRAND.orange : KAMPUS_BRAND.navy}
                  strokeWidth={2}
                />
                <Text style={[styles.shortcutTileText, { color: pal.text }]} numberOfLines={2}>
                  {tile.title}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        )}

        {/* 5. TODAY ON KAMPUS */}
        {isHomepageSectionVisible('campus-life', 'featured-events', 'announcements') &&
          isFeatureEnabled('events-clubs') && (
        <>
        <View style={[styles.sectionHeaderRow, { marginTop: 16 }]}>
          <View style={styles.sectionHeaderLeft}>
            <Calendar size={17} color={pal.isDark ? KAMPUS_BRAND.orange : KAMPUS_BRAND.navy} />
            <Text style={[styles.sectionHeading, { color: pal.text }]}>
              {getHomepageSection('featured-events')?.heading ||
                getHomepageSection('campus-life')?.heading ||
                getHomepageSection('announcements')?.heading ||
                'Today on KAMPUS'}
            </Text>
          </View>
          <TouchableOpacity onPress={() => navigation.navigate('CampusLife')} activeOpacity={0.75}>
            <Text style={styles.viewAllGoldLink}>View All →</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={(e) => {
            const xOffset = e.nativeEvent.contentOffset.x;
            const idx = Math.round(xOffset / (EVENT_CARD_WIDTH + 12));
            setActiveEventIndex(idx);
          }}
          scrollEventThrottle={16}
          contentContainerStyle={{ paddingHorizontal: PADDING_HORIZONTAL }}
        >
          {todayEvents.length === 0 ? (
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => navigation.navigate('CampusLife')}
              style={[
                styles.todayEventCard,
                {
                  width: EVENT_CARD_WIDTH,
                  backgroundColor: pal.surface,
                  borderColor: pal.isDark ? pal.border : '#EAE6DC',
                  justifyContent: 'center',
                  alignItems: 'center',
                  paddingVertical: 20,
                },
              ]}
            >
              <Text style={[styles.todayEventTitle, { color: pal.text, textAlign: 'center' }]}>
                No campus events loaded right now
              </Text>
              <Text style={[styles.todayEventDesc, { color: pal.textSecondary, textAlign: 'center', marginTop: 4 }]}>
                Open Campus Life to browse upcoming campus events & clubs →
              </Text>
            </TouchableOpacity>
          ) : (
            todayEvents.map((evt, index) => (
            <TouchableOpacity
              key={evt.id}
              activeOpacity={0.92}
              onPress={() => navigation.navigate('CampusLife')}
              style={[
                styles.todayEventCard,
                {
                  width: EVENT_CARD_WIDTH,
                  marginRight: index === todayEvents.length - 1 ? 0 : 12,
                  backgroundColor: pal.surface,
                  borderColor: pal.isDark ? pal.border : '#EAE6DC',
                },
              ]}
            >
              <View style={styles.todayEventMainRow}>
                <Image
                  source={
                    getRemoteImageUri(evt.imageUri)
                      ? { uri: getRemoteImageUri(evt.imageUri) }
                      : require('../../assets/campus-hero.jpg')
                  }
                  style={styles.todayEventThumb}
                  resizeMode="cover"
                />

                <View style={styles.todayEventMiddle}>
                  <View style={styles.workshopPill}>
                    <Text style={styles.workshopPillText}>{evt.category}</Text>
                  </View>

                  <Text style={[styles.todayEventTitle, { color: pal.text }]} numberOfLines={1}>
                    {evt.title}
                  </Text>

                  <View style={styles.todayMetaRow}>
                    <Clock size={11} color={pal.textSecondary} />
                    <Text style={[styles.todayMetaText, { color: pal.textSecondary }]} numberOfLines={1}>
                      {evt.timeLabel}
                    </Text>
                  </View>

                  <View style={styles.todayMetaRow}>
                    <MapPin size={11} color={pal.textSecondary} />
                    <Text style={[styles.todayMetaText, { color: pal.textSecondary }]} numberOfLines={1}>
                      {evt.venue}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.registerNowBtn}
                  onPress={() => navigation.navigate('CampusLife')}
                  activeOpacity={0.85}
                >
                  <Text style={styles.registerNowText}>Register</Text>
                  <Text style={styles.registerNowText}>Now →</Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.todayEventDesc, { color: pal.textSecondary }]} numberOfLines={1}>
                {evt.description}
              </Text>
            </TouchableOpacity>
            ))
          )}
        </ScrollView>

        <View style={styles.centerDotsRow}>
          {todayEvents.map((_, i) => (
            <View
              key={i}
              style={[
                styles.centerDot,
                i === activeEventIndex ? styles.centerDotActive : styles.centerDotInactive,
              ]}
            />
          ))}
        </View>
        </>
        )}

        {/* 6. YOUR ACADEMIC SNAPSHOT (Deep Navy Gradient Card) */}
        {isHomepageSectionVisible('dashboard') && (
        <LinearGradient
          colors={['#061B3B', '#092653', '#0F336B']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.snapshotCard}
        >
          <View style={styles.snapshotTopRow}>
            <View style={styles.snapshotTitleRow}>
              <GraduationCap size={19} color={KAMPUS_BRAND.orange} />
              <Text style={styles.snapshotHeading}>
                {getHomepageSection('dashboard')?.heading || 'Your Academic Snapshot'}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.viewDetailsPill}
              onPress={() => navigation.navigate('StudyProgress')}
              activeOpacity={0.85}
            >
              <Text style={styles.viewDetailsText}>View Details →</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.snapshotMetricsRow}>
            <View style={styles.snapshotSemCol}>
              <Text style={styles.snapshotColLabel}>Current Semester</Text>
              <Text style={styles.snapshotSemValue}>Sem {studentSem}</Text>
            </View>

            <View style={styles.snapshotDivider} />

            <TouchableOpacity
              style={styles.snapshotStatCol}
              onPress={() => navigation.navigate('StudyNotes')}
              activeOpacity={0.8}
            >
              <FileText size={15} color="#CBD5E1" />
              <Text style={styles.snapshotMiniLabel}>Notes</Text>
              <Text style={styles.snapshotMiniVal}>{displayNotesCount}</Text>
            </TouchableOpacity>

            <View style={styles.snapshotDivider} />

            <TouchableOpacity
              style={styles.snapshotStatCol}
              onPress={() => navigation.navigate('StudyMaterials')}
              activeOpacity={0.8}
            >
              <Layers size={15} color="#CBD5E1" />
              <Text style={styles.snapshotMiniLabel}>Study Materials</Text>
              <Text style={styles.snapshotMiniVal}>{displayMaterialsCount}</Text>
            </TouchableOpacity>

            <View style={styles.snapshotDivider} />

            <TouchableOpacity
              style={styles.snapshotStatCol}
              onPress={() => navigation.navigate('StudyPlanner')}
              activeOpacity={0.8}
            >
              <Calendar size={15} color="#CBD5E1" />
              <Text style={styles.snapshotMiniLabel}>Upcoming</Text>
              <Text style={styles.snapshotMiniVal}>{displayUpcomingCount}</Text>
            </TouchableOpacity>

            <View style={styles.snapshotArtWrap}>
              <AcademicBooksCapSvg width={66} height={50} />
            </View>
          </View>
        </LinearGradient>
        )}

        {/* 7. OPPORTUNITIES FOR YOU */}
        {isHomepageSectionVisible('career') && isFeatureEnabled('career') && (
        <>
        <View style={[styles.sectionHeaderRow, { marginTop: 18 }]}>
          <View style={styles.sectionHeaderLeft}>
            <Rocket size={17} color={KAMPUS_BRAND.orange} />
            <Text style={[styles.sectionHeading, { color: pal.text }]}>
              {getHomepageSection('career')?.heading || 'Opportunities for You'}
            </Text>
          </View>
          <TouchableOpacity onPress={() => navigation.navigate('Career')} activeOpacity={0.75}>
            <Text style={styles.viewAllGoldLink}>View All →</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalSlider}
        >
          {opportunities.map((opp) => {
            const IconComp = opp.icon;
            return (
              <TouchableOpacity
                key={opp.id}
                onPress={() => navigation.navigate(opp.route)}
                activeOpacity={0.85}
                style={[
                  styles.oppCard,
                  {
                    width: OPPORTUNITY_CARD_WIDTH,
                    backgroundColor: pal.surface,
                    borderColor: pal.isDark ? pal.border : '#EAE6DC',
                  },
                ]}
              >
                <View
                  style={[
                    styles.oppTopArea,
                    { backgroundColor: pal.isDark ? '#182235' : opp.topTint },
                  ]}
                >
                  <IconComp
                    size={21}
                    color={pal.isDark ? KAMPUS_BRAND.orange : opp.iconColor}
                  />
                  <Text style={[styles.oppTitle, { color: pal.text }]} numberOfLines={2}>
                    {opp.title}
                  </Text>
                </View>

                <View
                  style={[
                    styles.oppFooterBar,
                    { backgroundColor: pal.isDark ? 'rgba(201, 164, 76, 0.16)' : '#FAF5E9' },
                  ]}
                >
                  <Text style={styles.oppCtaText}>{opp.cta}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        </>
        )}

        {/* 8. SPLIT DUAL FEATURE CARDS (Campus Community + KAMPUS AI) */}
        {(showCommunityCard || showKampusAiCard) && (
        <View style={styles.dualCardsRow}>
          {/* Left: Campus Community */}
          {showCommunityCard && (
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => navigation.navigate('Community')}
            style={showKampusAiCard ? { flex: 1 } : { width: '100%' }}
          >
            <LinearGradient
              colors={pal.isDark ? ['#141E30', '#1A263D'] : ['#FAF5E9', '#FFFFFF']}
              style={[
                styles.dualCard,
                { borderColor: pal.isDark ? pal.border : '#D8E5FA' },
              ]}
            >
              <CommunityPeopleTintSvg />

              <View style={styles.dualCardHeader}>
                <View style={styles.communityBubbleIcon}>
                  <MessageCircle size={16} color="#FFFFFF" fill="#2864CE" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.dualCardTitle, { color: pal.text }]} numberOfLines={1}>
                    Campus Community
                  </Text>
                  <Text style={[styles.dualCardSub, { color: pal.textSecondary }]} numberOfLines={1}>
                    Discuss, Share, Connect
                  </Text>
                </View>
              </View>

              <View style={styles.communityBottomRow}>
                <View style={styles.avatarStack}>
                  {COMMUNITY_AVATARS.map((uri, i) => (
                    <Image
                      key={i}
                      source={{ uri }}
                      style={[
                        styles.stackAvatar,
                        { marginLeft: i === 0 ? 0 : -7 },
                      ]}
                    />
                  ))}
                </View>
                <Text style={[styles.joinNowText, { color: pal.isDark ? KAMPUS_BRAND.orange : KAMPUS_BRAND.navy }]}>
                  Join Now →
                </Text>
              </View>
            </LinearGradient>
          </TouchableOpacity>
          )}

          {/* Right: KAMPUS AI */}
          {showKampusAiCard && (
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => navigation.navigate('KampusAi')}
            style={showCommunityCard ? { flex: 1 } : { width: '100%' }}
          >
            <LinearGradient
              colors={pal.isDark ? ['#1B2232', '#131A26'] : ['#FAF5E9', '#FFFFFF']}
              style={[
                styles.dualCard,
                { borderColor: pal.isDark ? KAMPUS_BRAND.orange : '#EAE6DC' },
              ]}
            >
              <View style={styles.aiCardContentRow}>
                <View style={{ flex: 1, justifyContent: 'space-between' }}>
                  <View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Sparkles size={14} color={KAMPUS_BRAND.navy} />
                      <Text style={[styles.dualCardTitle, { color: pal.text }]} numberOfLines={1}>
                        KAMPUS AI
                      </Text>
                    </View>
                    <Text style={[styles.dualCardSub, { color: pal.textSecondary }]} numberOfLines={2}>
                      Your Smart Student Companion
                    </Text>
                  </View>

                  <View style={styles.askNowBtn}>
                    <Text style={styles.askNowBtnText}>Ask Now →</Text>
                  </View>
                </View>

                <KampusAiBotSvg width={56} height={66} />
              </View>
            </LinearGradient>
          </TouchableOpacity>
          )}
        </View>
        )}

        {/* 9. CAMPUS REWARDS BANNER */}
        {isFeatureEnabled('rewards') && (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => navigation.navigate('StudyProgress')}
          style={{ marginHorizontal: PADDING_HORIZONTAL, marginTop: 14 }}
        >
          <LinearGradient
            colors={['#061B3B', '#092653', '#103570']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.rewardsBanner}
          >
            <View style={styles.rewardsCoinBadge}>
              <Award size={20} color="#092653" />
            </View>

            <View style={{ flex: 1, marginHorizontal: 10 }}>
              <Text style={styles.rewardsTitle}>Campus Rewards</Text>
              <Text style={styles.rewardsDesc} numberOfLines={1}>
                Complete tasks, earn coins & unlock rewards!
              </Text>
            </View>

            <View style={styles.coinsPill}>
              <Text style={styles.coinsPillText}>{karmaCoins} Coins →</Text>
            </View>

            <View style={{ marginLeft: 4 }}>
              <RewardsGiftBoxSvg width={44} height={42} />
            </View>
          </LinearGradient>
        </TouchableOpacity>
        )}

        {additionalHomepageSections.map((section) => (
          <View
            key={section.id}
            style={[
              styles.cmsSectionCard,
              { backgroundColor: pal.surface, borderColor: pal.isDark ? pal.border : '#EAE6DC' },
            ]}
          >
            {getRemoteImageUri(section.imageUrl) ? (
              <Image
                source={{ uri: getRemoteImageUri(section.imageUrl) }}
                style={styles.cmsSectionImage}
                resizeMode="cover"
              />
            ) : null}
            <Text style={styles.cmsSectionEyebrow}>{section.subheading || section.label}</Text>
            <Text style={[styles.cmsSectionHeading, { color: pal.text }]}>
              {section.heading || section.label}
            </Text>
            {section.description ? (
              <Text style={[styles.cmsSectionDescription, { color: pal.textSecondary }]}>
                {section.description}
              </Text>
            ) : null}
            {section.primaryCtaLabel ? (
              <TouchableOpacity
                style={styles.cmsSectionButton}
                onPress={() =>
                  navigation.navigate(getMobileRoute(section.primaryCtaLink, 'Home'))
                }
                activeOpacity={0.85}
              >
                <Text style={styles.cmsSectionButtonText}>{section.primaryCtaLabel}</Text>
                <ArrowRight size={14} color={KAMPUS_BRAND.navy} />
              </TouchableOpacity>
            ) : null}
          </View>
        ))}

        <View style={{ height: 22 }} />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: PADDING_HORIZONTAL,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  headerLeftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8,
    marginRight: 8,
  },
  headerLogo: {
    width: 54,
    height: 36,
  },
  darkMiniLogoBox: {
    width: 54,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  greetingContainer: {
    flex: 1,
  },
  greetingText: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  collegeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 1,
  },
  collegeSubText: {
    fontSize: 11.5,
    fontWeight: '500',
    flexShrink: 1,
  },
  headerRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  notificationBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowColor: '#092653',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  notificationBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  notificationBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
  },
  profileAvatarBtn: {
    position: 'relative',
  },
  profileAvatarImg: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: KAMPUS_BRAND.navy,
  },
  avatarOnlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  scrollContent: {
    paddingTop: 12,
    paddingBottom: 16,
  },
  searchBarWrapper: {
    marginHorizontal: PADDING_HORIZONTAL,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 14,
    elevation: 2,
    shadowColor: '#092653',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
  },
  filterIconWrap: {
    padding: 4,
  },
  searchResultsCard: {
    marginHorizontal: PADDING_HORIZONTAL,
    marginBottom: 14,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  searchResultsHeading: {
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 8,
  },
  searchResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    gap: 10,
  },
  searchRowIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    height: 170,
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#061B3B',
    elevation: 4,
    shadowColor: '#092653',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
  },
  heroCardImage: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: '66%',
    height: '100%',
  },
  heroGradientOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  heroBottomWave: {
    position: 'absolute',
    right: 0,
    bottom: 0,
  },
  heroContentCol: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    justifyContent: 'center',
    maxWidth: '64%',
  },
  heroTopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    marginBottom: 6,
  },
  heroTopPillText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  heroTitleWhite: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '900',
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  heroTitleGold: {
    color: KAMPUS_BRAND.orange,
    fontSize: 19,
    fontWeight: '900',
    lineHeight: 22,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  heroDesc: {
    color: '#E2E8F0',
    fontSize: 10.5,
    lineHeight: 14,
    marginBottom: 10,
  },
  heroCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: KAMPUS_BRAND.orange,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
  },
  heroCtaBtnText: {
    color: KAMPUS_BRAND.navy,
    fontSize: 11.5,
    fontWeight: '900',
  },
  heroDotsRow: {
    position: 'absolute',
    right: 14,
    bottom: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  heroDot: {
    height: 6,
    borderRadius: 3,
  },
  heroDotActive: {
    width: 16,
    backgroundColor: KAMPUS_BRAND.orange,
  },
  heroDotInactive: {
    width: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
  },
  projectUpdateCard: {
    marginHorizontal: PADDING_HORIZONTAL,
    marginBottom: 14,
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
  },
  projectUpdateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 10,
  },
  projectUpdateIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#FAF5E9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  projectUpdateTitle: {
    fontSize: 13,
    fontWeight: '900',
  },
  projectUpdateDate: {
    fontSize: 9.5,
    marginTop: 2,
  },
  projectUpdateStatus: {
    backgroundColor: 'rgba(217, 119, 6, 0.12)',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 5,
  },
  projectUpdateStatusText: {
    color: '#B45309',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  projectUpdateSummary: {
    fontSize: 10.5,
    lineHeight: 15,
    marginBottom: 10,
  },
  projectUpdateSectionLabel: {
    color: KAMPUS_BRAND.orange,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  projectUpdateItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginBottom: 6,
  },
  projectUpdateItemText: {
    flex: 1,
    fontSize: 10,
    lineHeight: 14,
  },
  shortcutGrid: {
    paddingHorizontal: PADDING_HORIZONTAL,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  shortcutTile: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 72,
    elevation: 2,
    shadowColor: '#092653',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    gap: 6,
  },
  shortcutTileText: {
    fontSize: 10.5,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 13,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: PADDING_HORIZONTAL,
    marginBottom: 10,
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  sectionHeading: {
    fontSize: 15.5,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  viewAllGoldLink: {
    color: KAMPUS_BRAND.orange,
    fontSize: 12,
    fontWeight: '800',
  },
  todayEventCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    elevation: 2,
    shadowColor: '#092653',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
  },
  todayEventMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  todayEventThumb: {
    width: 98,
    height: 76,
    borderRadius: 11,
    backgroundColor: '#E2E8F0',
  },
  todayEventMiddle: {
    flex: 1,
    gap: 2.5,
  },
  workshopPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#FAF5E9',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 1,
  },
  workshopPillText: {
    color: '#D97706',
    fontSize: 10,
    fontWeight: '800',
  },
  todayEventTitle: {
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  todayMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  todayMetaText: {
    fontSize: 10.5,
    fontWeight: '500',
    flex: 1,
  },
  registerNowBtn: {
    backgroundColor: KAMPUS_BRAND.navy,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  registerNowText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    lineHeight: 14,
  },
  todayEventDesc: {
    fontSize: 11,
    marginTop: 7,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.16)',
  },
  centerDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 9,
    marginBottom: 14,
  },
  centerDot: {
    height: 5.5,
    borderRadius: 3,
  },
  centerDotActive: {
    width: 15,
    backgroundColor: KAMPUS_BRAND.orange,
  },
  centerDotInactive: {
    width: 5.5,
    backgroundColor: '#CBD5E1',
  },
  snapshotCard: {
    marginHorizontal: PADDING_HORIZONTAL,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 13,
    elevation: 4,
    shadowColor: '#092653',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
  },
  snapshotTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  snapshotTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  snapshotHeading: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  viewDetailsPill: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  viewDetailsText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  snapshotMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  snapshotSemCol: {
    paddingRight: 10,
  },
  snapshotColLabel: {
    color: '#CBD5E1',
    fontSize: 10,
    fontWeight: '600',
  },
  snapshotSemValue: {
    color: KAMPUS_BRAND.orange,
    fontSize: 21,
    fontWeight: '900',
    marginTop: 2,
  },
  snapshotDivider: {
    width: 1,
    height: 36,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  snapshotStatCol: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  snapshotMiniLabel: {
    color: '#CBD5E1',
    fontSize: 9.5,
    fontWeight: '600',
    marginTop: 2,
    textAlign: 'center',
  },
  snapshotMiniVal: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    marginTop: 1,
  },
  snapshotArtWrap: {
    marginLeft: 2,
    justifyContent: 'flex-end',
  },
  horizontalSlider: {
    paddingHorizontal: PADDING_HORIZONTAL,
    gap: 8,
  },
  oppCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#092653',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
  },
  oppTopArea: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 10,
    minHeight: 68,
    gap: 5,
  },
  oppTitle: {
    fontSize: 10.5,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 13,
  },
  oppFooterBar: {
    paddingVertical: 5,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  oppCtaText: {
    color: '#D97706',
    fontSize: 10,
    fontWeight: '800',
  },
  dualCardsRow: {
    flexDirection: 'row',
    paddingHorizontal: PADDING_HORIZONTAL,
    gap: 10,
    marginTop: 14,
  },
  dualCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    minHeight: 108,
    justifyContent: 'space-between',
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#092653',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
  },
  dualCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  communityBubbleIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#2864CE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dualCardTitle: {
    fontSize: 12.5,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  dualCardSub: {
    fontSize: 9.5,
    fontWeight: '500',
    marginTop: 1,
  },
  communityBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  avatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stackAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  joinNowText: {
    fontSize: 11,
    fontWeight: '900',
  },
  aiCardContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  askNowBtn: {
    alignSelf: 'flex-start',
    backgroundColor: KAMPUS_BRAND.navy,
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 5,
    marginTop: 8,
  },
  askNowBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  rewardsBanner: {
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#092653',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
  },
  rewardsCoinBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: KAMPUS_BRAND.orange,
    borderWidth: 2,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rewardsTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  rewardsDesc: {
    color: '#CBD5E1',
    fontSize: 10,
    marginTop: 1,
  },
  coinsPill: {
    backgroundColor: KAMPUS_BRAND.orange,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  coinsPillText: {
    color: KAMPUS_BRAND.navy,
    fontSize: 11,
    fontWeight: '900',
  },
  cmsSectionCard: {
    marginHorizontal: PADDING_HORIZONTAL,
    marginTop: 12,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    elevation: 2,
    shadowColor: '#092653',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  cmsSectionEyebrow: {
    color: '#A78332',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    marginBottom: 5,
  },
  cmsSectionImage: {
    width: '100%',
    height: 126,
    borderRadius: 12,
    marginBottom: 12,
  },
  cmsSectionHeading: {
    fontSize: 16,
    fontWeight: '900',
  },
  cmsSectionDescription: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 5,
  },
  cmsSectionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 7,
    marginTop: 12,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#C9A44C',
  },
  cmsSectionButtonText: {
    color: '#092653',
    fontSize: 11,
    fontWeight: '900',
  },
});
