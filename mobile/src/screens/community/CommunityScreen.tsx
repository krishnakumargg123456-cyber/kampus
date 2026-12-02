import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  StatusBar as RNStatusBar,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import {
  Search,
  Bell,
  Plus,
  X,
  Shield,
  TrendingUp,
  WifiOff,
  Users,
  Sparkles,
  CheckCircle2,
  Trash2,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { BorderRadius } from '../../theme/tokens';
import { communityApi } from '../../services/communityApi';
import { notificationsApi } from '../../services/notificationsApi';
import { CommunityPostCard } from './CommunityPostCard';
import {
  PostComposerModal,
  CommentsAndQaModal,
  StudentProfileModal,
} from './CommunitySubModals';
import {
  CommunitiesAndStudyGroupsView,
  ConnectionsAndMessagesView,
} from './CommunitySubViews';
import type {
  CommunityGroup,
  CommunityPost,
  CommunityPostDraft,
  PublicStudentProfile,
  ReportReason,
  SafetyReport,
} from '../../../../src/types/community';

type CommunityTab =
  | 'For You'
  | 'Following'
  | 'My Communities'
  | 'Discover'
  | 'Questions'
  | 'Study Groups'
  | 'Projects'
  | 'Events'
  | 'Opportunities'
  | 'Saved'
  | 'People'
  | 'Messages';

const TABS: CommunityTab[] = [
  'For You',
  'Following',
  'My Communities',
  'Discover',
  'Questions',
  'Study Groups',
  'Projects',
  'Events',
  'Opportunities',
  'Saved',
  'People',
  'Messages',
];

const FEED_TAB_PARAM: Partial<Record<CommunityTab, string>> = {
  'For You': 'for-you',
  Following: 'following',
  'My Communities': 'my-communities',
  Discover: 'discover',
  Questions: 'questions',
  Projects: 'projects',
  Events: 'events',
  Opportunities: 'opportunities',
  Saved: 'saved',
};

const REPORT_REASONS: ReportReason[] = [
  'Spam',
  'Harassment',
  'Bullying',
  'Misleading information',
  'Inappropriate content',
  'Copyright violation',
  'Other',
];

export const CommunityScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { user, token } = useAuth();
  const navigation = useNavigation<any>();

  const topPadding =
    Math.max(insets.top, Platform.OS === 'android' ? RNStatusBar.currentHeight || 28 : 44) + 8;

  const currentUserId = user?.userId || '';
  const userName = user?.fullName || 'Campus Student';
  const userAvatar =
    user?.avatarUrl ||
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80';
  const userCourse = user?.course || 'Undergraduate';
  const userCollege = user?.college || 'Campus';
  const userSemester = user?.semester || 'Sem 4';

  const [activeTab, setActiveTab] = useState<CommunityTab>('For You');
  const [showDirectoryInCommunities, setShowDirectoryInCommunities] = useState(false);

  // Core synchronized state
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isOfflineCache, setIsOfflineCache] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const [communities, setCommunities] = useState<CommunityGroup[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [hasMorePosts, setHasMorePosts] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [loadingFeed, setLoadingFeed] = useState(false);

  const [drafts, setDrafts] = useState<CommunityPostDraft[]>([]);
  const [publicStudents, setPublicStudents] = useState<PublicStudentProfile[]>([]);
  const [followedIds, setFollowedIds] = useState<string[]>([]);
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [savedPostIds, setSavedPostIds] = useState<string[]>([]);
  const [trendingTags, setTrendingTags] = useState<Array<{ tag: string; count: number }>>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<
    Array<{ profile: PublicStudentProfile; score: number; reason: string }>
  >([]);

  // Search & Sort
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'top' | 'unanswered'>('recent');
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [searchResults, setSearchResults] = useState<{
    posts: CommunityPost[];
    communities: CommunityGroup[];
    students: PublicStudentProfile[];
  } | null>(null);

  // Modals
  const [composerVisible, setComposerVisible] = useState(false);
  const [editingPost, setEditingPost] = useState<CommunityPost | null>(null);
  const [activeCommentPost, setActiveCommentPost] = useState<CommunityPost | null>(null);
  const [activeProfile, setActiveProfile] = useState<PublicStudentProfile | null>(null);

  // Collab request modal
  const [collabTargetPost, setCollabTargetPost] = useState<CommunityPost | null>(null);
  const [collabMessage, setCollabMessage] = useState('');

  // Report modal
  const [reportTargetPost, setReportTargetPost] = useState<CommunityPost | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason>('Spam');
  const [reportDetails, setReportDetails] = useState('');

  // Moderation & Admin modal
  const [adminModalVisible, setAdminModalVisible] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminPasskey, setAdminPasskey] = useState('');
  const [adminReports, setAdminReports] = useState<SafetyReport[]>([]);
  const [adminLogs, setAdminLogs] = useState<any[]>([]);
  const [adminAnalytics, setAdminAnalytics] = useState({
    totalPosts: 0,
    totalCommunities: 0,
    totalStudents: 0,
    openReports: 0,
  });

  const loadBootstrap = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [boot, unread] = await Promise.all([
          communityApi.bootstrap(token, currentUserId),
          notificationsApi.getUnreadCount(token, currentUserId).catch(() => 0),
        ]);
        setCommunities(boot.communities || []);
        setPosts(boot.posts || []);
        setDrafts(boot.drafts || []);
        setPublicStudents(boot.publicStudents || []);
        setFollowedIds(boot.followedStudentIds || []);
        setBlockedIds(boot.blockedStudentIds || []);
        setSavedPostIds(boot.savedPostIds || []);
        setTrendingTags(boot.trendingTags || []);
        setRecentSearches(boot.recentSearches || []);
        setSuggestions(boot.suggestions || []);
        setIsAdmin(Boolean(boot.isAdmin));
        setIsOfflineCache(Boolean(boot.isOfflineCache));
        setUnreadNotifications(unread);
      } catch (err: any) {
        if (!silent) {
          Alert.alert('Community Sync', err.message || 'Could not refresh community feed.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, currentUserId]
  );

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const loadFeedForTab = useCallback(
    async (tab: CommunityTab, page = 1, append = false, sortOverride?: string, queryOverride?: string) => {
      const feedTab = FEED_TAB_PARAM[tab];
      if (!feedTab) return;
      setLoadingFeed(true);
      try {
        const res = await communityApi.fetchFeed(
          {
            tab: feedTab,
            q: (queryOverride ?? searchQuery).trim() || undefined,
            sort: sortOverride ?? sortBy,
            page,
            limit: 12,
          },
          token,
          currentUserId
        );
        setPosts((prev) => (append ? [...prev, ...res.posts] : res.posts));
        setHasMorePosts(res.page < res.totalPages);
        setCurrentPage(page);
      } catch {
        // Fallback to existing posts already in state if offline
      } finally {
        setLoadingFeed(false);
      }
    },
    [searchQuery, sortBy, token, currentUserId]
  );

  useEffect(() => {
    if (FEED_TAB_PARAM[activeTab] && !loading) {
      loadFeedForTab(activeTab, 1, false);
    }
  }, [activeTab, sortBy, loading, loadFeedForTab]);

  // Debounced Universal Search
  const handleSearchChange = (text: string) => {
    setSearchQuery(text);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    if (!text.trim()) {
      setSearchResults(null);
      if (FEED_TAB_PARAM[activeTab]) loadFeedForTab(activeTab, 1, false, sortBy, '');
      return;
    }
    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const res = await communityApi.searchUniversal(text.trim(), token, currentUserId);
        setSearchResults({
          posts: res.posts || [],
          communities: res.communities || [],
          students: res.students || [],
        });
        const cleanQ = text.trim();
        setRecentSearches((prev) => [cleanQ, ...prev.filter((x) => x !== cleanQ)].slice(0, 6));
      } catch {
        setSearchResults(null);
      }
    }, 320);
  };

  const myProfile = useMemo<PublicStudentProfile>(
    () =>
      publicStudents.find((p) => p.id === currentUserId) || {
        id: currentUserId || 'student_me',
        name: userName,
        college: userCollege,
        course: userCourse,
        semester: userSemester,
        avatarUrl: userAvatar,
        intro: 'KAMPUS student building, collaborating, and sharing notes.',
        skills: ['Problem Solving'],
        interests: ['Technology'],
        privacy: 'public',
        followerIds: [],
        followingIds: followedIds,
        isDemoProfile: false,
      },
    [publicStudents, currentUserId, userName, userCollege, userCourse, userSemester, userAvatar, followedIds]
  );

  // Handlers
  const handleReact = async (postId: string, reaction: 'like' | 'celebrate' | 'insightful' = 'like') => {
    try {
      const res = await communityApi.reactPost(postId, reaction, token, currentUserId);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, upvoterIds: res.upvoterIds, reactionMap: res.reactionMap }
            : p
        )
      );
    } catch (err: any) {
      Alert.alert('Reaction Error', err.message || 'Could not update reaction.');
    }
  };

  const handleToggleSave = async (postId: string) => {
    try {
      const res = await communityApi.toggleSavePost(postId, token, currentUserId);
      setSavedPostIds(res.savedPostIds || []);
    } catch (err: any) {
      Alert.alert('Bookmark Error', err.message || 'Could not save post.');
    }
  };

  const handleVotePoll = async (postId: string, optionId: string) => {
    try {
      const updatedPoll = await communityApi.votePoll(postId, optionId, token, currentUserId);
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, poll: updatedPoll } : p)));
    } catch (err: any) {
      Alert.alert('Poll Vote', err.message || 'Could not submit vote.');
    }
  };

  const handleRespondCollab = async (postId: string, reqUserId: string, status: 'Accepted' | 'Rejected') => {
    try {
      const projectDetails = await communityApi.respondCollaboration(
        postId,
        reqUserId,
        status,
        token,
        currentUserId
      );
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, projectDetails } : p)));
    } catch (err: any) {
      Alert.alert('Collaboration Error', err.message || 'Could not update collaboration request.');
    }
  };

  const handleSubmitCollab = async () => {
    if (!collabTargetPost) return;
    try {
      const projectDetails = await communityApi.requestCollaboration(
        collabTargetPost.id,
        userName,
        collabMessage.trim() || 'Interested in collaborating on this project!',
        token,
        currentUserId
      );
      setPosts((prev) =>
        prev.map((p) => (p.id === collabTargetPost.id ? { ...p, projectDetails } : p))
      );
      setCollabTargetPost(null);
      setCollabMessage('');
      Alert.alert('Request Sent', 'Your collaboration request has been sent to the project owner.');
    } catch (err: any) {
      Alert.alert('Request Failed', err.message || 'Could not send request.');
    }
  };

  const handleToggleEvent = async (postId: string, isRegistered: boolean) => {
    try {
      const eventDetails = await communityApi.toggleEventRegistration(
        postId,
        isRegistered,
        token,
        currentUserId
      );
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, eventDetails } : p)));
    } catch (err: any) {
      Alert.alert('Event Error', err.message || 'Could not update RSVP.');
    }
  };

  const handleDeletePost = (postId: string) => {
    Alert.alert('Delete Post', 'Permanently delete this post?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await communityApi.deletePost(postId, token, currentUserId);
            setPosts((prev) => prev.filter((p) => p.id !== postId));
          } catch (err: any) {
            Alert.alert('Delete Failed', err.message || 'Could not delete post.');
          }
        },
      },
    ]);
  };

  const handleHidePost = async (postId: string) => {
    try {
      await communityApi.setFeedPreference({ action: 'hide', postId }, token, currentUserId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch {}
  };

  const handleFollowTopic = async (topic: string) => {
    try {
      await communityApi.setFeedPreference({ action: 'follow-topic', topic }, token, currentUserId);
      Alert.alert('Topic Followed', `Your For You feed will prioritize ${topic}.`);
    } catch {}
  };

  const handleSubmitReport = async () => {
    if (!reportTargetPost) return;
    try {
      await communityApi.submitReport(
        {
          targetType: 'post',
          targetId: reportTargetPost.id,
          targetTitle: reportTargetPost.title,
          reason: reportReason,
          details: reportDetails.trim(),
        },
        token,
        currentUserId
      );
      setReportTargetPost(null);
      setReportDetails('');
      Alert.alert('Report Submitted', 'Thank you for keeping KAMPUS safe. Moderators have been notified.');
    } catch (err: any) {
      Alert.alert('Report Failed', err.message || 'Could not submit report.');
    }
  };

  const handleToggleFollow = async (targetUserId: string) => {
    try {
      const res = await communityApi.toggleFollow(targetUserId, token, currentUserId);
      setFollowedIds(res.followedStudentIds || []);
      if (res.status === 'requested') {
        Alert.alert('Follow Requested', 'Private profile follow request sent.');
      }
    } catch (err: any) {
      Alert.alert('Connection Error', err.message || 'Could not update follow status.');
    }
  };

  const handleToggleBlock = async (targetUserId: string) => {
    try {
      const res = await communityApi.toggleBlockUser(targetUserId, token, currentUserId);
      setBlockedIds(res.blockedStudentIds || []);
      setPosts((prev) => prev.filter((p) => !res.blockedStudentIds.includes(p.authorId)));
      setActiveProfile(null);
      Alert.alert('Safety Updated', 'Blocked user list updated.');
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not update block status.');
    }
  };

  const handleOpenAuthorProfile = (authorId: string) => {
    if (authorId === currentUserId) {
      setActiveProfile(myProfile);
      return;
    }
    const found = publicStudents.find((s) => s.id === authorId);
    if (found) {
      setActiveProfile(found);
      return;
    }
    const post = posts.find((p) => p.authorId === authorId);
    if (post) {
      setActiveProfile({
        id: authorId,
        name: post.authorName,
        college: post.authorCollege || 'KAMPUS Member',
        course: post.authorCourse || 'Undergraduate',
        semester: post.authorSemester || 'Sem 4',
        avatarUrl: post.authorAvatar,
        intro: 'Verified KAMPUS Community contributor.',
        skills: [],
        interests: [],
        privacy: 'public',
        followerIds: [],
        followingIds: [],
        isDemoProfile: false,
      });
    }
  };

  const handleStartDirectChat = async (targetUserId: string) => {
    try {
      await communityApi.openDirectConversation(targetUserId, token, currentUserId);
      setActiveProfile(null);
      setActiveTab('Messages');
    } catch (err: any) {
      Alert.alert('Messaging', err.message || 'Could not open conversation.');
    }
  };

  // Admin Moderation controls
  const openAdminConsole = async () => {
    setAdminModalVisible(true);
    if (isAdmin) {
      try {
        const q = await communityApi.getModerationQueue(token, currentUserId);
        setAdminReports(q.reports);
        setAdminLogs(q.auditLogs);
        setAdminAnalytics(q.analytics);
      } catch {}
    }
  };

  const handleAdminUnlock = async () => {
    try {
      const res = await communityApi.setAdminSession(adminPasskey.trim(), false, token, currentUserId);
      setIsAdmin(res.isAdmin);
      setAdminPasskey('');
      const q = await communityApi.getModerationQueue(token, currentUserId);
      setAdminReports(q.reports);
      setAdminLogs(q.auditLogs);
      setAdminAnalytics(q.analytics);
    } catch (err: any) {
      Alert.alert('Access Denied', err.message || 'Invalid moderator passkey.');
    }
  };

  const handleModerationAction = async (reportId: string, action: 'remove-content' | 'dismiss') => {
    try {
      const res = await communityApi.runModerationAction({ reportId, action }, token, currentUserId);
      setAdminReports(res.reports);
      setAdminLogs(res.auditLogs);
      if (action === 'remove-content') {
        loadFeedForTab(activeTab, 1, false);
      }
    } catch (err: any) {
      Alert.alert('Action Failed', err.message || 'Could not complete moderation action.');
    }
  };

  const isFeedTab = Boolean(FEED_TAB_PARAM[activeTab]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {/* Safe Area Top Header */}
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
          <TouchableOpacity
            onPress={() => setActiveProfile(myProfile)}
            style={styles.profileGreetRow}
            activeOpacity={0.8}
          >
            <Image source={{ uri: userAvatar }} style={styles.myAvatar} />
            <View>
              <Text style={[styles.headerTitle, { color: colors.text }]}>Community</Text>
              <Text style={[styles.headerSub, { color: colors.textMuted }]} numberOfLines={1}>
                {userName} · {userCollege}
              </Text>
            </View>
          </TouchableOpacity>

          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={openAdminConsole}
              style={[styles.iconBtn, { backgroundColor: colors.surfaceElevated }]}
              accessibilityLabel="Moderation and Admin"
            >
              <Shield size={18} color={isAdmin ? colors.success : colors.textSecondary} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                try {
                  navigation.navigate('Notifications');
                } catch {
                  Alert.alert('Notifications', 'Check the Home dashboard for latest alerts.');
                }
              }}
              style={[styles.iconBtn, { backgroundColor: colors.surfaceElevated }]}
              accessibilityLabel="Notifications"
            >
              <Bell size={18} color={colors.text} />
              {unreadNotifications > 0 && (
                <View style={[styles.badgeDot, { backgroundColor: colors.error }]}>
                  <Text style={styles.badgeText}>{unreadNotifications > 9 ? '9+' : unreadNotifications}</Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setEditingPost(null);
                setComposerVisible(true);
              }}
              style={[styles.createBtn, { backgroundColor: colors.primary }]}
              accessibilityLabel="Create Post"
            >
              <Plus size={16} color="#fff" />
              <Text style={styles.createBtnText}>Post</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Universal Search Bar */}
        <View style={[styles.searchBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
          <Search size={16} color={colors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={handleSearchChange}
            placeholder="Search posts, questions, clubs, projects, peers..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => handleSearchChange('')}>
              <X size={16} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {/* Horizontal Scrollable Primary Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsScroll}
        >
          {TABS.map((tab) => {
            const active = activeTab === tab;
            return (
              <TouchableOpacity
                key={tab}
                onPress={() => {
                  setActiveTab(tab);
                  setShowDirectoryInCommunities(false);
                }}
                style={[
                  styles.tabItem,
                  active && { borderBottomColor: colors.primary, borderBottomWidth: 2.5 },
                ]}
              >
                <Text
                  style={[
                    styles.tabText,
                    { color: active ? colors.primary : colors.textSecondary, fontWeight: active ? '800' : '600' },
                  ]}
                >
                  {tab}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Main Content */}
      <ScrollView
        contentContainerStyle={styles.scrollBody}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadBootstrap(true);
            }}
            tintColor={colors.primary}
          />
        }
      >
        {isOfflineCache && (
          <View style={[styles.offlineBanner, { backgroundColor: `${colors.warning}20`, borderColor: colors.warning }]}>
            <WifiOff size={15} color={colors.warning} />
            <Text style={{ color: colors.text, fontSize: 12, flex: 1 }}>
              Offline mode — showing saved community snapshot. Pull down to reconnect.
            </Text>
          </View>
        )}

        {/* Universal Search Results Mode */}
        {searchResults ? (
          <View>
            <Text style={[styles.sectionHeading, { color: colors.text }]}>
              Search Results ({searchResults.posts.length} posts · {searchResults.communities.length} groups ·{' '}
              {searchResults.students.length} peers)
            </Text>

            {searchResults.students.map((st) => (
              <TouchableOpacity
                key={st.id}
                onPress={() => setActiveProfile(st)}
                style={[styles.miniCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Image source={{ uri: st.avatarUrl }} style={styles.miniAvatar} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{st.name}</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                    {st.course} · {st.college}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}

            {searchResults.communities.map((g) => (
              <TouchableOpacity
                key={g.id}
                onPress={() => {
                  handleSearchChange('');
                  setActiveTab('Study Groups');
                }}
                style={[styles.miniCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Users size={18} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{g.name}</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }} numberOfLines={1}>
                    {g.description}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}

            {searchResults.posts.map((post) => (
              <CommunityPostCard
                key={post.id}
                post={post}
                currentUserId={currentUserId}
                isSaved={savedPostIds.includes(post.id)}
                onPressAuthor={handleOpenAuthorProfile}
                onReact={handleReact}
                onToggleSave={handleToggleSave}
                onOpenComments={setActiveCommentPost}
                onVotePoll={handleVotePoll}
                onRequestCollab={setCollabTargetPost}
                onRespondCollab={handleRespondCollab}
                onToggleEvent={handleToggleEvent}
                onEditPost={(p) => {
                  setEditingPost(p);
                  setComposerVisible(true);
                }}
                onDeletePost={handleDeletePost}
                onHidePost={handleHidePost}
                onReportPost={setReportTargetPost}
                onFollowTopic={handleFollowTopic}
              />
            ))}
          </View>
        ) : activeTab === 'Study Groups' ? (
          <CommunitiesAndStudyGroupsView
            mode="study-groups"
            groups={communities}
            currentUserId={currentUserId}
            token={token}
            onGroupUpdated={(g) => setCommunities((prev) => prev.map((x) => (x.id === g.id ? g : x)))}
            onGroupCreated={(g) => setCommunities((prev) => [g, ...prev])}
          />
        ) : activeTab === 'People' || activeTab === 'Messages' ? (
          <ConnectionsAndMessagesView
            subMode={activeTab === 'Messages' ? 'messages' : 'people'}
            currentUserId={currentUserId}
            userName={userName}
            suggestions={suggestions}
            profiles={publicStudents}
            followedIds={followedIds}
            token={token}
            onOpenProfile={setActiveProfile}
            onToggleFollow={handleToggleFollow}
          />
        ) : (
          <>
            {/* Directory Toggle on My Communities / Discover */}
            {(activeTab === 'My Communities' || activeTab === 'Discover') && (
              <View style={styles.dirToggleRow}>
                <TouchableOpacity
                  onPress={() => setShowDirectoryInCommunities(false)}
                  style={[
                    styles.dirPill,
                    {
                      backgroundColor: !showDirectoryInCommunities ? colors.primary : colors.surface,
                      borderColor: !showDirectoryInCommunities ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: !showDirectoryInCommunities ? '#fff' : colors.text, fontWeight: '700', fontSize: 12 }}>
                    Community Feed
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setShowDirectoryInCommunities(true)}
                  style={[
                    styles.dirPill,
                    {
                      backgroundColor: showDirectoryInCommunities ? colors.primary : colors.surface,
                      borderColor: showDirectoryInCommunities ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: showDirectoryInCommunities ? '#fff' : colors.text, fontWeight: '700', fontSize: 12 }}>
                    Browse & Create Communities ({communities.filter((c) => !c.isStudyGroup).length})
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {showDirectoryInCommunities && (activeTab === 'My Communities' || activeTab === 'Discover') ? (
              <CommunitiesAndStudyGroupsView
                mode="communities"
                groups={communities}
                currentUserId={currentUserId}
                token={token}
                onGroupUpdated={(g) => setCommunities((prev) => prev.map((x) => (x.id === g.id ? g : x)))}
                onGroupCreated={(g) => setCommunities((prev) => [g, ...prev])}
              />
            ) : (
              <>
                {/* Trending Tags & Sort Bar */}
                {trendingTags.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.trendingRow}
                  >
                    <View style={styles.trendingLabel}>
                      <TrendingUp size={13} color={colors.primary} />
                      <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '700' }}>
                        Trending:
                      </Text>
                    </View>
                    {trendingTags.slice(0, 6).map((t) => (
                      <TouchableOpacity
                        key={t.tag}
                        onPress={() => handleSearchChange(t.tag)}
                        style={[styles.trendChip, { backgroundColor: colors.surface, borderColor: colors.border }]}
                      >
                        <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
                          {t.tag} ({t.count})
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}

                {recentSearches.length > 0 && !searchQuery && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.trendingRow}
                  >
                    <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '600', alignSelf: 'center' }}>
                      Recent:
                    </Text>
                    {recentSearches.slice(0, 4).map((q) => (
                      <TouchableOpacity
                        key={q}
                        onPress={() => handleSearchChange(q)}
                        style={[styles.trendChip, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight }]}
                      >
                        <Text style={{ color: colors.textSecondary, fontSize: 11 }}>{q}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}

                {isFeedTab && (
                  <View style={styles.sortRow}>
                    <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '600' }}>Sort feed:</Text>
                    {(['recent', 'top', 'unanswered'] as const).map((s) => (
                      <TouchableOpacity
                        key={s}
                        onPress={() => setSortBy(s)}
                        style={[
                          styles.sortChip,
                          {
                            backgroundColor: sortBy === s ? `${colors.primary}20` : colors.surface,
                            borderColor: sortBy === s ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: sortBy === s ? colors.primary : colors.textSecondary,
                            fontSize: 11,
                            fontWeight: '700',
                            textTransform: 'capitalize',
                          }}
                        >
                          {s}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {loading || (loadingFeed && posts.length === 0) ? (
                  <View style={styles.centerBox}>
                    <ActivityIndicator size="large" color={colors.primary} />
                    <Text style={{ color: colors.textMuted, marginTop: 10, fontSize: 13 }}>
                      Loading campus community...
                    </Text>
                  </View>
                ) : posts.length === 0 ? (
                  <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Sparkles size={26} color={colors.primary} />
                    <Text style={[styles.emptyTitle, { color: colors.text }]}>
                      {activeTab === 'Following'
                        ? 'Follow peers to build your stream'
                        : activeTab === 'Saved'
                        ? 'No Saved Posts Yet'
                        : `Nothing in ${activeTab} right now`}
                    </Text>
                    <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                      {activeTab === 'Following'
                        ? 'Discover verified classmates from your branch and interests in the People tab.'
                        : 'Start a discussion, ask a technical question, or showcase a project.'}
                    </Text>
                    <TouchableOpacity
                      onPress={() => {
                        if (activeTab === 'Following') setActiveTab('People');
                        else {
                          setEditingPost(null);
                          setComposerVisible(true);
                        }
                      }}
                      style={[styles.emptyActionBtn, { backgroundColor: colors.primary }]}
                    >
                      <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>
                        {activeTab === 'Following' ? 'Explore Student Peers' : 'Create First Post'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <>
                    {posts.map((post) => (
                      <CommunityPostCard
                        key={post.id}
                        post={post}
                        currentUserId={currentUserId}
                        isSaved={savedPostIds.includes(post.id)}
                        onPressAuthor={handleOpenAuthorProfile}
                        onReact={handleReact}
                        onToggleSave={handleToggleSave}
                        onOpenComments={setActiveCommentPost}
                        onVotePoll={handleVotePoll}
                        onRequestCollab={setCollabTargetPost}
                        onRespondCollab={handleRespondCollab}
                        onToggleEvent={handleToggleEvent}
                        onEditPost={(p) => {
                          setEditingPost(p);
                          setComposerVisible(true);
                        }}
                        onDeletePost={handleDeletePost}
                        onHidePost={handleHidePost}
                        onReportPost={setReportTargetPost}
                        onFollowTopic={handleFollowTopic}
                      />
                    ))}

                    {hasMorePosts && (
                      <TouchableOpacity
                        onPress={() => loadFeedForTab(activeTab, currentPage + 1, true)}
                        disabled={loadingFeed}
                        style={[styles.loadMoreBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                      >
                        {loadingFeed ? (
                          <ActivityIndicator size="small" color={colors.primary} />
                        ) : (
                          <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
                            Load More Posts
                          </Text>
                        )}
                      </TouchableOpacity>
                    )}
                  </>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* Modals */}
      <PostComposerModal
        visible={composerVisible}
        editingPost={editingPost}
        communities={communities}
        drafts={drafts}
        token={token}
        userId={currentUserId}
        userName={userName}
        userAvatar={userAvatar}
        userCourse={userCourse}
        userCollege={userCollege}
        userSemester={userSemester}
        onClose={() => {
          setComposerVisible(false);
          setEditingPost(null);
        }}
        onPublished={(savedPost, isEdit) => {
          setPosts((prev) =>
            isEdit ? prev.map((p) => (p.id === savedPost.id ? savedPost : p)) : [savedPost, ...prev]
          );
        }}
        onDraftSaved={(d) => setDrafts((prev) => [d, ...prev])}
      />

      <CommentsAndQaModal
        visible={Boolean(activeCommentPost)}
        post={activeCommentPost}
        currentUserId={currentUserId}
        userName={userName}
        userAvatar={userAvatar}
        userCourse={userCourse}
        token={token}
        onClose={() => setActiveCommentPost(null)}
        onPostUpdated={(updated) => {
          setActiveCommentPost(updated);
          setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }}
      />

      <StudentProfileModal
        visible={Boolean(activeProfile)}
        profile={activeProfile}
        currentUserId={currentUserId}
        isFollowing={activeProfile ? followedIds.includes(activeProfile.id) : false}
        isBlocked={activeProfile ? blockedIds.includes(activeProfile.id) : false}
        token={token}
        onClose={() => setActiveProfile(null)}
        onProfileUpdated={(updated) => {
          setActiveProfile(updated);
          setPublicStudents((prev) =>
            prev.some((x) => x.id === updated.id)
              ? prev.map((x) => (x.id === updated.id ? updated : x))
              : [updated, ...prev]
          );
        }}
        onToggleFollow={handleToggleFollow}
        onToggleBlock={handleToggleBlock}
        onStartDirectChat={handleStartDirectChat}
      />

      {/* Project Collaboration Modal */}
      <Modal
        visible={Boolean(collabTargetPost)}
        transparent
        animationType="fade"
        onRequestClose={() => setCollabTargetPost(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.dialogCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.dialogTitle, { color: colors.text }]}>Request Project Collaboration</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4 }}>
              Project: {collabTargetPost?.title}
            </Text>
            <TextInput
              value={collabMessage}
              onChangeText={setCollabMessage}
              placeholder="Briefly share your skills or role (e.g. React Native UI, FastAPI backend)..."
              placeholderTextColor={colors.textMuted}
              multiline
              style={[styles.dialogInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
            />
            <View style={styles.dialogActions}>
              <TouchableOpacity onPress={() => setCollabTargetPost(null)} style={styles.dialogCancel}>
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSubmitCollab}
                style={[styles.dialogConfirm, { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: '#fff', fontWeight: '700' }}>Send Request</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Safety Report Modal */}
      <Modal
        visible={Boolean(reportTargetPost)}
        transparent
        animationType="fade"
        onRequestClose={() => setReportTargetPost(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.dialogCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.dialogTitle, { color: colors.text }]}>Report Post</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4, marginBottom: 10 }}>
              Select a safety reason for moderation review:
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {REPORT_REASONS.map((r) => (
                <TouchableOpacity
                  key={r}
                  onPress={() => setReportReason(r)}
                  style={[
                    styles.reasonChip,
                    {
                      backgroundColor: reportReason === r ? `${colors.error}20` : colors.background,
                      borderColor: reportReason === r ? colors.error : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: reportReason === r ? colors.error : colors.textSecondary,
                      fontSize: 11,
                      fontWeight: '700',
                    }}
                  >
                    {r}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              value={reportDetails}
              onChangeText={setReportDetails}
              placeholder="Optional context for community moderators..."
              placeholderTextColor={colors.textMuted}
              multiline
              style={[styles.dialogInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
            />
            <View style={styles.dialogActions}>
              <TouchableOpacity onPress={() => setReportTargetPost(null)} style={styles.dialogCancel}>
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSubmitReport}
                style={[styles.dialogConfirm, { backgroundColor: colors.error }]}
              >
                <Text style={{ color: '#fff', fontWeight: '700' }}>Submit Report</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Moderation & Admin Console Modal */}
      <Modal visible={adminModalVisible} animationType="slide" onRequestClose={() => setAdminModalVisible(false)}>
        <View style={[styles.root, { backgroundColor: colors.background }]}>
          <View
            style={[
              styles.header,
              {
                paddingTop: topPadding,
                backgroundColor: colors.surface,
                borderBottomColor: colors.borderLight,
                paddingBottom: 12,
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Shield size={20} color={colors.primary} />
                <Text style={[styles.headerTitle, { color: colors.text }]}>Community Moderation</Text>
              </View>
              <TouchableOpacity onPress={() => setAdminModalVisible(false)} style={{ padding: 6 }}>
                <X size={20} color={colors.text} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16 }}>
            {!isAdmin ? (
              <View style={[styles.dialogCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[styles.dialogTitle, { color: colors.text }]}>Moderator Verification</Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4 }}>
                  Enter your Community Administrator passkey to review reported content and audit logs.
                </Text>
                <TextInput
                  value={adminPasskey}
                  onChangeText={setAdminPasskey}
                  secureTextEntry
                  placeholder="Administrator passkey..."
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.dialogInput,
                    { color: colors.text, borderColor: colors.border, backgroundColor: colors.background, minHeight: 44 },
                  ]}
                />
                <TouchableOpacity
                  onPress={handleAdminUnlock}
                  style={[styles.emptyActionBtn, { backgroundColor: colors.primary, marginTop: 12 }]}
                >
                  <Text style={{ color: '#fff', fontWeight: '700' }}>Unlock Moderation Queue</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <View style={styles.analyticsGrid}>
                  <View style={[styles.statBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Text style={{ color: colors.primary, fontSize: 18, fontWeight: '800' }}>{adminAnalytics.totalPosts}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 11 }}>Posts</Text>
                  </View>
                  <View style={[styles.statBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Text style={{ color: colors.primary, fontSize: 18, fontWeight: '800' }}>{adminAnalytics.totalCommunities}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 11 }}>Groups</Text>
                  </View>
                  <View style={[styles.statBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Text style={{ color: colors.error, fontSize: 18, fontWeight: '800' }}>{adminAnalytics.openReports}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 11 }}>Open Reports</Text>
                  </View>
                </View>

                <Text style={[styles.sectionHeading, { color: colors.text, marginTop: 16 }]}>
                  Reported Content ({adminReports.length})
                </Text>
                {adminReports.map((rep) => (
                  <View
                    key={rep.id}
                    style={[styles.reportCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ color: colors.text, fontWeight: '700', flex: 1 }}>{rep.targetTitle}</Text>
                      <Text style={{ color: rep.status === 'Submitted' ? colors.error : colors.success, fontSize: 11, fontWeight: '700' }}>
                        {rep.status}
                      </Text>
                    </View>
                    <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4 }}>
                      Reason: {rep.reason} {rep.details ? `· ${rep.details}` : ''}
                    </Text>
                    {(rep.status === 'Submitted' || rep.status === 'Under Review') && (
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                        <TouchableOpacity
                          onPress={() => handleModerationAction(rep.id, 'remove-content')}
                          style={[styles.modBtn, { backgroundColor: colors.error }]}
                        >
                          <Trash2 size={13} color="#fff" />
                          <Text style={{ color: '#fff', fontWeight: '700', fontSize: 11 }}>Remove Post</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleModerationAction(rep.id, 'dismiss')}
                          style={[styles.modBtn, { backgroundColor: colors.surfaceElevated }]}
                        >
                          <CheckCircle2 size={13} color={colors.text} />
                          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 11 }}>Dismiss</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                ))}

                {adminLogs.length > 0 && (
                  <>
                    <Text style={[styles.sectionHeading, { color: colors.text, marginTop: 16 }]}>
                      Moderation Audit Trail
                    </Text>
                    {adminLogs.slice(0, 8).map((log) => (
                      <View key={log.id} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.borderLight }}>
                        <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>
                          {log.action} · {log.targetType} ({log.targetId})
                        </Text>
                        <Text style={{ color: colors.textMuted, fontSize: 11 }}>{log.details}</Text>
                      </View>
                    ))}
                  </>
                )}

                <TouchableOpacity
                  onPress={async () => {
                    await communityApi.setAdminSession(undefined, true, token, currentUserId);
                    setIsAdmin(false);
                  }}
                  style={[styles.loadMoreBtn, { borderColor: colors.border, marginTop: 20 }]}
                >
                  <Text style={{ color: colors.textSecondary, fontWeight: '700' }}>Exit Moderator Session</Text>
                </TouchableOpacity>
              </>
            )}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { borderBottomWidth: 1, paddingHorizontal: 14 },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  profileGreetRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  myAvatar: { width: 38, height: 38, borderRadius: 19 },
  headerTitle: { fontSize: 19, fontWeight: '800' },
  headerSub: { fontSize: 11, fontWeight: '500', maxWidth: 190 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  badgeDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { color: '#fff', fontSize: 9, fontWeight: '800' },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 18,
  },
  createBtnText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 12,
    height: 40,
    marginBottom: 8,
  },
  searchInput: { flex: 1, fontSize: 13 },
  tabsScroll: { gap: 16, paddingBottom: 2 },
  tabItem: { paddingVertical: 10, paddingHorizontal: 2 },
  tabText: { fontSize: 13 },
  scrollBody: { padding: 14, paddingBottom: 42 },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
  },
  dirToggleRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  dirPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
  },
  trendingRow: { gap: 8, paddingBottom: 8 },
  trendingLabel: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  trendChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, borderWidth: 1 },
  sortRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sortChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, borderWidth: 1 },
  centerBox: { paddingVertical: 48, alignItems: 'center' },
  emptyCard: {
    padding: 24,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', marginTop: 10, textAlign: 'center' },
  emptySub: { fontSize: 13, marginTop: 6, textAlign: 'center', lineHeight: 19 },
  emptyActionBtn: { marginTop: 14, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  loadMoreBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    marginTop: 4,
  },
  sectionHeading: { fontSize: 14, fontWeight: '800', marginBottom: 10 },
  miniCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  miniAvatar: { width: 38, height: 38, borderRadius: 19 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 18,
  },
  dialogCard: { borderRadius: 16, borderWidth: 1, padding: 16 },
  dialogTitle: { fontSize: 16, fontWeight: '800' },
  dialogInput: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    fontSize: 13,
    minHeight: 74,
    textAlignVertical: 'top',
    marginTop: 10,
  },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 14 },
  dialogCancel: { paddingHorizontal: 14, paddingVertical: 9 },
  dialogConfirm: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 10 },
  reasonChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  analyticsGrid: { flexDirection: 'row', gap: 10 },
  statBox: { flex: 1, padding: 12, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  reportCard: { padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 10 },
  modBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
});

export default CommunityScreen;
