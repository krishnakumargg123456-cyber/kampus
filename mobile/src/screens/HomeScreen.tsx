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
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Stop, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BookOpen,
  Bot,
  Users,
  Calendar,
  Briefcase,
  GraduationCap,
  Store,
  CheckSquare,
  CreditCard,
  Settings,
  Bell,
  Search,
  MapPin,
  Clock,
  ArrowRight,
  Zap,
  Star,
  FileText,
  FileEdit,
  Lock,
  BarChart2,
  Award,
  Crown,
  Flame,
  Sparkles,
  ChevronRight,
  Compass,
  SlidersHorizontal,
  LayoutList,
  LayoutGrid,
  X,
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { notificationsApi } from '../services/notificationsApi';
import { campusLifeApi, type CampusEvent } from '../services/campusLifeApi';
import { toolkitApi, type ToolkitProductivityData } from '../services/toolkitApi';
import { KAMPUS_BRAND, useAuthPalette } from '../components/auth/KampusBrandSystem';

const PADDING_HORIZONTAL = 18;

const DonutProgress = ({
  percentage = 72,
  size = 86,
  strokeWidth = 8.5,
  trackColor,
  textColor,
  subColor,
}: {
  percentage?: number;
  size?: number;
  strokeWidth?: number;
  trackColor: string;
  textColor: string;
  subColor: string;
}) => {
  const clamped = Math.max(0, Math.min(100, percentage));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (circumference * clamped) / 100;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Defs>
          <SvgLinearGradient id="kampusGoldGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor={KAMPUS_BRAND.navy} />
            <Stop offset="100%" stopColor={KAMPUS_BRAND.orange} />
          </SvgLinearGradient>
        </Defs>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={trackColor}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="url(#kampusGoldGrad)"
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: textColor, fontSize: 17, fontWeight: '900' }}>{clamped}%</Text>
        <Text style={{ color: subColor, fontSize: 8.5, fontWeight: '700', textTransform: 'uppercase' }}>
          Done
        </Text>
      </View>
    </View>
  );
};

export const HomeScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const pal = useAuthPalette();
  const { user, token } = useAuth();

  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeHeroIndex, setActiveHeroIndex] = useState(0);
  const [modulesViewMode, setModulesViewMode] = useState<'slider' | 'grid'>('slider');

  // Synchronized live state
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [liveEvents, setLiveEvents] = useState<CampusEvent[]>([]);
  const [toolkitStats, setToolkitStats] = useState<ToolkitProductivityData | null>(null);

  const heroScrollRef = useRef<ScrollView>(null);
  const isInteractingWithHeroRef = useRef(false);

  const loadDashboardData = useCallback(async () => {
    try {
      const [notifs, campusOverview, prodData] = await Promise.all([
        notificationsApi.getUnreadCount(token, user?.userId).catch(() => 0),
        campusLifeApi.getOverview(token, user?.userId).catch(() => null),
        toolkitApi.getProductivityBootstrap(token, user?.userId).catch(() => null),
      ]);
      setUnreadNotifs(notifs);
      if (campusOverview?.events?.length) {
        setLiveEvents(campusOverview.events);
      }
      if (prodData) {
        setToolkitStats(prodData);
      }
    } catch {
      // keep safe UI fallbacks if offline
    }
  }, [token, user?.userId]);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void loadDashboardData().finally(() => setRefreshing(false));
  }, [loadDashboardData]);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const studentFirstName = user?.fullName
    ? user.fullName.trim().split(' ')[0]
    : 'Scholar';

  const heroSlides = useMemo(
    () => [
      {
        id: 'slide-1',
        title: 'Dream Bigger',
        subtitle: 'Achieve More',
        description: 'Your student life, connected across academics, peers, and opportunities.',
        cta: 'Explore KAMPUS',
        badge: 'CAMPUS PRO',
        localImage: require('../../assets/campus-hero.jpg'),
        route: 'CollegeExplorer',
      },
      {
        id: 'slide-2',
        title: 'Your Study Space',
        subtitle: 'Learn Smarter',
        description: 'Handwritten notes, study rooms, and AI tutoring in one place.',
        cta: 'Open Study Hub',
        badge: 'STUDY HUB',
        uri: 'https://images.unsplash.com/photo-1521587760476-6c12a4b040da?w=1000&auto=format&fit=crop&q=80',
        route: 'StudyHub',
      },
      {
        id: 'slide-3',
        title: 'Build Your Future',
        subtitle: 'Career Ready',
        description: 'Verified internships, placement drives, and application tracking.',
        cta: 'Explore Careers',
        badge: 'CAREER READY',
        uri: 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=1000&auto=format&fit=crop&q=80',
        route: 'Career',
      },
      {
        id: 'slide-4',
        title: 'Campus Comes Alive',
        subtitle: 'Never Miss Out',
        description: 'Discover clubs, hackathons, official notices, and lost & found.',
        cta: 'Discover Events',
        badge: 'CAMPUS LIFE',
        uri: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=1000&auto=format&fit=crop&q=80',
        route: 'CampusLife',
      },
    ],
    []
  );

  const HERO_CARD_WIDTH = windowWidth - PADDING_HORIZONTAL * 2;
  const EVENT_CARD_WIDTH = Math.min(windowWidth * 0.80, 320);
  const MODULE_CARD_WIDTH = (windowWidth - PADDING_HORIZONTAL * 2 - 12) / 2;

  useEffect(() => {
    const timer = setInterval(() => {
      if (isInteractingWithHeroRef.current) return;
      setActiveHeroIndex((prevIndex) => {
        const nextIndex = (prevIndex + 1) % heroSlides.length;
        heroScrollRef.current?.scrollTo({
          x: nextIndex * (HERO_CARD_WIDTH + 14),
          animated: true,
        });
        return nextIndex;
      });
    }, 4500);
    return () => clearInterval(timer);
  }, [HERO_CARD_WIDTH, heroSlides.length]);

  const featuredHighlights = useMemo(
    () => [
      {
        id: 'feat-ai',
        title: 'KAMPUS AI Tutor',
        desc: '24/7 instant topic breakdowns & exam notes generator.',
        icon: Sparkles,
        badge: 'AI 2.0',
        cta: 'Ask Question →',
        route: 'KampusAi',
      },
      {
        id: 'feat-study',
        title: 'Curated Study Notes',
        desc: 'Verified unit notes, PYQs & revision sheets by seniors.',
        icon: BookOpen,
        badge: 'VERIFIED',
        cta: 'Browse Notes →',
        route: 'StudyHub',
      },
      {
        id: 'feat-college',
        title: 'College Explorer',
        desc: 'Compare cutoffs, NIRF ranks, scholarships & placements.',
        icon: GraduationCap,
        badge: 'DIRECTORY',
        cta: 'Explore Colleges →',
        route: 'CollegeExplorer',
      },
      {
        id: 'feat-career',
        title: 'Placement Drives',
        desc: 'Internships, full-time drives & resume tracker.',
        icon: Briefcase,
        badge: 'HIRING',
        cta: 'View Jobs →',
        route: 'Career',
      },
    ],
    []
  );

  const coreModules = useMemo(
    () => [
      {
        id: 'mod-study-hub',
        title: 'Study Hub',
        subtitle: 'Notes & Study Rooms',
        icon: BookOpen,
        route: 'StudyHub',
      },
      {
        id: 'mod-kampus-ai',
        title: 'KAMPUS AI',
        subtitle: 'Smart Student AI',
        icon: Bot,
        route: 'KampusAi',
        isAi: true,
      },
      {
        id: 'mod-community',
        title: 'Community',
        subtitle: 'Peer Groups & Clubs',
        icon: Users,
        route: 'Community',
      },
      {
        id: 'mod-campus-life',
        title: 'Campus Life',
        subtitle: 'Events & Societies',
        icon: Calendar,
        route: 'CampusLife',
      },
      {
        id: 'mod-career',
        title: 'Career & Placement',
        subtitle: 'Jobs & Internships',
        icon: Briefcase,
        route: 'Career',
      },
      {
        id: 'mod-college-explorer',
        title: 'College Explorer',
        subtitle: 'Campus Directory',
        icon: GraduationCap,
        route: 'CollegeExplorer',
      },
      {
        id: 'mod-market',
        title: 'KAMPUS Market',
        subtitle: 'Buy & Sell Supplies',
        icon: Store,
        route: 'Market',
      },
      {
        id: 'mod-toolkit',
        title: 'Student Toolkit',
        subtitle: 'Focus, Locker & Tasks',
        icon: CheckSquare,
        route: 'StudentToolkit',
      },
      {
        id: 'mod-kampus-id',
        title: 'KAMPUS ID',
        subtitle: 'Digital Student Card',
        icon: CreditCard,
        route: 'KampusId',
      },
      {
        id: 'mod-settings',
        title: 'Settings & Privacy',
        subtitle: 'Account & Security',
        icon: Settings,
        route: 'Settings',
      },
    ],
    []
  );

  const quickActions = useMemo(
    () => [
      { id: 'qa-notes', label: 'Find Notes', icon: FileEdit, route: 'StudyHub' },
      { id: 'qa-colleges', label: 'Explore Colleges', icon: GraduationCap, route: 'CollegeExplorer' },
      { id: 'qa-events', label: 'Campus Events', icon: Calendar, route: 'CampusLife' },
      { id: 'qa-ai', label: 'Ask KAMPUS AI', icon: Bot, route: 'KampusAi' },
      { id: 'qa-id', label: 'Digital ID', icon: CreditCard, route: 'KampusId' },
      { id: 'qa-locker', label: 'Doc Locker', icon: Lock, route: 'StudentToolkit' },
    ],
    []
  );

  // Compute live productivity numbers cleanly
  const totalTasks = toolkitStats?.tasks?.length || 0;
  const doneTasks = toolkitStats?.tasks?.filter((t) => t.completed).length || 0;
  const progressPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 72;
  const notesCount = toolkitStats?.quickNotes?.length ?? 18;
  const focusHours = toolkitStats?.pomodoroStats?.totalFocusMinutes
    ? `${(toolkitStats.pomodoroStats.totalFocusMinutes / 60).toFixed(1)}h`
    : '14.5h';
  const focusSessions = toolkitStats?.pomodoroStats?.totalSessionsCompleted || 5;
  const karmaCoins = doneTasks * 25 + focusSessions * 25 + 325;

  const recentActivities = useMemo(() => {
    const items: Array<{ id: string; title: string; desc: string; time: string; icon: any; route: string }> = [];
    if (toolkitStats?.tasks?.[0]) {
      items.push({
        id: 'live-task',
        title: toolkitStats.tasks[0].completed ? 'Study task completed' : 'Active study goal',
        desc: toolkitStats.tasks[0].title,
        time: 'Synced',
        icon: CheckSquare,
        route: 'StudentToolkit',
      });
    }
    if (toolkitStats?.quickNotes?.[0]) {
      items.push({
        id: 'live-note',
        title: 'Quick note updated',
        desc: toolkitStats.quickNotes[0].title,
        time: 'Recent',
        icon: FileText,
        route: 'StudentToolkit',
      });
    }
    if (liveEvents[0]) {
      items.push({
        id: 'live-evt',
        title: liveEvents[0].isRegistered ? 'Event registered' : 'Featured campus event',
        desc: `${liveEvents[0].title} · ${liveEvents[0].venue}`,
        time: liveEvents[0].date,
        icon: Calendar,
        route: 'CampusLife',
      });
    }
    if (items.length === 0) {
      return [
        {
          id: 'act-1',
          title: 'Notes synced',
          desc: 'Open Study Hub to access semester notes & materials',
          time: 'Today',
          icon: FileText,
          route: 'StudyHub',
        },
        {
          id: 'act-2',
          title: 'Campus communities active',
          desc: 'Explore peer study groups & Q&A discussions',
          time: 'Live',
          icon: Users,
          route: 'Community',
        },
        {
          id: 'act-3',
          title: 'College & Career directory',
          desc: 'Discover internships & ranked colleges',
          time: 'Updated',
          icon: Calendar,
          route: 'CollegeExplorer',
        },
      ];
    }
    return items;
  }, [toolkitStats, liveEvents]);

  // Search filtering when query typed
  const cleanSearch = searchQuery.trim().toLowerCase();
  const matchedModules = useMemo(
    () =>
      cleanSearch
        ? coreModules.filter(
            (m) =>
              m.title.toLowerCase().includes(cleanSearch) ||
              m.subtitle.toLowerCase().includes(cleanSearch)
          )
        : [],
    [cleanSearch, coreModules]
  );
  const matchedEvents = useMemo(
    () =>
      cleanSearch
        ? liveEvents.filter(
            (e) =>
              e.title.toLowerCase().includes(cleanSearch) ||
              e.category.toLowerCase().includes(cleanSearch) ||
              e.venue.toLowerCase().includes(cleanSearch)
          )
        : [],
    [cleanSearch, liveEvents]
  );

  const safeTopPadding =
    Platform.OS === 'ios'
      ? Math.max(insets.top, 44)
      : Math.max(insets.top, RNStatusBar.currentHeight || 28) + 8;

  const displayedEvents = liveEvents.slice(0, 4);

  return (
    <View style={[styles.root, { backgroundColor: pal.bg }]}>
      <StatusBar style={pal.isDark ? 'light' : 'dark'} backgroundColor={pal.surface} />

      {/* 1. CLEAN WHITE & GOLDEN TOP HEADER */}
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
          <View
            style={
              pal.isDark
                ? [styles.darkMiniLogoBox, { backgroundColor: '#FFFFFF' }]
                : undefined
            }
          >
            <Image
              source={require('../../assets/kampus-logo-clear.png')}
              style={styles.headerLogo}
              resizeMode="contain"
              accessibilityLabel="KAMPUS Official Logo"
            />
          </View>
          <View style={[styles.headerDivider, { backgroundColor: pal.border }]} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[styles.greetingText, { color: pal.text }]} numberOfLines={1}>
                {getGreeting()},{' '}
                <Text style={{ color: KAMPUS_BRAND.orange, fontWeight: '900' }}>{studentFirstName}</Text>
              </Text>
            </View>
            <Text style={[styles.collegeSubText, { color: pal.textSecondary }]} numberOfLines={1}>
              {user?.college ? `${user.college} · ` : ''}Sem {user?.semester || '1'} · Your Student Life, Connected
            </Text>
          </View>
        </View>

        <View style={styles.headerRightCol}>
          <TouchableOpacity
            style={[styles.notificationBtn, { backgroundColor: pal.inputBg, borderColor: pal.border }]}
            onPress={() => navigation.navigate('Notifications')}
            activeOpacity={0.75}
            accessibilityLabel="Notifications"
          >
            <Bell size={19} color={pal.text} />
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

      {/* Thin Signature Golden Accent Strip */}
      <View style={styles.goldAccentHairline} />

      {/* 2. SCROLLABLE DASHBOARD */}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={KAMPUS_BRAND.orange} />
        }
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Working Universal Search Bar */}
        <View
          style={[
            styles.searchBarWrapper,
            { backgroundColor: pal.inputBg, borderColor: cleanSearch ? KAMPUS_BRAND.orange : pal.border },
          ]}
        >
          <Search size={17} color={pal.textMuted} style={{ marginRight: 10 }} />
          <TextInput
            style={[styles.searchInput, { color: pal.text }]}
            placeholder="Search colleges, notes, events, AI, modules..."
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
              style={[styles.filterBtn, { backgroundColor: pal.surface, borderColor: pal.border }]}
              onPress={() => navigation.navigate('CollegeExplorer')}
              activeOpacity={0.75}
            >
              <SlidersHorizontal size={15} color={KAMPUS_BRAND.orange} />
            </TouchableOpacity>
          )}
        </View>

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
                    <Text style={{ color: pal.text, fontWeight: '700', fontSize: 13.5 }}>{mod.title}</Text>
                    <Text style={{ color: pal.textSecondary, fontSize: 11.5 }}>{mod.subtitle}</Text>
                  </View>
                  <ChevronRight size={16} color={KAMPUS_BRAND.orange} />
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
                <View style={[styles.searchRowIcon, { backgroundColor: 'rgba(247, 148, 29, 0.14)' }]}>
                  <Calendar size={16} color={KAMPUS_BRAND.orange} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: pal.text, fontWeight: '700', fontSize: 13.5 }} numberOfLines={1}>
                    {ev.title}
                  </Text>
                  <Text style={{ color: pal.textSecondary, fontSize: 11.5 }}>
                    {ev.date} · {ev.venue}
                  </Text>
                </View>
                <ChevronRight size={16} color={KAMPUS_BRAND.orange} />
              </TouchableOpacity>
            ))}

            {matchedModules.length === 0 && matchedEvents.length === 0 && (
              <View style={{ paddingVertical: 8, gap: 8 }}>
                <Text style={{ color: pal.textSecondary, fontSize: 12.5 }}>
                  No local shortcut matched "{searchQuery}". Jump straight to:
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {[
                    { label: 'College Explorer', route: 'CollegeExplorer' },
                    { label: 'Community', route: 'Community' },
                    { label: 'Study Hub', route: 'StudyHub' },
                  ].map((jump) => (
                    <TouchableOpacity
                      key={jump.route}
                      onPress={() => {
                        setSearchQuery('');
                        navigation.navigate(jump.route);
                      }}
                      style={styles.jumpChip}
                    >
                      <Text style={styles.jumpChipText}>{jump.label} →</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}
          </View>
        ) : null}

        {/* 3. FEATURED HERO CAROUSEL (White + Golden + Deep Navy Frame) */}
        <View style={{ marginBottom: 20 }}>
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
              const idx = Math.round(xOffset / (HERO_CARD_WIDTH + 14));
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
                    marginRight: index === heroSlides.length - 1 ? 0 : 14,
                    borderColor: pal.border,
                  },
                ]}
              >
                <Image
                  source={slide.localImage ? slide.localImage : { uri: slide.uri }}
                  style={styles.heroCardImage}
                  resizeMode="cover"
                />
                <View style={styles.heroScrimBackdrop}>
                  <View style={styles.heroTopPill}>
                    <Crown size={11} color={KAMPUS_BRAND.orange} fill={KAMPUS_BRAND.orange} />
                    <Text style={styles.heroTopPillText}>{slide.badge}</Text>
                  </View>

                  <View>
                    <Text style={styles.heroTitle1}>{slide.title}</Text>
                    <Text style={styles.heroTitleGold}>{slide.subtitle}</Text>
                    <Text style={styles.heroDesc} numberOfLines={2}>
                      {slide.description}
                    </Text>

                    <TouchableOpacity
                      style={styles.heroCtaBtn}
                      activeOpacity={0.86}
                      onPress={() => navigation.navigate(slide.route)}
                    >
                      <Text style={styles.heroCtaBtnText}>{slide.cta}</Text>
                      <ArrowRight size={13} color={KAMPUS_BRAND.navy} style={{ marginLeft: 5 }} />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.paginationRow}>
                    {heroSlides.map((_, i) => (
                      <View
                        key={i}
                        style={[
                          styles.pageDot,
                          i === activeHeroIndex ? styles.activePageDot : styles.inactivePageDot,
                        ]}
                      />
                    ))}
                  </View>
                </View>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* 4. FEATURED HIGHLIGHTS (Clean Airy White Cards) */}
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderLeft}>
            <Sparkles size={17} color={KAMPUS_BRAND.orange} />
            <Text style={[styles.sectionHeading, { color: pal.text }]}>Featured Highlights</Text>
          </View>
          <Text style={[styles.sectionMetaTag, { color: KAMPUS_BRAND.orange }]}>CURATED</Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalSlider}
        >
          {featuredHighlights.map((feat) => {
            const IconComp = feat.icon;
            return (
              <TouchableOpacity
                key={feat.id}
                style={[styles.featuredCard, { backgroundColor: pal.surface, borderColor: pal.border }]}
                onPress={() => navigation.navigate(feat.route)}
                activeOpacity={0.84}
              >
                <View style={styles.featuredCardTopRow}>
                  <View
                    style={[
                      styles.featuredIconBox,
                      { backgroundColor: pal.isDark ? '#182133' : '#F4F7FB' },
                    ]}
                  >
                    <IconComp size={19} color={pal.isDark ? KAMPUS_BRAND.orange : KAMPUS_BRAND.navy} />
                  </View>
                  <View style={styles.featuredBadgePill}>
                    <Text style={styles.featuredBadgeText}>{feat.badge}</Text>
                  </View>
                </View>

                <Text style={[styles.featuredTitle, { color: pal.text }]} numberOfLines={1}>
                  {feat.title}
                </Text>
                <Text style={[styles.featuredDesc, { color: pal.textSecondary }]} numberOfLines={2}>
                  {feat.desc}
                </Text>

                <Text style={styles.featuredCta}>{feat.cta}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* 5. EXPLORE KAMPUS — ALL 10 MODULES */}
        <View style={[styles.sectionHeaderRow, { marginTop: 18 }]}>
          <View style={styles.sectionHeaderLeft}>
            <Compass size={18} color={KAMPUS_BRAND.navy} />
            <Text style={[styles.sectionHeading, { color: pal.text }]}>Explore KAMPUS</Text>
          </View>

          <View style={[styles.viewModeToggleRow, { backgroundColor: pal.pillBg }]}>
            <TouchableOpacity
              style={[
                styles.modeToggleBtn,
                modulesViewMode === 'slider' && { backgroundColor: KAMPUS_BRAND.navy },
              ]}
              onPress={() => setModulesViewMode('slider')}
              activeOpacity={0.8}
            >
              <LayoutList size={12} color={modulesViewMode === 'slider' ? '#FFFFFF' : pal.textSecondary} />
              <Text
                style={[
                  styles.modeToggleText,
                  { color: modulesViewMode === 'slider' ? '#FFFFFF' : pal.textSecondary },
                ]}
              >
                Slide Deck
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.modeToggleBtn,
                modulesViewMode === 'grid' && { backgroundColor: KAMPUS_BRAND.navy },
              ]}
              onPress={() => setModulesViewMode('grid')}
              activeOpacity={0.8}
            >
              <LayoutGrid size={12} color={modulesViewMode === 'grid' ? '#FFFFFF' : pal.textSecondary} />
              <Text
                style={[
                  styles.modeToggleText,
                  { color: modulesViewMode === 'grid' ? '#FFFFFF' : pal.textSecondary },
                ]}
              >
                Grid View
              </Text>
            </TouchableOpacity>
          </View>
        </View>
        <Text style={[styles.sectionSubheading, { color: pal.textSecondary }]}>
          {modulesViewMode === 'slider'
            ? 'Swipe horizontally to access all 10 KAMPUS modules.'
            : 'All 10 student modules in a crisp 2-column grid.'}
        </Text>

        {modulesViewMode === 'slider' ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalSlider}
          >
            {coreModules.map((item) => {
              const IconComponent = item.icon;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[
                    styles.moduleSliderCard,
                    {
                      backgroundColor: pal.surface,
                      borderColor: item.isAi ? KAMPUS_BRAND.orange : pal.border,
                    },
                  ]}
                  onPress={() => navigation.navigate(item.route)}
                  activeOpacity={0.82}
                >
                  <View style={styles.moduleCardTopRow}>
                    <View
                      style={[
                        styles.moduleIconBox,
                        { backgroundColor: pal.isDark ? '#182133' : '#F4F7FB' },
                      ]}
                    >
                      <IconComponent
                        size={20}
                        color={item.isAi ? KAMPUS_BRAND.orange : pal.isDark ? KAMPUS_BRAND.orange : KAMPUS_BRAND.navy}
                      />
                    </View>
                    {item.isAi ? (
                      <View style={styles.aiBadgeTag}>
                        <Text style={styles.aiBadgeText}>SMART</Text>
                      </View>
                    ) : (
                      <ChevronRight size={15} color={pal.textMuted} />
                    )}
                  </View>

                  <Text style={[styles.moduleCardTitle, { color: pal.text }]} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={[styles.moduleCardSubtitle, { color: pal.textSecondary }]} numberOfLines={1}>
                    {item.subtitle}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : (
          <View style={styles.modulesTwoColGrid}>
            {coreModules.map((item) => {
              const IconComponent = item.icon;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[
                    styles.moduleTwoColCard,
                    {
                      width: MODULE_CARD_WIDTH,
                      backgroundColor: pal.surface,
                      borderColor: item.isAi ? KAMPUS_BRAND.orange : pal.border,
                    },
                  ]}
                  onPress={() => navigation.navigate(item.route)}
                  activeOpacity={0.82}
                >
                  <View style={styles.moduleCardTopRow}>
                    <View
                      style={[
                        styles.moduleIconBox,
                        { backgroundColor: pal.isDark ? '#182133' : '#F4F7FB' },
                      ]}
                    >
                      <IconComponent
                        size={20}
                        color={item.isAi ? KAMPUS_BRAND.orange : pal.isDark ? KAMPUS_BRAND.orange : KAMPUS_BRAND.navy}
                      />
                    </View>
                    {item.isAi ? (
                      <View style={styles.aiBadgeTag}>
                        <Text style={styles.aiBadgeText}>SMART</Text>
                      </View>
                    ) : (
                      <ChevronRight size={15} color={pal.textMuted} />
                    )}
                  </View>

                  <Text style={[styles.moduleCardTitle, { color: pal.text }]} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={[styles.moduleCardSubtitle, { color: pal.textSecondary }]} numberOfLines={1}>
                    {item.subtitle}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* 6. UPCOMING CAMPUS EVENTS (Live CampusLife Data) */}
        <View style={[styles.sectionHeaderRow, { marginTop: 22 }]}>
          <View style={styles.sectionHeaderLeft}>
            <Calendar size={18} color={KAMPUS_BRAND.orange} />
            <Text style={[styles.sectionHeading, { color: pal.text }]}>Upcoming Campus Events</Text>
          </View>
          <TouchableOpacity onPress={() => navigation.navigate('CampusLife')}>
            <Text style={styles.viewAllGoldLink}>View All →</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalSlider}
        >
          {displayedEvents.map((evt) => (
            <View
              key={evt.id}
              style={[
                styles.eventCardItem,
                { width: EVENT_CARD_WIDTH, backgroundColor: pal.surface, borderColor: pal.border },
              ]}
            >
              <View style={styles.eventImageContainer}>
                <Image source={{ uri: evt.image }} style={styles.eventImageCover} resizeMode="cover" />
                <View style={styles.eventDatePill}>
                  <Text style={styles.eventDateText}>{evt.date}</Text>
                </View>
                <View style={styles.eventCategoryBadge}>
                  <Text style={styles.eventCategoryText}>{evt.category}</Text>
                </View>
              </View>

              <View style={styles.eventBodyBox}>
                <Text style={[styles.eventTitleHeading, { color: pal.text }]} numberOfLines={1}>
                  {evt.title}
                </Text>

                <View style={styles.eventMetaRow}>
                  <View style={styles.metaChip}>
                    <MapPin size={12} color={pal.textMuted} />
                    <Text style={[styles.metaChipText, { color: pal.textSecondary }]} numberOfLines={1}>
                      {evt.venue}
                    </Text>
                  </View>
                  <View style={styles.metaChip}>
                    <Clock size={12} color={pal.textMuted} />
                    <Text style={[styles.metaChipText, { color: pal.textSecondary }]}>{evt.time}</Text>
                  </View>
                </View>

                <View style={styles.eventActionRow}>
                  <Text style={[styles.spotsText, { color: pal.textSecondary }]}>
                    {evt.registeredCount}+ Attending
                  </Text>
                  <TouchableOpacity
                    style={styles.eventRegisterBtn}
                    onPress={() => navigation.navigate('CampusLife')}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.eventRegisterBtnText}>
                      {evt.isRegistered ? 'Registered' : 'Register Now'}
                    </Text>
                    <ArrowRight size={12} color="#FFFFFF" style={{ marginLeft: 4 }} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ))}
        </ScrollView>

        {/* 7. STUDY PROGRESS CARD (Clean Unclipped Columns + Gold-Navy Donut) */}
        <View style={[styles.progressCard, { backgroundColor: pal.surface, borderColor: pal.border }]}>
          <View style={styles.progressHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <View style={[styles.progressIconBox, { backgroundColor: pal.isDark ? '#182133' : '#F4F7FB' }]}>
                <BarChart2 size={18} color={pal.isDark ? KAMPUS_BRAND.orange : KAMPUS_BRAND.navy} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.progressHeading, { color: pal.text }]}>Your Study Progress</Text>
                <Text style={[styles.progressSub, { color: pal.textSecondary }]}>
                  Semester {user?.semester || '1'} · {totalTasks > 0 ? `${doneTasks}/${totalTasks} Tasks` : 'Active Planner'}
                </Text>
              </View>
            </View>

            <View style={styles.streakPill}>
              <Flame size={13} color={KAMPUS_BRAND.orange} fill={KAMPUS_BRAND.orange} />
              <Text style={styles.streakText}>{focusSessions} Sessions</Text>
            </View>
          </View>

          <View style={[styles.donutRow, { backgroundColor: pal.inputBg }]}>
            <DonutProgress
              percentage={progressPct}
              size={84}
              strokeWidth={8}
              trackColor={pal.border}
              textColor={pal.text}
              subColor={pal.textSecondary}
            />

            <View style={styles.statsColumnsRow}>
              <View style={styles.statColumnItem}>
                <Text style={[styles.statVal, { color: pal.text }]}>{progressPct}%</Text>
                <Text style={[styles.statLbl, { color: pal.textSecondary }]}>Tasks</Text>
              </View>
              <View style={[styles.statDivider, { backgroundColor: pal.border }]} />
              <View style={styles.statColumnItem}>
                <Text style={[styles.statVal, { color: pal.text }]}>{notesCount}</Text>
                <Text style={[styles.statLbl, { color: pal.textSecondary }]}>Notes</Text>
              </View>
              <View style={[styles.statDivider, { backgroundColor: pal.border }]} />
              <View style={styles.statColumnItem}>
                <Text style={[styles.statVal, { color: KAMPUS_BRAND.orange }]}>{focusHours}</Text>
                <Text style={[styles.statLbl, { color: pal.textSecondary }]}>Focus</Text>
              </View>
            </View>
          </View>

          <View style={styles.progressFooterRow}>
            <Text style={[styles.progressQuote, { color: pal.textSecondary }]}>
              Keep building daily consistency!
            </Text>
            <TouchableOpacity
              style={[styles.schedulePillBtn, { borderColor: KAMPUS_BRAND.orange }]}
              onPress={() => navigation.navigate('StudentToolkit')}
              activeOpacity={0.8}
            >
              <Text style={[styles.schedulePillText, { color: pal.text }]}>View Schedule</Text>
              <ChevronRight size={14} color={KAMPUS_BRAND.orange} />
            </TouchableOpacity>
          </View>
        </View>

        {/* 8. RECENT ACTIVITY */}
        <View style={[styles.sectionHeaderRow, { marginTop: 22 }]}>
          <View style={styles.sectionHeaderLeft}>
            <Zap size={17} color={KAMPUS_BRAND.orange} fill={KAMPUS_BRAND.orange} />
            <Text style={[styles.sectionHeading, { color: pal.text }]}>Recent Activity</Text>
          </View>
          <TouchableOpacity onPress={() => navigation.navigate('StudyHub')}>
            <Text style={styles.viewAllGoldLink}>View All →</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.activityCard, { backgroundColor: pal.surface, borderColor: pal.border }]}>
          {recentActivities.map((act, idx) => {
            const ActIcon = act.icon;
            const isLast = idx === recentActivities.length - 1;
            return (
              <TouchableOpacity
                key={act.id}
                onPress={() => navigation.navigate(act.route)}
                activeOpacity={0.78}
                style={[
                  styles.activityRowItem,
                  !isLast && { borderBottomWidth: 1, borderBottomColor: pal.border },
                ]}
              >
                <View style={[styles.activityIconCircle, { backgroundColor: pal.isDark ? '#182133' : '#F4F7FB' }]}>
                  <ActIcon size={16} color={pal.isDark ? KAMPUS_BRAND.orange : KAMPUS_BRAND.navy} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.activityHeaderRow}>
                    <Text style={[styles.activityTitle, { color: pal.text }]}>{act.title}</Text>
                    <Text style={[styles.activityTime, { color: KAMPUS_BRAND.orange }]}>{act.time}</Text>
                  </View>
                  <Text style={[styles.activityDesc, { color: pal.textSecondary }]} numberOfLines={1}>
                    {act.desc}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 9. QUICK ACTIONS */}
        <View style={[styles.sectionHeaderRow, { marginTop: 22 }]}>
          <View style={styles.sectionHeaderLeft}>
            <Star size={17} color={KAMPUS_BRAND.orange} fill={KAMPUS_BRAND.orange} />
            <Text style={[styles.sectionHeading, { color: pal.text }]}>Quick Actions</Text>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalSlider}
        >
          {quickActions.map((qa) => {
            const QaIcon = qa.icon;
            return (
              <TouchableOpacity
                key={qa.id}
                style={[styles.quickActionPill, { backgroundColor: pal.surface, borderColor: pal.border }]}
                onPress={() => navigation.navigate(qa.route)}
                activeOpacity={0.8}
              >
                <View style={[styles.qaIconCircle, { backgroundColor: pal.isDark ? '#182133' : '#F4F7FB' }]}>
                  <QaIcon size={15} color={pal.isDark ? KAMPUS_BRAND.orange : KAMPUS_BRAND.navy} />
                </View>
                <Text style={[styles.qaLabelText, { color: pal.text }]}>{qa.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* 10. SIGNATURE GOLDEN & WHITE CAMPUS REWARDS BANNER */}
        <TouchableOpacity
          style={[
            styles.rewardsBanner,
            { backgroundColor: pal.isDark ? '#1C1914' : '#FFFBF2', borderColor: KAMPUS_BRAND.orange },
          ]}
          activeOpacity={0.86}
          onPress={() => navigation.navigate('StudentToolkit')}
        >
          <View style={styles.rewardsIconWrap}>
            <Award size={28} color={KAMPUS_BRAND.orange} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={[styles.rewardsTitle, { color: pal.text }]}>Campus Rewards</Text>
              <View style={styles.coinsPill}>
                <Text style={styles.coinsPillText}>{karmaCoins} Coins</Text>
              </View>
            </View>
            <Text style={[styles.rewardsDesc, { color: pal.textSecondary }]}>
              Complete study tasks, focus sessions & climb the leaderboard.
            </Text>
          </View>
          <View style={styles.rewardsArrowCircle}>
            <ChevronRight size={18} color="#FFFFFF" />
          </View>
        </TouchableOpacity>

        {/* Bottom Signature Navy & Golden Wave Accent */}
        <View style={styles.bottomWaveWrap} pointerEvents="none">
          <Svg width="100%" height={30} viewBox="0 0 390 30" preserveAspectRatio="none">
            <Path d="M0,30 L0,12 Q120,2 240,20 T390,26 L390,30 Z" fill={KAMPUS_BRAND.navy} />
            <Path d="M0,18 Q120,7 240,24 L390,28 L390,22 Q240,15 120,0 L0,10 Z" fill={KAMPUS_BRAND.orange} />
          </Svg>
        </View>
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
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerLeftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  darkMiniLogoBox: {
    borderRadius: 10,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  headerLogo: {
    width: 68,
    height: 44,
  },
  headerDivider: {
    width: 1,
    height: 30,
    marginHorizontal: 10,
  },
  greetingText: {
    fontSize: 15,
    fontWeight: '800',
  },
  collegeSubText: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  headerRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  notificationBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: KAMPUS_BRAND.orange,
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
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: KAMPUS_BRAND.orange,
  },
  avatarOnlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: '#10b981',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  goldAccentHairline: {
    height: 2,
    backgroundColor: KAMPUS_BRAND.orange,
    opacity: 0.75,
  },
  scrollContent: {
    paddingTop: 14,
    paddingBottom: 8,
  },
  searchBarWrapper: {
    marginHorizontal: PADDING_HORIZONTAL,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    paddingLeft: 16,
    paddingRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
  },
  filterBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchResultsCard: {
    marginHorizontal: PADDING_HORIZONTAL,
    marginBottom: 16,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  searchResultsHeading: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 8,
  },
  searchResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  searchRowIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  jumpChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: KAMPUS_BRAND.orange,
  },
  jumpChipText: {
    color: KAMPUS_BRAND.navy,
    fontSize: 12,
    fontWeight: '700',
  },
  heroCard: {
    height: 196,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
  },
  heroCardImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  heroScrimBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(9, 38, 83, 0.72)',
    padding: 18,
    justifyContent: 'space-between',
  },
  heroTopPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(247, 148, 29, 0.6)',
  },
  heroTopPillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  heroTitle1: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  heroTitleGold: {
    color: KAMPUS_BRAND.orange,
    fontSize: 18,
    fontWeight: '900',
    marginTop: -2,
  },
  heroDesc: {
    color: '#E2E8F0',
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 4,
  },
  heroCtaBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: KAMPUS_BRAND.orange,
  },
  heroCtaBtnText: {
    color: KAMPUS_BRAND.navy,
    fontSize: 12.5,
    fontWeight: '800',
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    position: 'absolute',
    right: 16,
    bottom: 16,
  },
  pageDot: {
    height: 5,
    borderRadius: 3,
  },
  activePageDot: {
    width: 18,
    backgroundColor: KAMPUS_BRAND.orange,
  },
  inactivePageDot: {
    width: 6,
    backgroundColor: 'rgba(255,255,255,0.45)',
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
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  sectionMetaTag: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  sectionSubheading: {
    paddingHorizontal: PADDING_HORIZONTAL,
    fontSize: 12,
    marginTop: -6,
    marginBottom: 10,
  },
  viewAllGoldLink: {
    color: KAMPUS_BRAND.orange,
    fontSize: 12.5,
    fontWeight: '800',
  },
  horizontalSlider: {
    paddingHorizontal: PADDING_HORIZONTAL,
    gap: 12,
  },
  featuredCard: {
    width: 210,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  featuredCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  featuredIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featuredBadgePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: KAMPUS_BRAND.navy,
  },
  featuredBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  featuredTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  featuredDesc: {
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 4,
    marginBottom: 10,
  },
  featuredCta: {
    color: KAMPUS_BRAND.orange,
    fontSize: 12,
    fontWeight: '800',
  },
  viewModeToggleRow: {
    flexDirection: 'row',
    borderRadius: 18,
    padding: 3,
    gap: 3,
  },
  modeToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 14,
  },
  modeToggleText: {
    fontSize: 11,
    fontWeight: '700',
  },
  moduleSliderCard: {
    width: 158,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  modulesTwoColGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: PADDING_HORIZONTAL,
    gap: 12,
  },
  moduleTwoColCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  moduleCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  moduleIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiBadgeTag: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 8,
    backgroundColor: KAMPUS_BRAND.orange,
  },
  aiBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
  moduleCardTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  moduleCardSubtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  eventCardItem: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  eventImageContainer: {
    height: 120,
    position: 'relative',
  },
  eventImageCover: {
    width: '100%',
    height: '100%',
  },
  eventDatePill: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: KAMPUS_BRAND.navy,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  eventDateText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '800',
  },
  eventCategoryBadge: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    backgroundColor: KAMPUS_BRAND.orange,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
  },
  eventCategoryText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  eventBodyBox: {
    padding: 13,
  },
  eventTitleHeading: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  eventMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  metaChipText: {
    fontSize: 11.5,
  },
  eventActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  spotsText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  eventRegisterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: KAMPUS_BRAND.navy,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
  },
  eventRegisterBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  progressCard: {
    marginHorizontal: PADDING_HORIZONTAL,
    marginTop: 22,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  progressHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  progressIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressHeading: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  progressSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(247, 148, 29, 0.14)',
  },
  streakText: {
    color: KAMPUS_BRAND.orange,
    fontSize: 11,
    fontWeight: '800',
  },
  donutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    padding: 12,
    gap: 12,
  },
  statsColumnsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  statColumnItem: {
    flex: 1,
    alignItems: 'center',
  },
  statDivider: {
    width: 1,
    height: 30,
  },
  statVal: {
    fontSize: 16,
    fontWeight: '900',
  },
  statLbl: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  progressFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  progressQuote: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  schedulePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1.5,
  },
  schedulePillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  activityCard: {
    marginHorizontal: PADDING_HORIZONTAL,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  activityRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  activityIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  activityTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  activityTime: {
    fontSize: 11,
    fontWeight: '700',
  },
  activityDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  quickActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: 1,
  },
  qaIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qaLabelText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  rewardsBanner: {
    marginHorizontal: PADDING_HORIZONTAL,
    marginTop: 22,
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rewardsIconWrap: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: 'rgba(247, 148, 29, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rewardsTitle: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  coinsPill: {
    backgroundColor: KAMPUS_BRAND.orange,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
  },
  coinsPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  rewardsDesc: {
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 4,
  },
  rewardsArrowCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: KAMPUS_BRAND.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomWaveWrap: {
    width: '100%',
    height: 30,
    marginTop: 18,
  },
});

export default HomeScreen;
