import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  RefreshControl,
  ActivityIndicator,
  Platform,
  StatusBar as RNStatusBar,
  Share,
  Linking,
  Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Edit3,
  ShieldCheck,
  GraduationCap,
  BookOpen,
  CheckCircle2,
  FileText,
  Users,
  Award,
  Sparkles,
  Settings,
  CreditCard,
  Tag,
  Hash,
  MapPin,
  Clock,
  ChevronRight,
  AlertCircle,
  Target,
  Code2,
  FolderGit2,
  ExternalLink,
  Mail,
  Phone,
  Share2,
  Plus,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import {
  profileApi,
  resolveAvatarUri,
  StudentProfile,
  ProfileCompletionSummary,
  RealProfileStats,
  ConsolidatedActivityItem,
} from '../../services/profileSettingsApi';

interface CachedProfileSnapshot {
  profile?: StudentProfile;
  completion?: ProfileCompletionSummary;
  stats?: RealProfileStats;
  activity?: ConsolidatedActivityItem[];
}

function extractSkillNames(profile: StudentProfile | null, authSkills?: string[]): string[] {
  if (profile && Array.isArray(profile.skills) && profile.skills.length > 0) {
    return profile.skills
      .map((s) => (typeof s === 'string' ? s : s?.name || ''))
      .filter(Boolean);
  }
  return Array.isArray(authSkills) ? authSkills.filter(Boolean) : [];
}

function extractInterestNames(profile: StudentProfile | null, authInterests?: string[]): string[] {
  if (profile && Array.isArray(profile.academicInterests) && profile.academicInterests.length > 0) {
    return profile.academicInterests.filter(Boolean);
  }
  if (profile && Array.isArray(profile.interests) && profile.interests.length > 0) {
    return profile.interests
      .map((i) => (typeof i === 'string' ? i : i?.name || ''))
      .filter(Boolean);
  }
  return Array.isArray(authInterests) ? authInterests.filter(Boolean) : [];
}

export const ProfileScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { user, token } = useAuth();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [completion, setCompletion] = useState<ProfileCompletionSummary | null>(null);
  const [stats, setStats] = useState<RealProfileStats | null>(null);
  const [activity, setActivity] = useState<ConsolidatedActivityItem[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const cacheKey = `@kampus_profile_cache_${user?.userId || 'default'}`;

  const hydrateFromCache = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(cacheKey);
      if (!raw) return;
      const cached = JSON.parse(raw) as CachedProfileSnapshot;
      if (cached.profile) setProfile(cached.profile);
      if (cached.completion) setCompletion(cached.completion);
      if (cached.stats) setStats(cached.stats);
      if (Array.isArray(cached.activity)) setActivity(cached.activity);
    } catch {
      // ignore invalid cache
    }
  }, [cacheKey]);

  const loadProfileData = useCallback(
    async (isPull = false) => {
      if (isPull) {
        setRefreshing(true);
      }
      try {
        setErrorMessage(null);
        const data = await profileApi.getProfile(token, user?.userId);

        // Merge with AuthContext fallback if backend returned generic defaults for brand-new users
        const mergedProfile: StudentProfile = {
          ...data.profile,
          fullName:
            data.profile.fullName && data.profile.fullName !== 'KAMPUS Student'
              ? data.profile.fullName
              : user?.fullName || data.profile.fullName,
          email: data.profile.email || user?.email || '',
          phone: data.profile.phone || user?.mobile || '',
          college: data.profile.college || user?.college || '',
          course: data.profile.course || user?.course || '',
          specialization: data.profile.specialization || user?.branch || '',
          semester: data.profile.semester || user?.semester || '',
          enrollmentNo: data.profile.enrollmentNo || user?.enrollmentNo || '',
          avatarUrl: resolveAvatarUri(data.profile.avatarUrl || user?.avatarUrl),
        };

        setProfile(mergedProfile);
        setCompletion(data.completion);
        setStats(data.stats);
        setActivity(data.activity || []);

        await AsyncStorage.setItem(
          cacheKey,
          JSON.stringify({
            profile: mergedProfile,
            completion: data.completion,
            stats: data.stats,
            activity: data.activity || [],
          } satisfies CachedProfileSnapshot)
        ).catch(() => {});
      } catch (err: any) {
        console.warn('Profile load error:', err?.message || err);
        setErrorMessage('Could not sync with server. Showing saved profile.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, user?.userId, user?.fullName, user?.email, user?.mobile, user?.college, user?.course, user?.branch, user?.semester, user?.enrollmentNo, user?.avatarUrl, cacheKey]
  );

  useEffect(() => {
    void hydrateFromCache();
  }, [hydrateFromCache]);

  useFocusEffect(
    useCallback(() => {
      void hydrateFromCache().then(() => loadProfileData(false));
    }, [hydrateFromCache, loadProfileData])
  );

  const onRefresh = () => {
    void loadProfileData(true);
  };

  const handleBack = () => {
    if (navigation?.canGoBack?.()) {
      navigation.goBack();
    } else {
      navigation?.navigate?.('MainTabs');
    }
  };

  // Resolved fields combining backend profile + live Auth state
  const displayName = profile?.fullName || user?.fullName || 'KAMPUS Student';
  const displayUsername =
    profile?.username ||
    (user?.email ? user.email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '_') : 'scholar');
  const displayCollege = profile?.college || user?.college || 'Not added yet';
  const displayCourse = profile?.course || user?.course || 'Academic Program';
  const displaySpecialization = profile?.specialization || user?.branch || '';
  const displaySemester = profile?.semester || user?.semester || '1';
  const displayEnrollment = profile?.enrollmentNo || user?.enrollmentNo || 'Not added';
  const displayEmail = profile?.email || user?.email || '';
  const displayPhone = profile?.phone || user?.mobile || '';
  const displayLocation = [profile?.city, profile?.state].filter(Boolean).join(', ');
  const displayAvatar = resolveAvatarUri(profile?.avatarUrl || user?.avatarUrl);
  const displayBio =
    profile?.bio ||
    user?.bio ||
    'Passionate student navigating campus life & academic excellence.';
  const displayCareerGoals = profile?.careerGoals || '';
  const displaySkills = extractSkillNames(profile, user?.skills);
  const displayInterests = extractInterestNames(profile, user?.interests);
  const displayProjects = Array.isArray(profile?.projects) ? profile!.projects : [];
  const displayAchievements = Array.isArray(profile?.achievements) ? profile!.achievements : [];
  const displayHeadline =
    profile?.headline || (displayCourse !== 'Academic Program' ? `${displayCourse} Student` : 'KAMPUS Scholar');
  const isVerified = Boolean(profile?.isVerified || user?.verifiedBadge);

  const completionPercent = completion?.percentage ?? 0;
  const missingSections = completion?.missingSections || [];

  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

  const handleShareProfile = async () => {
    try {
      const lines = [
        `${displayName} (@${displayUsername})`,
        displayHeadline,
        `${displayCourse}${displaySpecialization ? ` (${displaySpecialization})` : ''} • ${displayCollege}`,
        displaySkills.length > 0 ? `Skills: ${displaySkills.join(', ')}` : '',
        'Shared via KAMPUS Student Life App',
      ].filter(Boolean);
      await Share.share({
        title: `${displayName} — KAMPUS Student Profile`,
        message: lines.join('\n'),
      });
    } catch {
      // ignore share cancel
    }
  };

  const handleOpenLink = async (url?: string) => {
    const clean = String(url || '').trim();
    if (!clean) return;
    try {
      const supported = await Linking.canOpenURL(clean);
      if (supported) {
        await Linking.openURL(clean);
      } else {
        Alert.alert('Invalid Link', 'Could not open this project URL.');
      }
    } catch {
      Alert.alert('Error', 'Unable to open link on this device.');
    }
  };

  const statusBarHeight = Platform.OS === 'android' ? (RNStatusBar.currentHeight || 0) : 0;
  const safeTopPadding =
    Platform.OS === 'ios'
      ? Math.max(insets.top, 44)
      : Math.max(insets.top, statusBarHeight, 38) + 8;

  const openEditProfile = () => navigation.navigate('EditProfile', { profile });

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={colors.surface} translucent={true} />

      {/* Top Navigation Bar */}
      <View
        style={[
          styles.navBar,
          {
            paddingTop: safeTopPadding,
            backgroundColor: colors.surface,
            borderBottomColor: '#F7941D',
            borderBottomWidth: 2,
          },
        ]}
      >
        <TouchableOpacity
          style={[styles.navIconButton, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight }]}
          onPress={handleBack}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          activeOpacity={0.7}
        >
          <ArrowLeft size={20} color={colors.text} />
        </TouchableOpacity>

        <View style={styles.navTitleContainer}>
          <Text style={[styles.navTitleText, { color: colors.text }]}>Student Profile</Text>
          <Text style={[styles.navSubtitleText, { color: colors.textSecondary }]} numberOfLines={1}>
            {isVerified ? 'Verified Academic Identity' : 'KAMPUS Student Identity'}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.navIconButton, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight, marginRight: 8 }]}
          onPress={() => void handleShareProfile()}
          activeOpacity={0.7}
        >
          <Share2 size={17} color={colors.text} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.editButton,
            { backgroundColor: isDark ? 'rgba(247, 148, 29, 0.2)' : '#FFF7ED' },
          ]}
          onPress={openEditProfile}
          activeOpacity={0.8}
        >
          <Edit3 size={15} color="#F7941D" />
          <Text style={[styles.editButtonText, { color: colors.text }]}>Edit</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#F7941D"
            colors={['#F7941D', '#092653']}
          />
        }
      >
        {loading && !profile && (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color="#F7941D" />
            <Text style={[styles.loadingText, { color: colors.textMuted }]}>Syncing your profile...</Text>
          </View>
        )}

        {errorMessage && (
          <View style={styles.warningBanner}>
            <AlertCircle size={16} color="#D97706" />
            <Text style={[styles.warningBannerText, { color: isDark ? '#FBBF24' : '#92400E' }]}>
              {errorMessage}
            </Text>
          </View>
        )}

        {/* 1. Student Identity Hero Card */}
        <View style={[styles.heroCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.heroBackgroundAccent} />

          <View style={styles.avatarRow}>
            <TouchableOpacity style={styles.avatarWrapper} onPress={openEditProfile} activeOpacity={0.85}>
              {displayAvatar ? (
                <Image source={{ uri: displayAvatar }} style={styles.avatarImage} />
              ) : (
                <View style={[styles.avatarFallback, { backgroundColor: colors.primary }]}>
                  <Text style={styles.avatarFallbackText}>{initials || 'KS'}</Text>
                </View>
              )}
              <View
                style={[
                  styles.verifiedBadgeContainer,
                  { backgroundColor: colors.surface },
                ]}
              >
                <ShieldCheck size={18} color={isVerified ? '#10b981' : '#F7941D'} />
              </View>
            </TouchableOpacity>

            <View style={styles.heroMainInfo}>
              <Text style={[styles.displayName, { color: colors.text }]} numberOfLines={1}>
                {displayName}
              </Text>

              <Text style={[styles.usernameText, { color: isDark ? '#60A5FA' : colors.primary }]}>
                @{displayUsername}
              </Text>

              <View style={styles.statusPill}>
                <View style={styles.statusDot} />
                <Text style={styles.statusPillText} numberOfLines={1}>
                  {displayHeadline}
                </Text>
              </View>

              {displayLocation ? (
                <View style={styles.locationRow}>
                  <MapPin size={12} color={colors.textMuted} />
                  <Text style={[styles.locationText, { color: colors.textMuted }]} numberOfLines={1}>
                    {displayLocation}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          {/* Quick Academic Line */}
          <View style={[styles.collegeInfoBar, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight }]}>
            <GraduationCap size={16} color="#F7941D" />
            <Text style={[styles.collegeInfoText, { color: colors.text }]} numberOfLines={1}>
              {displayCourse}
              {displaySpecialization ? ` (${displaySpecialization})` : ''} • {displayCollege}
            </Text>
          </View>
        </View>

        {/* 2. Profile Completion Progress Bar */}
        <View style={[styles.completionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.completionHeader}>
            <View style={styles.completionTitleRow}>
              <Sparkles size={16} color="#F7941D" />
              <Text style={[styles.completionTitle, { color: colors.text }]}>Profile Strength</Text>
            </View>
            <Text style={[styles.completionPercentText, { color: isDark ? '#F7941D' : colors.primary }]}>
              {completionPercent}%
            </Text>
          </View>

          <View style={[styles.progressBarTrack, { backgroundColor: colors.borderLight }]}>
            <View style={[styles.progressBarFill, { width: `${Math.min(Math.max(completionPercent, 5), 100)}%` }]} />
          </View>

          <View style={styles.completionFooter}>
            <Text style={[styles.completionHintText, { color: colors.textMuted }]}>
              {completionPercent >= 100
                ? 'Your student identity is 100% complete & ready!'
                : missingSections.length > 0
                ? `Missing: ${missingSections.slice(0, 3).join(', ')}${missingSections.length > 3 ? ` +${missingSections.length - 3}` : ''}`
                : 'Complete your profile details to stand out on campus.'}
            </Text>
            {completionPercent < 100 && (
              <TouchableOpacity onPress={openEditProfile} activeOpacity={0.7}>
                <Text style={[styles.completionActionText, { color: '#F7941D' }]}>Complete Now →</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* 3. Academic Credentials Section */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Academic Details</Text>
          <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>Enrolled Institute, Program & Contact</Text>
        </View>

        <View style={[styles.infoCardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.infoRow}>
            <View style={[styles.iconBox, { backgroundColor: 'rgba(247, 148, 29, 0.14)' }]}>
              <GraduationCap size={18} color="#F7941D" />
            </View>
            <View style={styles.infoTexts}>
              <Text style={[styles.infoLabel, { color: colors.textMuted }]}>College / University</Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>{displayCollege}</Text>
            </View>
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          <View style={styles.infoRow}>
            <View style={[styles.iconBox, { backgroundColor: 'rgba(40, 100, 206, 0.12)' }]}>
              <BookOpen size={18} color={isDark ? '#60A5FA' : '#2864CE'} />
            </View>
            <View style={styles.infoTexts}>
              <Text style={[styles.infoLabel, { color: colors.textMuted }]}>Degree & Specialization</Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>
                {displayCourse}
                {displaySpecialization ? ` — ${displaySpecialization}` : ''}
              </Text>
            </View>
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          <View style={styles.infoRow}>
            <View style={[styles.iconBox, { backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}>
              <Clock size={18} color="#10b981" />
            </View>
            <View style={styles.infoTexts}>
              <Text style={[styles.infoLabel, { color: colors.textMuted }]}>Current Semester</Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>Semester {displaySemester}</Text>
            </View>
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          <View style={styles.infoRow}>
            <View style={[styles.iconBox, { backgroundColor: 'rgba(244, 114, 182, 0.12)' }]}>
              <Hash size={18} color="#ec4899" />
            </View>
            <View style={styles.infoTexts}>
              <Text style={[styles.infoLabel, { color: colors.textMuted }]}>Enrollment / Roll No.</Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>{displayEnrollment}</Text>
            </View>
          </View>

          {(displayEmail || displayPhone) ? (
            <>
              <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />
              <View style={styles.infoRow}>
                <View style={[styles.iconBox, { backgroundColor: 'rgba(247, 148, 29, 0.12)' }]}>
                  {displayEmail ? <Mail size={18} color="#F7941D" /> : <Phone size={18} color="#F7941D" />}
                </View>
                <View style={styles.infoTexts}>
                  <Text style={[styles.infoLabel, { color: colors.textMuted }]}>Contact Info</Text>
                  <Text style={[styles.infoValue, { color: colors.text }]} numberOfLines={1}>
                    {displayEmail || displayPhone}
                  </Text>
                  {displayEmail && displayPhone ? (
                    <Text style={[styles.infoSubValue, { color: colors.textMuted }]}>{displayPhone}</Text>
                  ) : null}
                </View>
              </View>
            </>
          ) : null}
        </View>

        {/* 4. About Me, Career Goals, Skills & Academic Interests */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>About, Skills & Interests</Text>
          <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>Bio, Career Goals & Focus Areas</Text>
        </View>

        <View style={[styles.infoCardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.bioContainer}>
            <Text style={[styles.tagsLabel, { color: colors.textMuted }]}>Bio</Text>
            <Text style={[styles.bioText, { color: colors.text }]}>{displayBio}</Text>
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          <View style={styles.bioContainer}>
            <View style={styles.inlineLabelRow}>
              <Target size={14} color="#F7941D" />
              <Text style={[styles.tagsLabel, { color: colors.textMuted, marginBottom: 0 }]}>Career Goals</Text>
            </View>
            {displayCareerGoals ? (
              <Text style={[styles.bioText, { color: colors.text, marginTop: 6 }]}>{displayCareerGoals}</Text>
            ) : (
              <TouchableOpacity onPress={openEditProfile} style={styles.emptyAddRow}>
                <Plus size={14} color="#F7941D" />
                <Text style={styles.emptyAddText}>Add your career goals to boost Profile Strength</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          {/* Skills */}
          <View style={styles.tagsContainer}>
            <View style={styles.inlineLabelRow}>
              <Code2 size={14} color={isDark ? '#60A5FA' : '#092653'} />
              <Text style={[styles.tagsLabel, { color: colors.textMuted, marginBottom: 0 }]}>Skills</Text>
            </View>
            {displaySkills.length > 0 ? (
              <View style={[styles.tagsRow, { marginTop: 8 }]}>
                {displaySkills.map((skill, idx) => (
                  <View
                    key={`${skill}-${idx}`}
                    style={[
                      styles.skillTag,
                      {
                        backgroundColor: isDark ? 'rgba(40, 100, 206, 0.2)' : 'rgba(9, 38, 83, 0.07)',
                        borderColor: isDark ? 'rgba(96, 165, 250, 0.35)' : 'rgba(9, 38, 83, 0.16)',
                      },
                    ]}
                  >
                    <Text style={[styles.skillTagText, { color: isDark ? '#93C5FD' : '#092653' }]}>{skill}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <TouchableOpacity onPress={openEditProfile} style={styles.emptyAddRow}>
                <Plus size={14} color="#F7941D" />
                <Text style={styles.emptyAddText}>Add technical or soft skills</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          {/* Interests */}
          <View style={styles.tagsContainer}>
            <Text style={[styles.tagsLabel, { color: colors.textMuted }]}>Academic Focus & Interests</Text>
            {displayInterests.length > 0 ? (
              <View style={styles.tagsRow}>
                {displayInterests.map((interest, index) => (
                  <View
                    key={`${interest}-${index}`}
                    style={[styles.interestTag, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight }]}
                  >
                    <Tag size={12} color="#F7941D" />
                    <Text style={[styles.interestTagText, { color: colors.text }]}>{interest}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <TouchableOpacity onPress={openEditProfile} style={styles.emptyAddRow}>
                <Plus size={14} color="#F7941D" />
                <Text style={styles.emptyAddText}>Select academic interests</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* 5. Portfolio Projects & Achievements */}
        <View style={styles.sectionHeaderRow}>
          <View>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Projects & Achievements</Text>
            <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>
              {displayProjects.length} Projects • {displayAchievements.length} Certificates
            </Text>
          </View>
          <TouchableOpacity onPress={openEditProfile} style={styles.manageInlineBtn}>
            <Plus size={14} color="#F7941D" />
            <Text style={styles.manageInlineBtnText}>Manage</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.infoCardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {displayProjects.length === 0 && displayAchievements.length === 0 ? (
            <TouchableOpacity onPress={openEditProfile} style={styles.emptyPortfolioBox} activeOpacity={0.75}>
              <FolderGit2 size={24} color="#F7941D" />
              <Text style={[styles.emptyPortfolioTitle, { color: colors.text }]}>Showcase Your Work</Text>
              <Text style={[styles.emptyPortfolioDesc, { color: colors.textMuted }]}>
                Add your academic projects, GitHub links, or hackathons in Edit Profile.
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={{ gap: 12 }}>
              {displayProjects.map((proj) => (
                <View
                  key={proj.id}
                  style={[styles.projectItem, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight }]}
                >
                  <View style={styles.projectHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.projectTitle, { color: colors.text }]}>{proj.title}</Text>
                      <Text style={[styles.projectMeta, { color: colors.textMuted }]}>
                        {proj.category || 'Academic'} • {proj.teamMode || 'Individual'}
                      </Text>
                    </View>
                    {(proj.liveUrl || proj.repoUrl) ? (
                      <TouchableOpacity
                        onPress={() => void handleOpenLink(proj.liveUrl || proj.repoUrl)}
                        style={styles.projectLinkBtn}
                      >
                        <ExternalLink size={15} color="#F7941D" />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  {proj.description ? (
                    <Text style={[styles.projectDesc, { color: colors.textSecondary }]} numberOfLines={3}>
                      {proj.description}
                    </Text>
                  ) : null}
                  {Array.isArray(proj.technologies) && proj.technologies.length > 0 ? (
                    <View style={styles.tagsRow}>
                      {proj.technologies.map((tech, idx) => (
                        <View key={`${proj.id}-t-${idx}`} style={[styles.techMiniPill, { borderColor: colors.border }]}>
                          <Text style={[styles.techMiniText, { color: colors.textMuted }]}>{tech}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              ))}

              {displayAchievements.map((ach) => (
                <View
                  key={ach.id}
                  style={[styles.projectItem, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight }]}
                >
                  <View style={styles.inlineLabelRow}>
                    <Award size={15} color="#F7941D" />
                    <Text style={[styles.projectTitle, { color: colors.text }]}>{ach.title}</Text>
                  </View>
                  <Text style={[styles.projectMeta, { color: colors.textMuted }]}>
                    {ach.issuer || 'Campus Honor'} {ach.dateISO ? `• ${ach.dateISO}` : ''}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* 6. Real Academic Productivity Stats */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Study Activity</Text>
          <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>Live Verified Campus Metrics</Text>
        </View>

        <View style={styles.statsGrid}>
          <View style={[styles.statBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.statIconBadge, { backgroundColor: 'rgba(247, 148, 29, 0.14)' }]}>
              <FileText size={18} color="#F7941D" />
            </View>
            <Text style={[styles.statNumber, { color: colors.text }]}>{stats?.notesUploaded ?? 0}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Notes Uploaded</Text>
          </View>

          <View style={[styles.statBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.statIconBadge, { backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}>
              <CheckCircle2 size={18} color="#10b981" />
            </View>
            <Text style={[styles.statNumber, { color: colors.text }]}>{stats?.studyGoalsCompleted ?? 0}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Goals Reached</Text>
          </View>

          <View style={[styles.statBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.statIconBadge, { backgroundColor: 'rgba(9, 38, 83, 0.08)' }]}>
              <Users size={18} color={isDark ? '#60A5FA' : '#092653'} />
            </View>
            <Text style={[styles.statNumber, { color: colors.text }]}>{stats?.communityContributions ?? 0}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Discussions</Text>
          </View>

          <View style={[styles.statBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.statIconBadge, { backgroundColor: 'rgba(251, 191, 36, 0.14)' }]}>
              <Award size={18} color="#F7941D" />
            </View>
            <Text style={[styles.statNumber, { color: colors.text }]}>{stats?.achievementsEarned ?? 0}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Badges Earned</Text>
          </View>
        </View>

        {/* Recent Activity Feed if present */}
        {activity.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent Activity</Text>
              <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>Latest actions across KAMPUS</Text>
            </View>
            <View style={[styles.infoCardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {activity.slice(0, 4).map((item, idx) => (
                <View key={item.id}>
                  {idx > 0 && <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />}
                  <View style={styles.activityItemRow}>
                    <View style={styles.activityBadge}>
                      <Text style={styles.activityBadgeText}>{item.category}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.activityTitle, { color: colors.text }]} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={[styles.activitySub, { color: colors.textMuted }]} numberOfLines={1}>
                        {item.subtitle} {item.dateISO ? `• ${item.dateISO}` : ''}
                      </Text>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          </>
        )}

        {/* 7. Quick Navigation Shortcuts */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Identity & Account</Text>
          <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>Digital Card & Preferences</Text>
        </View>

        <View style={[styles.infoCardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => navigation.navigate('KampusId')}
            activeOpacity={0.7}
          >
            <View style={[styles.iconBox, { backgroundColor: 'rgba(236, 72, 153, 0.12)' }]}>
              <CreditCard size={18} color="#ec4899" />
            </View>
            <View style={styles.actionTexts}>
              <Text style={[styles.actionTitle, { color: colors.text }]}>KAMPUS Digital ID Card</Text>
              <Text style={[styles.actionSubtitle, { color: colors.textMuted }]}>View student barcode & verification QR</Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </TouchableOpacity>

          <View style={[styles.rowDivider, { backgroundColor: colors.borderLight }]} />

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => navigation.navigate('Settings')}
            activeOpacity={0.7}
          >
            <View style={[styles.iconBox, { backgroundColor: 'rgba(148, 163, 184, 0.12)' }]}>
              <Settings size={18} color="#94a3b8" />
            </View>
            <View style={styles.actionTexts}>
              <Text style={[styles.actionTitle, { color: colors.text }]}>Settings & Privacy</Text>
              <Text style={[styles.actionSubtitle, { color: colors.textMuted }]}>Account security, theme & data controls</Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  navBar: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  navIconButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTitleContainer: {
    flex: 1,
    marginHorizontal: 12,
  },
  navTitleText: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  navSubtitleText: {
    fontSize: 12,
    marginTop: 1,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F7941D',
  },
  editButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8,
    marginBottom: 8,
  },
  loadingText: {
    fontSize: 12,
    fontWeight: '500',
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(247, 148, 29, 0.12)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(247, 148, 29, 0.3)',
  },
  warningBannerText: {
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
  },
  heroCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    marginBottom: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  heroBackgroundAccent: {
    position: 'absolute',
    top: -15,
    right: -15,
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: 'rgba(247, 148, 29, 0.08)',
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarWrapper: {
    position: 'relative',
    marginRight: 16,
  },
  avatarImage: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 2,
    borderColor: '#F7941D',
  },
  avatarFallback: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#F7941D',
  },
  avatarFallbackText: {
    fontSize: 26,
    fontWeight: '700',
    color: '#ffffff',
  },
  verifiedBadgeContainer: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    borderRadius: 12,
    padding: 2,
  },
  heroMainInfo: {
    flex: 1,
  },
  displayName: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  usernameText: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(247, 148, 29, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginTop: 8,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F7941D',
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#D97706',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  locationText: {
    fontSize: 12,
  },
  collegeInfoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  collegeInfoText: {
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  completionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  completionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  completionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  completionTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  completionPercentText: {
    fontSize: 15,
    fontWeight: '700',
  },
  progressBarTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#F7941D',
    borderRadius: 4,
  },
  completionFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  completionHintText: {
    fontSize: 12,
    flex: 1,
  },
  completionActionText: {
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 8,
  },
  sectionHeader: {
    marginBottom: 10,
    marginTop: 4,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  sectionSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  manageInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(247, 148, 29, 0.14)',
  },
  manageInlineBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#D97706',
  },
  infoCardGroup: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  infoTexts: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 11,
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 2,
  },
  infoSubValue: {
    fontSize: 12,
    marginTop: 1,
  },
  rowDivider: {
    height: 1,
    marginVertical: 12,
  },
  bioContainer: {
    paddingVertical: 4,
  },
  bioText: {
    fontSize: 14,
    lineHeight: 20,
  },
  inlineLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  emptyAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  emptyAddText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#F7941D',
  },
  tagsContainer: {
    paddingVertical: 4,
  },
  tagsLabel: {
    fontSize: 11,
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  skillTag: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  skillTagText: {
    fontSize: 12,
    fontWeight: '600',
  },
  interestTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  interestTagText: {
    fontSize: 12,
    fontWeight: '500',
  },
  emptyPortfolioBox: {
    alignItems: 'center',
    paddingVertical: 12,
    gap: 6,
  },
  emptyPortfolioTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  emptyPortfolioDesc: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
  },
  projectItem: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  projectHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  projectTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  projectMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  projectDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  projectLinkBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(247, 148, 29, 0.14)',
  },
  techMiniPill: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  techMiniText: {
    fontSize: 11,
    fontWeight: '500',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  statBox: {
    width: '48%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
  },
  statIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  statNumber: {
    fontSize: 20,
    fontWeight: '700',
  },
  statLabel: {
    fontSize: 12,
    marginTop: 2,
  },
  activityItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  activityBadge: {
    backgroundColor: 'rgba(247, 148, 29, 0.14)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  activityBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#D97706',
  },
  activityTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  activitySub: {
    fontSize: 11,
    marginTop: 1,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  actionTexts: {
    flex: 1,
  },
  actionTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  actionSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
});
