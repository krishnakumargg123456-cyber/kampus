import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Sparkles,
  CheckCircle2,
  ArrowRight,
  GraduationCap,
  Plus,
  UserCheck,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import {
  KAMPUS_BRAND,
  KampusLogoBadge,
  AuthField,
  AuthPrimaryButton,
  KampusBottomAccent,
  useAuthPalette,
} from '../../components/auth/KampusBrandSystem';

const INTEREST_OPTIONS = [
  'Artificial Intelligence',
  'Web & Mobile Apps',
  'Competitive Coding',
  'Data Science & ML',
  'Robotics & IoT',
  'UI/UX & Product Design',
  'Cloud & DevOps',
  'Cybersecurity',
  'Finance & Consulting',
  'Internships & Placements',
  'Hackathons & Events',
  'Research & Higher Studies',
];

const SKILL_SUGGESTIONS = [
  'Python',
  'TypeScript',
  'React Native',
  'DSA & C++',
  'Java',
  'SQL',
  'Figma',
  'Public Speaking',
  'Technical Writing',
  'Project Management',
];

export const OnboardingScreen = () => {
  const insets = useSafeAreaInsets();
  const pal = useAuthPalette();
  const { user, completeOnboarding } = useAuth();

  const topPad =
    Math.max(insets.top, Platform.OS === 'android' ? RNStatusBar.currentHeight || 24 : 44) + 10;
  const bottomPad = Math.max(insets.bottom, 20) + 16;

  // Smart pre-fill: only prompt fields NOT already populated on student account
  const hasName = Boolean(user?.fullName && user.fullName !== 'KAMPUS Student');
  const hasCollege = Boolean(user?.college?.trim());
  const hasCourse = Boolean(user?.course?.trim());

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [college, setCollege] = useState(user?.college || '');
  const [course, setCourse] = useState(user?.course || '');
  const [branch, setBranch] = useState(user?.branch || '');
  const [semester, setSemester] = useState(user?.semester || '1');
  const [bio, setBio] = useState(user?.bio || '');

  const [selectedInterests, setSelectedInterests] = useState<string[]>(
    user?.interests && user.interests.length > 0
      ? user.interests
      : ['Artificial Intelligence', 'Internships & Placements']
  );
  const [selectedSkills, setSelectedSkills] = useState<string[]>(
    user?.skills && user.skills.length > 0 ? user.skills : ['Problem Solving']
  );
  const [customSkill, setCustomSkill] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const toggleItem = (list: string[], setter: (v: string[]) => void, value: string) => {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  const handleAddSkill = () => {
    const clean = customSkill.trim();
    if (!clean) return;
    if (!selectedSkills.includes(clean)) {
      setSelectedSkills((prev) => [...prev, clean]);
    }
    setCustomSkill('');
  };

  const handleFinish = async () => {
    setErrorMessage('');
    if (!fullName.trim()) {
      setErrorMessage('Please confirm your full name.');
      return;
    }
    if (!college.trim()) {
      setErrorMessage('Please enter your college or university.');
      return;
    }
    if (!course.trim()) {
      setErrorMessage('Please enter your course or degree.');
      return;
    }

    setSubmitting(true);
    const res = await completeOnboarding({
      fullName: fullName.trim(),
      college: college.trim(),
      course: course.trim(),
      branch: branch.trim(),
      semester: semester.trim() || '1',
      bio: bio.trim() || 'Excited to learn, connect, and grow on KAMPUS.',
      interests: selectedInterests,
      skills: selectedSkills,
    });
    setSubmitting(false);

    if (!res.success && res.error) {
      setErrorMessage(res.error);
    }
  };

  const firstName = (fullName || user?.fullName || 'Scholar').trim().split(' ')[0];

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
        {/* Top Welcome Banner */}
        <View style={styles.headerWrap}>
          <KampusLogoBadge size="sm" />
          <View style={styles.verifiedChip}>
            <UserCheck size={13} color={KAMPUS_BRAND.orange} />
            <Text style={styles.verifiedChipText}>VERIFIED STUDENT ACCOUNT</Text>
          </View>
          <Text style={[styles.title, { color: pal.text }]}>Welcome to KAMPUS, {firstName}</Text>
          <Text style={[styles.subtitle, { color: pal.textSecondary }]}>
            Personalize your interests and skills so KAMPUS tailors colleges, peer groups, and opportunities for you.
          </Text>
        </View>

        {/* Already-captured info summary chip */}
        {hasName && hasCollege && hasCourse && (
          <View style={[styles.summaryPill, { backgroundColor: pal.surface, borderColor: pal.border }]}>
            <GraduationCap size={18} color={KAMPUS_BRAND.blue} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: pal.text, fontWeight: '800', fontSize: 13.5 }} numberOfLines={1}>
                {college}
              </Text>
              <Text style={{ color: pal.textSecondary, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
                {course}
                {branch ? ` · ${branch}` : ''} · Sem {semester}
              </Text>
            </View>
            <CheckCircle2 size={18} color={pal.success} />
          </View>
        )}

        <View style={{ paddingHorizontal: 4 }}>
          {errorMessage ? (
            <View style={[styles.alertBox, { backgroundColor: `${pal.error}14`, borderColor: pal.error }]}>
              <Text style={{ color: pal.error, fontSize: 12.5, fontWeight: '600' }}>{errorMessage}</Text>
            </View>
          ) : null}

          {/* Show missing basic/academic fields ONLY if not already on account (e.g. Google OAuth first-time user) */}
          {!hasName && (
            <AuthField
              label="Full Name"
              placeholder="e.g. Ananya Verma"
              value={fullName}
              onChangeText={setFullName}
            />
          )}

          {!hasCollege && (
            <AuthField
              label="College / University"
              placeholder="e.g. Delhi University / IIT Bombay"
              value={college}
              onChangeText={setCollege}
            />
          )}

          {!hasCourse && (
            <AuthField
              label="Course / Degree"
              placeholder="e.g. B.Tech / B.Sc / MBA"
              value={course}
              onChangeText={setCourse}
            />
          )}

          {(!hasCollege || !hasCourse) && (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <AuthField
                  label="Branch"
                  optionalTag="Optional"
                  placeholder="e.g. CSE"
                  value={branch}
                  onChangeText={setBranch}
                />
              </View>
              <View style={{ width: 96 }}>
                <AuthField
                  label="Semester"
                  placeholder="1"
                  value={semester}
                  onChangeText={setSemester}
                  keyboardType="number-pad"
                />
              </View>
            </View>
          )}

          {/* Interests */}
          <View style={styles.sectionHeader}>
            <Sparkles size={16} color={KAMPUS_BRAND.orange} />
            <Text style={[styles.sectionTitle, { color: pal.text }]}>Choose Your Interests</Text>
          </View>
          <Text style={[styles.sectionSub, { color: pal.textSecondary }]}>
            Powers your For You feed, study groups, and recommendations.
          </Text>

          <View style={styles.chipsWrap}>
            {INTEREST_OPTIONS.map((interest) => {
              const active = selectedInterests.includes(interest);
              return (
                <TouchableOpacity
                  key={interest}
                  onPress={() => toggleItem(selectedInterests, setSelectedInterests, interest)}
                  style={[
                    styles.tagChip,
                    {
                      backgroundColor: active ? KAMPUS_BRAND.navy : pal.bg,
                      borderColor: active ? KAMPUS_BRAND.orange : pal.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: active ? '#FFFFFF' : pal.textSecondary,
                    }}
                  >
                    {interest}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Skills */}
          <Text style={[styles.sectionTitle, { color: pal.text, marginTop: 18 }]}>Key Skills</Text>
          <View style={[styles.chipsWrap, { marginTop: 8 }]}>
            {Array.from(new Set([...SKILL_SUGGESTIONS, ...selectedSkills])).map((skill) => {
              const active = selectedSkills.includes(skill);
              return (
                <TouchableOpacity
                  key={skill}
                  onPress={() => toggleItem(selectedSkills, setSelectedSkills, skill)}
                  style={[
                    styles.tagChip,
                    {
                      backgroundColor: active ? KAMPUS_BRAND.blue : pal.bg,
                      borderColor: active ? KAMPUS_BRAND.blue : pal.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: active ? '#FFFFFF' : pal.textSecondary,
                    }}
                  >
                    {active ? `✓ ${skill}` : skill}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.addSkillRow}>
            <TextInput
              value={customSkill}
              onChangeText={setCustomSkill}
              placeholder="Add custom skill (e.g. FastAPI, Rust)"
              placeholderTextColor={pal.textMuted}
              onSubmitEditing={handleAddSkill}
              style={[styles.skillInput, { backgroundColor: pal.bg, borderColor: pal.border, color: pal.text }]}
            />
            <TouchableOpacity onPress={handleAddSkill} style={styles.addSkillBtn}>
              <Plus size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <AuthField
            label="Short Bio"
            optionalTag="Optional"
            placeholder="What are you learning or building this semester?"
            value={bio}
            onChangeText={setBio}
          />

          <AuthPrimaryButton
            title="Enter KAMPUS Home"
            onPress={handleFinish}
            loading={submitting}
            iconRight={<ArrowRight size={17} color="#FFFFFF" />}
          />
        </View>
        <KampusBottomAccent />
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  scrollBody: {
    flexGrow: 1,
    paddingHorizontal: 16,
  },
  headerWrap: {
    alignItems: 'center',
    marginBottom: 16,
  },
  verifiedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: 'rgba(247, 148, 29, 0.14)',
  },
  verifiedChipText: {
    color: KAMPUS_BRAND.orange,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    marginTop: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
    maxWidth: 330,
  },
  summaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
  },
  alertBox: {
    padding: 11,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  sectionSub: {
    fontSize: 12,
    marginTop: 3,
    marginBottom: 10,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tagChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  addSkillRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    marginBottom: 14,
  },
  skillInput: {
    flex: 1,
    height: 44,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13.5,
  },
  addSkillBtn: {
    width: 44,
    height: 44,
    borderRadius: 11,
    backgroundColor: KAMPUS_BRAND.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default OnboardingScreen;
