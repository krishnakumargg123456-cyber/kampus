import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Alert,
  ActivityIndicator,
  Platform,
  StatusBar as RNStatusBar,
  KeyboardAvoidingView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import {
  ArrowLeft,
  Camera,
  Check,
  X,
  Plus,
  Trash2,
  CheckCircle2,
  FolderGit2,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import {
  profileApi,
  resolveAvatarUri,
  StudentProfile,
  StudentProjectItem,
} from '../../services/profileSettingsApi';

function extractSkillList(profile: StudentProfile | undefined, fallback?: string[]): string[] {
  if (profile && Array.isArray(profile.skills) && profile.skills.length > 0) {
    return profile.skills
      .map((s) => (typeof s === 'string' ? s : s?.name || ''))
      .filter(Boolean);
  }
  return Array.isArray(fallback) ? fallback.filter(Boolean) : [];
}

function extractInterestList(profile: StudentProfile | undefined, fallback?: string[]): string[] {
  if (profile && Array.isArray(profile.academicInterests) && profile.academicInterests.length > 0) {
    return profile.academicInterests.filter(Boolean);
  }
  if (profile && Array.isArray(profile.interests) && profile.interests.length > 0) {
    return profile.interests
      .map((i) => (typeof i === 'string' ? i : i?.name || ''))
      .filter(Boolean);
  }
  return Array.isArray(fallback) ? fallback.filter(Boolean) : [];
}

const SUGGESTED_SKILLS = ['Python', 'React Native', 'Data Structures', 'SQL', 'UI/UX', 'Machine Learning'];
const SEMESTER_OPTIONS = ['1', '2', '3', '4', '5', '6', '7', '8'];

export const EditProfileScreen = ({ navigation, route }: any) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { user, token, updateProfile: updateAuthProfile } = useAuth();

  const initialProfile: StudentProfile | undefined = route?.params?.profile;
  const cacheKey = `@kampus_profile_cache_${user?.userId || 'default'}`;

  // Basic Identity
  const [loadedProfile, setLoadedProfile] = useState<StudentProfile | undefined>(initialProfile);
  const [fullName, setFullName] = useState(initialProfile?.fullName || user?.fullName || '');
  const [username, setUsername] = useState(
    initialProfile?.username ||
      (user?.email ? user.email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '_') : '')
  );
  const [headline, setHeadline] = useState(initialProfile?.headline || 'KAMPUS Scholar');
  const [phone, setPhone] = useState(initialProfile?.phone || user?.mobile || '');
  const [city, setCity] = useState(initialProfile?.city || '');
  const [stateName, setStateName] = useState(initialProfile?.state || '');

  // Academic Info
  const [college, setCollege] = useState(initialProfile?.college || user?.college || '');
  const [course, setCourse] = useState(initialProfile?.course || user?.course || '');
  const [specialization, setSpecialization] = useState(
    initialProfile?.specialization || user?.branch || ''
  );
  const [semester, setSemester] = useState(initialProfile?.semester || user?.semester || '1');
  const [enrollmentNo, setEnrollmentNo] = useState(
    initialProfile?.enrollmentNo || user?.enrollmentNo || ''
  );

  // About, Goals, Skills & Interests
  const [bio, setBio] = useState(initialProfile?.bio || user?.bio || '');
  const [careerGoals, setCareerGoals] = useState(initialProfile?.careerGoals || '');
  const [skills, setSkills] = useState<string[]>(extractSkillList(initialProfile, user?.skills));
  const [newSkillInput, setNewSkillInput] = useState('');
  const [interests, setInterests] = useState<string[]>(
    extractInterestList(initialProfile, user?.interests)
  );
  const [newInterestInput, setNewInterestInput] = useState('');

  // Projects
  const [projects, setProjects] = useState<StudentProjectItem[]>(
    Array.isArray(initialProfile?.projects) ? initialProfile!.projects : []
  );
  const [showAddProject, setShowAddProject] = useState(false);
  const [projTitle, setProjTitle] = useState('');
  const [projCategory, setProjCategory] = useState('Web / Mobile App');
  const [projTech, setProjTech] = useState('');
  const [projRepoUrl, setProjRepoUrl] = useState('');
  const [projDesc, setProjDesc] = useState('');

  const [avatarUrl, setAvatarUrl] = useState(
    resolveAvatarUri(initialProfile?.avatarUrl || user?.avatarUrl)
  );

  // UI state
  const [isLoadingProfile, setIsLoadingProfile] = useState(!initialProfile);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<{
    checking: boolean;
    available?: boolean;
    message?: string;
  }>({ checking: false });

  const applyProfileToForm = useCallback(
    (p: StudentProfile) => {
      setLoadedProfile(p);
      setFullName((prev) => p.fullName || prev);
      if (p.username) setUsername(p.username);
      if (p.headline) setHeadline(p.headline);
      if (p.phone) setPhone(p.phone);
      if (p.city) setCity(p.city);
      if (p.state) setStateName(p.state);
      if (p.college) setCollege(p.college);
      if (p.course) setCourse(p.course);
      if (p.specialization) setSpecialization(p.specialization);
      if (p.semester) setSemester(p.semester);
      if (p.enrollmentNo) setEnrollmentNo(p.enrollmentNo);
      if (p.bio) setBio(p.bio);
      if (p.careerGoals) setCareerGoals(p.careerGoals);
      if (p.avatarUrl) setAvatarUrl(resolveAvatarUri(p.avatarUrl));

      const nextSkills = extractSkillList(p, user?.skills);
      if (nextSkills.length > 0) setSkills(nextSkills);
      const nextInterests = extractInterestList(p, user?.interests);
      if (nextInterests.length > 0) setInterests(nextInterests);
      if (Array.isArray(p.projects)) setProjects(p.projects);
    },
    [user?.skills, user?.interests]
  );

  // If navigated directly without params, load latest profile automatically
  useEffect(() => {
    if (initialProfile) return;
    let active = true;

    (async () => {
      try {
        const res = await profileApi.getProfile(token, user?.userId);
        if (active && res.profile) {
          applyProfileToForm(res.profile);
        }
      } catch {
        try {
          const raw = await AsyncStorage.getItem(cacheKey);
          if (active && raw) {
            const parsed = JSON.parse(raw);
            if (parsed?.profile) applyProfileToForm(parsed.profile);
          }
        } catch {}
      } finally {
        if (active) setIsLoadingProfile(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [initialProfile, token, user?.userId, cacheKey, applyProfileToForm]);

  // Live username uniqueness validation
  useEffect(() => {
    const clean = username.trim();
    if (!clean || clean.length < 3) {
      setUsernameStatus({ checking: false, available: undefined });
      return;
    }

    if (loadedProfile?.username && clean.toLowerCase() === loadedProfile.username.toLowerCase()) {
      setUsernameStatus({ checking: false, available: true, message: 'Current username' });
      return;
    }

    const timer = setTimeout(async () => {
      setUsernameStatus({ checking: true });
      try {
        const res = await profileApi.checkUsername(clean, token, user?.userId);
        setUsernameStatus({
          checking: false,
          available: res.available,
          message: res.message || (res.available ? 'Username is available' : 'Username is already taken'),
        });
      } catch {
        setUsernameStatus({ checking: false, available: true });
      }
    }, 550);

    return () => clearTimeout(timer);
  }, [username, loadedProfile?.username, token, user?.userId]);

  // Photo Picker & Upload via DocumentPicker
  const handlePickAndUploadAvatar = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*'],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      setIsUploadingPhoto(true);

      const response = await fetch(asset.uri);
      const blob = await response.blob();
      const reader = new FileReader();

      reader.onloadend = async () => {
        try {
          const base64Data = reader.result as string;
          const uploadedUrl = await profileApi.uploadAvatar(
            base64Data,
            asset.name || 'avatar.jpg',
            token,
            user?.userId
          );

          const resolved = resolveAvatarUri(uploadedUrl);
          setAvatarUrl(resolved);
          await updateAuthProfile({ avatarUrl: resolved });
          Alert.alert('Success', 'Profile photo updated successfully!');
        } catch (uploadErr: any) {
          Alert.alert('Upload Failed', uploadErr?.message || 'Could not upload photo.');
        } finally {
          setIsUploadingPhoto(false);
        }
      };

      reader.onerror = () => {
        setIsUploadingPhoto(false);
        Alert.alert('Error', 'Could not read image file.');
      };

      reader.readAsDataURL(blob);
    } catch (err: any) {
      setIsUploadingPhoto(false);
      Alert.alert('Error', err?.message || 'Photo selection failed.');
    }
  };

  const handleRemoveAvatar = async () => {
    Alert.alert('Remove Photo', 'Are you sure you want to remove your profile photo?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            setIsUploadingPhoto(true);
            await profileApi.removeAvatar(token, user?.userId);
            setAvatarUrl('');
            await updateAuthProfile({ avatarUrl: '' });
            Alert.alert('Photo Removed', 'Default initials avatar will now be shown.');
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Could not remove photo.');
          } finally {
            setIsUploadingPhoto(false);
          }
        },
      },
    ]);
  };

  const handleAddSkill = (value?: string) => {
    const trimmed = (value ?? newSkillInput).trim();
    if (!trimmed) return;
    if (!skills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setSkills([...skills, trimmed]);
    }
    if (!value) setNewSkillInput('');
  };

  const handleRemoveSkill = (item: string) => {
    setSkills(skills.filter((s) => s !== item));
  };

  const handleAddInterest = () => {
    const trimmed = newInterestInput.trim();
    if (!trimmed) return;
    if (!interests.some((i) => i.toLowerCase() === trimmed.toLowerCase())) {
      setInterests([...interests, trimmed]);
    }
    setNewInterestInput('');
  };

  const handleRemoveInterest = (item: string) => {
    setInterests(interests.filter((i) => i !== item));
  };

  const handleAddProject = () => {
    const cleanTitle = projTitle.trim();
    if (!cleanTitle) {
      Alert.alert('Project Title', 'Please enter a project title.');
      return;
    }
    const cleanUrl = projRepoUrl.trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      Alert.alert('Invalid URL', 'Project link must start with https:// or http://');
      return;
    }

    const newProj: StudentProjectItem = {
      id: `proj_${Date.now().toString(36)}`,
      title: cleanTitle,
      category: projCategory.trim() || 'Academic',
      description: projDesc.trim(),
      technologies: projTech
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      repoUrl: cleanUrl || undefined,
      completionDateISO: new Date().toISOString().slice(0, 10),
      teamMode: 'Individual',
    };

    setProjects([newProj, ...projects]);
    setProjTitle('');
    setProjDesc('');
    setProjTech('');
    setProjRepoUrl('');
    setShowAddProject(false);
  };

  const handleRemoveProject = (projId: string) => {
    setProjects(projects.filter((p) => p.id !== projId));
  };

  const handleSave = async () => {
    if (!fullName.trim()) {
      Alert.alert('Validation Error', 'Please enter your full name.');
      return;
    }
    if (!username.trim() || username.trim().length < 3) {
      Alert.alert('Validation Error', 'Username must be at least 3 characters.');
      return;
    }
    if (usernameStatus.available === false) {
      Alert.alert('Validation Error', 'Please choose an available username.');
      return;
    }

    try {
      setIsSaving(true);
      const patchData: Partial<StudentProfile> = {
        fullName: fullName.trim(),
        username: username.trim().toLowerCase(),
        headline: headline.trim(),
        phone: phone.trim(),
        city: city.trim(),
        state: stateName.trim(),
        college: college.trim(),
        course: course.trim(),
        specialization: specialization.trim(),
        semester: semester.trim(),
        enrollmentNo: enrollmentNo.trim(),
        bio: bio.trim(),
        careerGoals: careerGoals.trim(),
        skills: skills.map((name, idx) => ({
          id: `sk_${idx}_${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
          name,
          category: 'Technical',
          level: 'Intermediate',
        })),
        academicInterests: interests,
        projects,
      };

      const savedProfile = await profileApi.updateProfile(patchData, token, user?.userId);

      // Keep local cache updated for immediate ProfileScreen hydration
      try {
        const raw = await AsyncStorage.getItem(cacheKey);
        const existing = raw ? JSON.parse(raw) : {};
        await AsyncStorage.setItem(
          cacheKey,
          JSON.stringify({
            ...existing,
            profile: savedProfile,
          })
        );
      } catch {}

      await updateAuthProfile({
        fullName: patchData.fullName,
        mobile: patchData.phone,
        college: patchData.college,
        course: patchData.course,
        branch: patchData.specialization,
        semester: patchData.semester,
        enrollmentNo: patchData.enrollmentNo,
        bio: patchData.bio,
        interests,
        skills,
      });

      Alert.alert('Profile Updated', 'Your student profile details have been saved successfully.', [
        {
          text: 'OK',
          onPress: () => navigation.goBack(),
        },
      ]);
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Could not save profile changes.');
    } finally {
      setIsSaving(false);
    }
  };

  const statusBarHeight = Platform.OS === 'android' ? (RNStatusBar.currentHeight || 0) : 0;
  const safeTopPadding =
    Platform.OS === 'ios'
      ? Math.max(insets.top, 44)
      : Math.max(insets.top, statusBarHeight, 38) + 8;

  const initials = fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={colors.surface} translucent={true} />

      {/* Navigation Bar */}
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
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          activeOpacity={0.7}
        >
          <ArrowLeft size={20} color={colors.text} />
        </TouchableOpacity>

        <View style={styles.navTitleContainer}>
          <Text style={[styles.navTitleText, { color: colors.text }]}>Edit Profile</Text>
          <Text style={[styles.navSubtitleText, { color: colors.textMuted }]}>
            Update Academic & Portfolio Info
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.saveNavButton, { backgroundColor: colors.primary }]}
          onPress={() => void handleSave()}
          disabled={isSaving}
          activeOpacity={0.8}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <>
              <Check size={16} color="#ffffff" />
              <Text style={styles.saveNavButtonText}>Save</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {isLoadingProfile && (
          <View style={styles.loadingBanner}>
            <ActivityIndicator size="small" color="#F7941D" />
            <Text style={[styles.loadingBannerText, { color: colors.textMuted }]}>Loading latest profile...</Text>
          </View>
        )}

        {/* Avatar Section */}
        <View style={[styles.avatarSection, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.avatarWrapper}>
            {avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
            ) : (
              <View style={[styles.avatarFallback, { backgroundColor: colors.primary }]}>
                <Text style={styles.avatarFallbackText}>{initials || 'KS'}</Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.cameraIconBadge}
              onPress={() => void handlePickAndUploadAvatar()}
              disabled={isUploadingPhoto}
              activeOpacity={0.8}
            >
              {isUploadingPhoto ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Camera size={16} color="#ffffff" />
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.photoActionsRow}>
            <TouchableOpacity
              style={[
                styles.photoActionButton,
                {
                  backgroundColor: isDark ? 'rgba(247, 148, 29, 0.16)' : '#FFF7ED',
                  borderWidth: 1,
                  borderColor: 'rgba(247, 148, 29, 0.35)',
                },
              ]}
              onPress={() => void handlePickAndUploadAvatar()}
              disabled={isUploadingPhoto}
              activeOpacity={0.7}
            >
              <Text style={[styles.photoActionText, { color: isDark ? '#FDB856' : '#092653' }]}>
                {isUploadingPhoto ? 'Uploading...' : 'Change Photo'}
              </Text>
            </TouchableOpacity>

            {avatarUrl ? (
              <TouchableOpacity
                style={[styles.photoActionButton, { backgroundColor: 'rgba(239, 68, 68, 0.15)' }]}
                onPress={() => void handleRemoveAvatar()}
                disabled={isUploadingPhoto}
                activeOpacity={0.7}
              >
                <Text style={[styles.photoActionText, { color: '#ef4444' }]}>Remove</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* 1. Basic Identity Fields */}
        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>BASIC IDENTITY & LOCATION</Text>
        <View style={[styles.formCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>FULL NAME *</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.borderLight }]}
              value={fullName}
              onChangeText={setFullName}
              placeholder="e.g. Krishna Kumar"
              placeholderTextColor={colors.textMuted}
            />
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelWithStatusRow}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>USERNAME *</Text>
              {usernameStatus.checking ? (
                <Text style={[styles.statusHint, { color: colors.textMuted }]}>Checking...</Text>
              ) : usernameStatus.available === true ? (
                <Text style={[styles.statusHint, { color: '#10b981' }]}>✓ Available</Text>
              ) : usernameStatus.available === false ? (
                <Text style={[styles.statusHint, { color: '#ef4444' }]}>✗ Taken</Text>
              ) : null}
            </View>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: colors.surfaceElevated,
                  color: colors.text,
                  borderColor:
                    usernameStatus.available === true
                      ? '#10b981'
                      : usernameStatus.available === false
                      ? '#ef4444'
                      : colors.borderLight,
                },
              ]}
              value={username}
              onChangeText={(t) => setUsername(t.replace(/[^a-zA-Z0-9_]/g, ''))}
              placeholder="e.g. krishnakumar"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>HEADLINE / STATUS</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.borderLight }]}
              value={headline}
              onChangeText={setHeadline}
              placeholder="e.g. B.Tech CSE | Full Stack & AI Enthusiast"
              placeholderTextColor={colors.textMuted}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>PHONE NUMBER</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.borderLight }]}
              value={phone}
              onChangeText={setPhone}
              placeholder="e.g. +91 9876543210"
              placeholderTextColor={colors.textMuted}
              keyboardType="phone-pad"
            />
          </View>

          <View style={styles.twoColumnRow}>
            <View style={[styles.fieldGroup, { flex: 1, marginRight: 8, marginBottom: 0 }]}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>CITY</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.borderLight }]}
                value={city}
                onChangeText={setCity}
                placeholder="e.g. Mathura"
                placeholderTextColor={colors.textMuted}
              />
            </View>
            <View style={[styles.fieldGroup, { flex: 1, marginLeft: 8, marginBottom: 0 }]}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>STATE</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.borderLight }]}
                value={stateName}
                onChangeText={setStateName}
                placeholder="e.g. Uttar Pradesh"
                placeholderTextColor={colors.textMuted}
              />
            </View>
          </View>
        </View>

        {/* 2. Academic Information */}
        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>ACADEMIC INFORMATION</Text>
        <View style={[styles.formCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>COLLEGE / UNIVERSITY</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.borderLight }]}
              value={college}
              onChangeText={setCollege}
              placeholder="e.g. GLA University"
              placeholderTextColor={colors.textMuted}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>COURSE / DEGREE</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.borderLight }]}
              value={course}
              onChangeText={setCourse}
              placeholder="e.g. B.Tech Computer Science"
              placeholderTextColor={colors.textMuted}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>SPECIALIZATION / BRANCH</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.borderLight }]}
              value={specialization}
              onChangeText={setSpecialization}
              placeholder="e.g. Artificial Intelligence & ML"
              placeholderTextColor={colors.textMuted}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>CURRENT SEMESTER</Text>
            <View style={styles.semesterChipsRow}>
              {SEMESTER_OPTIONS.map((sem) => {
                const active = semester.trim() === sem;
                return (
                  <TouchableOpacity
                    key={sem}
                    style={[
                      styles.semChip,
                      {
                        backgroundColor: active ? colors.primary : colors.surfaceElevated,
                        borderColor: active ? colors.primary : colors.borderLight,
                      },
                    ]}
                    onPress={() => setSemester(sem)}
                  >
                    <Text style={[styles.semChipText, { color: active ? '#fff' : colors.text }]}>{sem}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={[styles.fieldGroup, { marginBottom: 0 }]}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>ENROLLMENT / ROLL NO.</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.borderLight }]}
              value={enrollmentNo}
              onChangeText={setEnrollmentNo}
              placeholder="e.g. 2415000123"
              placeholderTextColor={colors.textMuted}
            />
          </View>
        </View>

        {/* 3. About, Career Goals, Skills & Academic Interests */}
        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>ABOUT, GOALS & SKILLS</Text>
        <View style={[styles.formCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.fieldGroup}>
            <View style={styles.labelWithStatusRow}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>STUDENT BIO</Text>
              <Text style={[styles.statusHint, { color: colors.textMuted }]}>{bio.length}/300</Text>
            </View>
            <TextInput
              style={[
                styles.textArea,
                { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.borderLight },
              ]}
              value={bio}
              onChangeText={(t) => setBio(t.slice(0, 300))}
              placeholder="Share your academic passions, projects, or study goals..."
              placeholderTextColor={colors.textMuted}
              multiline={true}
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelWithStatusRow}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>CAREER GOALS</Text>
              <Text style={[styles.statusHint, { color: colors.textMuted }]}>{careerGoals.length}/250</Text>
            </View>
            <TextInput
              style={[
                styles.textArea,
                { minHeight: 72, backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.borderLight },
              ]}
              value={careerGoals}
              onChangeText={(t) => setCareerGoals(t.slice(0, 250))}
              placeholder="e.g. Aspiring Software Engineer focused on backend architecture & AI..."
              placeholderTextColor={colors.textMuted}
              multiline={true}
              numberOfLines={3}
              textAlignVertical="top"
            />
          </View>

          {/* Skills */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>SKILLS</Text>
            <View style={styles.tagsContainer}>
              {skills.map((item, idx) => (
                <View
                  key={`${item}-${idx}`}
                  style={[styles.tagPill, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight }]}
                >
                  <Text style={[styles.tagText, { color: colors.text }]}>{item}</Text>
                  <TouchableOpacity onPress={() => handleRemoveSkill(item)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <X size={14} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>

            <View style={styles.addTagRow}>
              <TextInput
                style={[
                  styles.addTagInput,
                  { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.borderLight },
                ]}
                value={newSkillInput}
                onChangeText={setNewSkillInput}
                placeholder="Add skill (e.g. React Native, Python)..."
                placeholderTextColor={colors.textMuted}
                onSubmitEditing={() => handleAddSkill()}
              />
              <TouchableOpacity
                style={[styles.addTagButton, { backgroundColor: colors.primary }]}
                onPress={() => handleAddSkill()}
                activeOpacity={0.7}
              >
                <Plus size={18} color="#ffffff" />
              </TouchableOpacity>
            </View>

            <View style={styles.quickSuggestRow}>
              {SUGGESTED_SKILLS.filter((s) => !skills.includes(s))
                .slice(0, 4)
                .map((s) => (
                  <TouchableOpacity
                    key={s}
                    style={[styles.suggestChip, { borderColor: colors.borderLight }]}
                    onPress={() => handleAddSkill(s)}
                  >
                    <Text style={[styles.suggestChipText, { color: colors.textSecondary }]}>+ {s}</Text>
                  </TouchableOpacity>
                ))}
            </View>
          </View>

          {/* Academic Interests */}
          <View style={[styles.fieldGroup, { marginBottom: 0 }]}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>ACADEMIC INTERESTS</Text>
            <View style={styles.tagsContainer}>
              {interests.map((item, idx) => (
                <View
                  key={`${item}-${idx}`}
                  style={[styles.tagPill, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight }]}
                >
                  <Text style={[styles.tagText, { color: colors.text }]}>{item}</Text>
                  <TouchableOpacity onPress={() => handleRemoveInterest(item)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <X size={14} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>

            <View style={styles.addTagRow}>
              <TextInput
                style={[
                  styles.addTagInput,
                  { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.borderLight },
                ]}
                value={newInterestInput}
                onChangeText={setNewInterestInput}
                placeholder="Add interest (e.g. Machine Learning)..."
                placeholderTextColor={colors.textMuted}
                onSubmitEditing={handleAddInterest}
              />
              <TouchableOpacity
                style={[styles.addTagButton, { backgroundColor: colors.primary }]}
                onPress={handleAddInterest}
                activeOpacity={0.7}
              >
                <Plus size={18} color="#ffffff" />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* 4. Portfolio Projects */}
        <View style={styles.sectionTitleRow}>
          <Text style={[styles.sectionHeading, { color: colors.textSecondary, marginBottom: 0 }]}>
            PORTFOLIO PROJECTS ({projects.length})
          </Text>
          <TouchableOpacity
            onPress={() => setShowAddProject(!showAddProject)}
            style={styles.toggleProjectBtn}
          >
            <Plus size={14} color="#F7941D" />
            <Text style={styles.toggleProjectBtnText}>
              {showAddProject ? 'Close Form' : 'Add Project'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.formCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {showAddProject && (
            <View style={[styles.projectFormBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight }]}>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.borderLight, marginBottom: 10 }]}
                value={projTitle}
                onChangeText={setProjTitle}
                placeholder="Project Title (e.g. Smart Campus Attendance)"
                placeholderTextColor={colors.textMuted}
              />
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.borderLight, marginBottom: 10 }]}
                value={projCategory}
                onChangeText={setProjCategory}
                placeholder="Category (e.g. Mobile App, AI/ML)"
                placeholderTextColor={colors.textMuted}
              />
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.borderLight, marginBottom: 10 }]}
                value={projTech}
                onChangeText={setProjTech}
                placeholder="Technologies (comma-separated, e.g. React Native, Node.js)"
                placeholderTextColor={colors.textMuted}
              />
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.borderLight, marginBottom: 10 }]}
                value={projRepoUrl}
                onChangeText={setProjRepoUrl}
                placeholder="GitHub or Live URL (https://...)"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
              />
              <TextInput
                style={[styles.textArea, { minHeight: 68, backgroundColor: colors.surface, color: colors.text, borderColor: colors.borderLight, marginBottom: 10 }]}
                value={projDesc}
                onChangeText={setProjDesc}
                placeholder="Short summary of what you built..."
                placeholderTextColor={colors.textMuted}
                multiline={true}
              />
              <TouchableOpacity
                style={[styles.addProjConfirmBtn, { backgroundColor: colors.primary }]}
                onPress={handleAddProject}
              >
                <Text style={styles.addProjConfirmText}>Add to Profile</Text>
              </TouchableOpacity>
            </View>
          )}

          {projects.length === 0 ? (
            <View style={styles.emptyProjRow}>
              <FolderGit2 size={18} color={colors.textMuted} />
              <Text style={[styles.emptyProjText, { color: colors.textMuted }]}>
                No projects added yet. Tap "Add Project" above.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {projects.map((p) => (
                <View
                  key={p.id}
                  style={[styles.savedProjRow, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.savedProjTitle, { color: colors.text }]}>{p.title}</Text>
                    <Text style={[styles.savedProjSub, { color: colors.textMuted }]} numberOfLines={1}>
                      {p.category || 'Academic'} {Array.isArray(p.technologies) && p.technologies.length ? `• ${p.technologies.join(', ')}` : ''}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => handleRemoveProject(p.id)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Trash2 size={16} color="#ef4444" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Bottom Save Action Button */}
        <TouchableOpacity
          style={[styles.saveActionButton, { backgroundColor: colors.primary }]}
          onPress={() => void handleSave()}
          disabled={isSaving}
          activeOpacity={0.8}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <>
              <CheckCircle2 size={18} color="#ffffff" />
              <Text style={styles.saveActionButtonText}>Save Profile Changes</Text>
            </>
          )}
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </KeyboardAvoidingView>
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
  saveNavButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  saveNavButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  loadingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8,
    marginBottom: 10,
  },
  loadingBannerText: {
    fontSize: 12,
  },
  avatarSection: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    marginBottom: 20,
  },
  avatarWrapper: {
    position: 'relative',
    marginBottom: 14,
  },
  avatarImage: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 2,
    borderColor: '#F7941D',
  },
  avatarFallback: {
    width: 90,
    height: 90,
    borderRadius: 45,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#F7941D',
  },
  avatarFallbackText: {
    fontSize: 32,
    fontWeight: '700',
    color: '#ffffff',
  },
  cameraIconBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#092653',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#F7941D',
  },
  photoActionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  photoActionButton: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
  },
  photoActionText: {
    fontSize: 12,
    fontWeight: '600',
  },
  sectionHeading: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.8,
    marginBottom: 8,
    marginLeft: 4,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  toggleProjectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: 'rgba(247, 148, 29, 0.14)',
  },
  toggleProjectBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#D97706',
  },
  formCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  fieldGroup: {
    marginBottom: 16,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  labelWithStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  statusHint: {
    fontSize: 12,
    fontWeight: '500',
  },
  input: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  textArea: {
    minHeight: 90,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  twoColumnRow: {
    flexDirection: 'row',
  },
  semesterChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  semChip: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  semChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  tagText: {
    fontSize: 13,
    fontWeight: '500',
  },
  addTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addTagInput: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 13,
  },
  addTagButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickSuggestRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  suggestChip: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  suggestChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  projectFormBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
  },
  addProjConfirmBtn: {
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addProjConfirmText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  emptyProjRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  emptyProjText: {
    fontSize: 12,
  },
  savedProjRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  savedProjTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  savedProjSub: {
    fontSize: 11,
    marginTop: 2,
  },
  saveActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: 16,
    marginTop: 8,
  },
  saveActionButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#ffffff',
  },
});
