import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Linking,
  Share,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  GitCompare,
  Trash2,
  Share2,
  Bookmark,
  GraduationCap,
  Award,
  Briefcase,
  ExternalLink,
  Calendar,
  ListChecks,
  BellPlus,
  Upload,
  Plus,
  FolderPlus,
  ChevronDown,
  ChevronUp,
  X,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { BorderRadius, Shadows } from '../../theme/tokens';
import {
  collegeExplorerApi,
  formatINR,
  type EligibilityCheckResponse,
  type RecommendationResponse,
} from '../../services/collegeExplorerApi';
import { CollegeCard } from './CollegeCard';
import type {
  AdmissionTrackerEntry,
  CareerCourseGuide,
  CollegeRecord,
  EntranceExamProfile,
  ExplorerScholarship,
  SavedCollegeEntry,
  ScholarshipApplicationStatus,
  ScholarshipStatusEntry,
  ShortlistCollection,
  StudentPreferences,
  TrackerApplicationStatus,
} from '../../../../src/types/collegeExplorer';

// ============================================================================
// 1. AI RECOMMENDER, ELIGIBILITY CHECKER & PREDICTOR VIEW
// ============================================================================
export const AiRecommenderAndEligibilityView: React.FC<{
  colleges: CollegeRecord[];
  savedIds: string[];
  compareIds: string[];
  initialPreferences: StudentPreferences | null;
  token?: string | null;
  userId?: string | null;
  onOpenCollege: (c: CollegeRecord) => void;
  onToggleSave: (collegeId: string) => void;
  onToggleCompare: (collegeId: string) => void;
  onPreferencesSaved: (prefs: StudentPreferences) => void;
}> = ({
  colleges,
  savedIds,
  compareIds,
  initialPreferences,
  token,
  userId,
  onOpenCollege,
  onToggleSave,
  onToggleCompare,
  onPreferencesSaved,
}) => {
  const { colors, isDark } = useTheme();
  const [subMode, setSubMode] = useState<'recommend' | 'eligibility'>('recommend');

  // Preferences form
  const [degree, setDegree] = useState(initialPreferences?.interestedDegree || 'B.Tech');
  const [specialization, setSpecialization] = useState(
    initialPreferences?.interestedSpecialization || 'Computer Science'
  );
  const [statePref, setStatePref] = useState(initialPreferences?.preferredStates?.[0] || '');
  const [budgetText, setBudgetText] = useState(
    initialPreferences?.maxAnnualBudgetINR ? String(initialPreferences.maxAnnualBudgetINR) : '250000'
  );
  const [instPref, setInstPref] = useState<'Any' | 'Government' | 'Private' | 'Autonomous'>(
    initialPreferences?.institutionPreference || 'Any'
  );
  const [examPref, setExamPref] = useState(initialPreferences?.entranceExam || 'JEE Main');
  const [hostelRequired, setHostelRequired] = useState(initialPreferences?.hostelRequired ?? true);
  const [scholarshipRequired, setScholarshipRequired] = useState(
    initialPreferences?.scholarshipRequired ?? true
  );
  const [includeAi, setIncludeAi] = useState(false);

  const [loadingRec, setLoadingRec] = useState(false);
  const [recResult, setRecResult] = useState<RecommendationResponse | null>(null);
  const [activeBucket, setActiveBucket] = useState<
    'bestMatches' | 'budgetFriendly' | 'locationMatches' | 'governmentMatches' | 'scholarshipOptions'
  >('bestMatches');

  // Eligibility checker state
  const [eligCollegeId, setEligCollegeId] = useState(colleges[0]?.id || '');
  const [eligQualification, setEligQualification] = useState('10+2 with PCM');
  const [eligExam, setEligExam] = useState('JEE Main');
  const [eligPercentage, setEligPercentage] = useState('84');
  const [loadingElig, setLoadingElig] = useState(false);
  const [eligResult, setEligResult] = useState<EligibilityCheckResponse | null>(null);

  const handleRunRecommendations = async () => {
    setLoadingRec(true);
    try {
      const prefs: Partial<StudentPreferences> = {
        qualification: 'Class 12 / 10+2',
        currentClassOrDegree: 'Class 12',
        interestedDegree: degree.trim(),
        interestedSpecialization: specialization.trim(),
        preferredStates: statePref.trim() ? [statePref.trim()] : [],
        maxAnnualBudgetINR: budgetText.trim() ? Number(budgetText) || null : null,
        institutionPreference: instPref,
        entranceExam: examPref.trim(),
        hostelRequired,
        scholarshipRequired,
      };
      const saved = await collegeExplorerApi.savePreferences(prefs, token, userId);
      onPreferencesSaved(saved);
      const data = await collegeExplorerApi.getRecommendations(saved, includeAi, token, userId);
      setRecResult(data);
    } catch (err: any) {
      Alert.alert('Recommendation Error', err.message || 'Could not compute recommendations.');
    } finally {
      setLoadingRec(false);
    }
  };

  const handleRunEligibility = async () => {
    if (!eligCollegeId) {
      Alert.alert('Select College', 'Please choose a college to evaluate criteria.');
      return;
    }
    setLoadingElig(true);
    try {
      const res = await collegeExplorerApi.checkEligibility(
        {
          collegeId: eligCollegeId,
          qualification: eligQualification.trim(),
          examName: eligExam.trim(),
          percentage: eligPercentage.trim(),
        },
        token,
        userId
      );
      setEligResult(res);
    } catch (err: any) {
      Alert.alert('Eligibility Notice', err.message || 'Could not evaluate eligibility.');
    } finally {
      setLoadingElig(false);
    }
  };

  return (
    <View>
      <View style={styles.pillSwitcher}>
        <TouchableOpacity
          onPress={() => setSubMode('recommend')}
          style={[
            styles.switchBtn,
            subMode === 'recommend' && { backgroundColor: colors.primary },
          ]}
        >
          <Sparkles size={14} color={subMode === 'recommend' ? '#fff' : colors.textMuted} />
          <Text style={[styles.switchTxt, { color: subMode === 'recommend' ? '#fff' : colors.textSecondary }]}>
            AI Recommender
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setSubMode('eligibility')}
          style={[
            styles.switchBtn,
            subMode === 'eligibility' && { backgroundColor: colors.primary },
          ]}
        >
          <CheckCircle2 size={14} color={subMode === 'eligibility' ? '#fff' : colors.textMuted} />
          <Text style={[styles.switchTxt, { color: subMode === 'eligibility' ? '#fff' : colors.textSecondary }]}>
            Eligibility Checker
          </Text>
        </TouchableOpacity>
      </View>

      {subMode === 'recommend' ? (
        <View>
          <View style={[styles.cardPanel, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
            <Text style={[styles.panelTitle, { color: colors.text }]}>Personalized Match Profile</Text>
            <Text style={[styles.panelSub, { color: colors.textMuted }]}>
              Preferences are saved to your student profile and matched strictly against published fees, locations, and exams.
            </Text>

            <View style={styles.formRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.lbl, { color: colors.textSecondary }]}>Target Degree</Text>
                <TextInput
                  value={degree}
                  onChangeText={setDegree}
                  placeholder="B.Tech / MBBS / MBA / B.Com"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.lbl, { color: colors.textSecondary }]}>Specialization</Text>
                <TextInput
                  value={specialization}
                  onChangeText={setSpecialization}
                  placeholder="CS, Economics, Nursing"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
                />
              </View>
            </View>

            <View style={styles.formRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.lbl, { color: colors.textSecondary }]}>Preferred State</Text>
                <TextInput
                  value={statePref}
                  onChangeText={setStatePref}
                  placeholder="e.g. Maharashtra, Delhi"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.lbl, { color: colors.textSecondary }]}>Max Annual Fee (₹)</Text>
                <TextInput
                  value={budgetText}
                  onChangeText={setBudgetText}
                  keyboardType="numeric"
                  placeholder="250000"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
                />
              </View>
            </View>

            <Text style={[styles.lbl, { color: colors.textSecondary }]}>Entrance Exam Route</Text>
            <TextInput
              value={examPref}
              onChangeText={setExamPref}
              placeholder="JEE Main, NEET-UG, CUET-UG, CAT, CLAT"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text, marginBottom: 10 }]}
            />

            <Text style={[styles.lbl, { color: colors.textSecondary }]}>Institution Type Preference</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
              {(['Any', 'Government', 'Private', 'Autonomous'] as const).map((p) => (
                <TouchableOpacity
                  key={p}
                  onPress={() => setInstPref(p)}
                  style={[
                    styles.chip,
                    { backgroundColor: instPref === p ? colors.primary : colors.surfaceElevated, marginRight: 6 },
                  ]}
                >
                  <Text style={{ color: instPref === p ? '#fff' : colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
                    {p}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={styles.toggleRow}>
              <TouchableOpacity
                onPress={() => setHostelRequired(!hostelRequired)}
                style={[styles.chip, { backgroundColor: hostelRequired ? colors.primaryLight : colors.surfaceElevated }]}
              >
                <Text style={{ color: hostelRequired ? colors.primary : colors.textMuted, fontSize: 11, fontWeight: '700' }}>
                  {hostelRequired ? '✓ Hostel Required' : 'Hostel Optional'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setScholarshipRequired(!scholarshipRequired)}
                style={[styles.chip, { backgroundColor: scholarshipRequired ? colors.primaryLight : colors.surfaceElevated }]}
              >
                <Text style={{ color: scholarshipRequired ? colors.primary : colors.textMuted, fontSize: 11, fontWeight: '700' }}>
                  {scholarshipRequired ? '✓ Scholarships Preferred' : 'Scholarships Optional'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setIncludeAi(!includeAi)}
                style={[styles.chip, { backgroundColor: includeAi ? '#f59e0b25' : colors.surfaceElevated }]}
              >
                <Text style={{ color: includeAi ? '#f59e0b' : colors.textMuted, fontSize: 11, fontWeight: '700' }}>
                  {includeAi ? '★ AI Summary ON' : 'Rule Engine Only'}
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={handleRunRecommendations}
              disabled={loadingRec}
              style={[styles.primaryBtn, { backgroundColor: colors.primary, marginTop: 12 }]}
            >
              {loadingRec ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Sparkles size={16} color="#fff" />
                  <Text style={styles.primaryBtnText}>Generate Preference Matches</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {recResult && (
            <View style={{ marginTop: 14 }}>
              {recResult.aiSummary && (
                <View style={[styles.cardPanel, { backgroundColor: isDark ? '#141C2B' : '#FFF7ED', borderColor: '#F7941D', marginBottom: 12 }]}>
                  <Text style={[styles.lbl, { color: isDark ? '#F7941D' : '#092653' }]}>KAMPUS AI COUNSELOR SUMMARY</Text>
                  <Text style={{ color: colors.text, fontSize: 13, lineHeight: 19, marginTop: 4 }}>
                    {recResult.aiSummary}
                  </Text>
                </View>
              )}

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                {[
                  { id: 'bestMatches', lbl: `Best Matches (${recResult.categories.bestMatches.length})` },
                  { id: 'budgetFriendly', lbl: `Budget-Friendly (${recResult.categories.budgetFriendly.length})` },
                  { id: 'locationMatches', lbl: `Location (${recResult.categories.locationMatches.length})` },
                  { id: 'governmentMatches', lbl: `Govt Colleges (${recResult.categories.governmentMatches.length})` },
                  { id: 'scholarshipOptions', lbl: `Scholarships (${recResult.categories.scholarshipOptions.length})` },
                ].map((b) => (
                  <TouchableOpacity
                    key={b.id}
                    onPress={() => setActiveBucket(b.id as any)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: activeBucket === b.id ? colors.primary : colors.surface,
                        borderColor: colors.border,
                        borderWidth: 1,
                        marginRight: 6,
                      },
                    ]}
                  >
                    <Text style={{ color: activeBucket === b.id ? '#fff' : colors.textSecondary, fontSize: 12, fontWeight: '700' }}>
                      {b.lbl}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {(recResult.categories[activeBucket] || []).map((entry) => (
                <CollegeCard
                  key={entry.college.id}
                  college={entry.college}
                  isSaved={savedIds.includes(entry.college.id)}
                  isCompared={compareIds.includes(entry.college.id)}
                  reasons={entry.reasons}
                  onPressDetails={() => onOpenCollege(entry.college)}
                  onToggleSave={() => onToggleSave(entry.college.id)}
                  onToggleCompare={() => onToggleCompare(entry.college.id)}
                />
              ))}

              <Text style={[styles.disclaimer, { color: colors.textMuted }]}>{recResult.disclaimer}</Text>
            </View>
          )}
        </View>
      ) : (
        <View style={[styles.cardPanel, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
          <Text style={[styles.panelTitle, { color: colors.text }]}>Official Eligibility Verification</Text>
          <Text style={[styles.panelSub, { color: colors.textMuted }]}>
            Checks your qualification, marks, and entrance exam against published college criteria without estimating guaranteed admission.
          </Text>

          <Text style={[styles.lbl, { color: colors.textSecondary }]}>Select Institution</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
            {colleges.map((c) => (
              <TouchableOpacity
                key={c.id}
                onPress={() => setEligCollegeId(c.id)}
                style={[
                  styles.chip,
                  { backgroundColor: eligCollegeId === c.id ? colors.primary : colors.surfaceElevated, marginRight: 6 },
                ]}
              >
                <Text style={{ color: eligCollegeId === c.id ? '#fff' : colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
                  {c.shortName}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={[styles.lbl, { color: colors.textSecondary, marginTop: 6 }]}>Academic Qualification</Text>
          <TextInput
            value={eligQualification}
            onChangeText={setEligQualification}
            placeholder="e.g. 10+2 PCM, Bachelor Degree"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text, marginBottom: 8 }]}
          />

          <View style={styles.formRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.lbl, { color: colors.textSecondary }]}>Entrance Exam</Text>
              <TextInput
                value={eligExam}
                onChangeText={setEligExam}
                placeholder="JEE Main / NEET-UG / CLAT"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.lbl, { color: colors.textSecondary }]}>Marks (%)</Text>
              <TextInput
                value={eligPercentage}
                onChangeText={setEligPercentage}
                keyboardType="numeric"
                placeholder="85"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
              />
            </View>
          </View>

          <TouchableOpacity
            onPress={handleRunEligibility}
            disabled={loadingElig}
            style={[styles.primaryBtn, { backgroundColor: colors.primary, marginTop: 12 }]}
          >
            {loadingElig ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>Verify Published Eligibility</Text>
            )}
          </TouchableOpacity>

          {eligResult && (
            <View style={[styles.resultBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: '800',
                  color:
                    eligResult.status === 'Meets Published Criteria'
                      ? colors.success
                      : eligResult.status === 'Does Not Meet Published Criteria'
                      ? colors.error
                      : colors.warning,
                }}
              >
                {eligResult.status}
              </Text>
              <Text style={[styles.panelSub, { color: colors.textSecondary, marginTop: 4 }]}>
                {eligResult.courseName}: {eligResult.publishedCriteria}
              </Text>
              {eligResult.satisfied.map((s, idx) => (
                <Text key={idx} style={{ color: colors.success, fontSize: 12, marginTop: 4 }}>
                  ✓ {s}
                </Text>
              ))}
              {eligResult.notSatisfied.map((s, idx) => (
                <Text key={idx} style={{ color: colors.error, fontSize: 12, marginTop: 4 }}>
                  ✕ {s}
                </Text>
              ))}
              {eligResult.missingInformation.map((m, idx) => (
                <Text key={idx} style={{ color: colors.warning, fontSize: 12, marginTop: 4 }}>
                  ! Missing: {m}
                </Text>
              ))}
              <Text style={[styles.disclaimer, { color: colors.textMuted, marginTop: 8 }]}>
                {eligResult.disclaimer}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
};

// ============================================================================
// 2. COLLEGE COMPARISON MATRIX (2–4 COLLEGES)
// ============================================================================
export const CollegeCompareView: React.FC<{
  allColleges: CollegeRecord[];
  compareIds: string[];
  token?: string | null;
  userId?: string | null;
  onRemoveCompare: (id: string) => void;
  onAddCompare: (id: string) => void;
  onClearCompare: () => void;
  onOpenCollege: (c: CollegeRecord) => void;
}> = ({
  allColleges,
  compareIds,
  token,
  userId,
  onRemoveCompare,
  onAddCompare,
  onClearCompare,
  onOpenCollege,
}) => {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);

  const selected = useMemo(
    () => compareIds.map((id) => allColleges.find((c) => c.id === id)).filter(Boolean) as CollegeRecord[],
    [compareIds, allColleges]
  );

  const availableToAdd = allColleges.filter((c) => !compareIds.includes(c.id));

  const handleSaveAndShare = async () => {
    if (selected.length < 2) {
      Alert.alert('Need More Colleges', 'Select at least 2 colleges (up to 4) to save comparison.');
      return;
    }
    setSaving(true);
    try {
      const res = await collegeExplorerApi.saveComparison(
        selected.map((c) => c.id),
        selected.map((c) => c.shortName).join(' vs '),
        token,
        userId
      );
      await Share.share({
        title: res.comparison.title,
        message: `College Comparison (${res.comparison.title}):\n` +
          selected.map((c) => `• ${c.name} (${c.city}): ${c.feeInfo.tuitionRangeLabel}`).join('\n') +
          `\n\nShare Code: ${res.comparison.shareCode}`,
      });
    } catch (err: any) {
      Alert.alert('Comparison Saved Locally', err.message || 'Could not sync share code.');
    } finally {
      setSaving(false);
    }
  };

  const rows: Array<{ label: string; value: (c: CollegeRecord) => string }> = [
    { label: 'Category', value: (c) => c.primaryCategory },
    { label: 'Location', value: (c) => `${c.city}, ${c.state}` },
    { label: 'Established', value: (c) => String(c.establishmentYear || 'Not Available') },
    { label: 'NIRF Rank', value: (c) => (c.nirfRankInfo ? `#${c.nirfRankInfo.rank} (${c.nirfRankInfo.year})` : 'Not Available') },
    { label: 'Accreditation', value: (c) => c.accreditation || 'Not Available' },
    { label: 'Annual Tuition', value: (c) => c.feeInfo.tuitionRangeLabel || 'Not Available' },
    { label: 'Hostel Facility', value: (c) => (c.facilities.hostel ? c.feeInfo.hostelFeeLabel : 'Not Available') },
    { label: 'Scholarships', value: (c) => (c.scholarshipAvailable ? 'Available (See Portal)' : 'Not Available') },
    { label: 'Entrance Exams', value: (c) => c.entranceExams.join(', ') || 'Not Available' },
    { label: 'Programs', value: (c) => c.courses.map((cr) => cr.degreeShort).join(', ') || 'Not Available' },
    { label: 'Placement Cell', value: (c) => c.placementInfo.averagePackageLabel || 'Refer Official PDF' },
  ];

  return (
    <View>
      <View style={[styles.cardPanel, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
        <View style={styles.rowBetween}>
          <Text style={[styles.panelTitle, { color: colors.text }]}>
            Side-by-Side Comparison ({selected.length}/4)
          </Text>
          {selected.length > 0 && (
            <TouchableOpacity onPress={onClearCompare}>
              <Text style={{ color: colors.error, fontSize: 12, fontWeight: '700' }}>Clear All</Text>
            </TouchableOpacity>
          )}
        </View>

        {selected.length < 4 && availableToAdd.length > 0 && (
          <View style={{ marginTop: 8 }}>
            <Text style={[styles.lbl, { color: colors.textMuted }]}>Quick Add College to Compare:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
              {availableToAdd.slice(0, 8).map((c) => (
                <TouchableOpacity
                  key={c.id}
                  onPress={() => onAddCompare(c.id)}
                  style={[styles.chip, { backgroundColor: colors.surfaceElevated, marginRight: 6 }]}
                >
                  <Plus size={12} color={colors.primary} />
                  <Text style={{ color: colors.text, fontSize: 11, fontWeight: '600' }}>{c.shortName}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {selected.length < 2 ? (
          <View style={{ paddingVertical: 28, alignItems: 'center' }}>
            <GitCompare size={38} color={colors.textMuted} />
            <Text style={[styles.panelTitle, { color: colors.text, marginTop: 10 }]}>
              Select 2 to 4 Colleges
            </Text>
            <Text style={[styles.panelSub, { color: colors.textMuted, textAlign: 'center' }]}>
              Tap Compare on any college card or select from the quick chips above to inspect factual differences side-by-side.
            </Text>
          </View>
        ) : (
          <View style={{ marginTop: 14 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator>
              <View>
                {/* Header Columns */}
                <View style={styles.cmpRow}>
                  <View style={[styles.cmpMetricCell, { backgroundColor: colors.surfaceElevated }]}>
                    <Text style={[styles.lbl, { color: colors.textMuted }]}>CRITERIA</Text>
                  </View>
                  {selected.map((col) => (
                    <View key={col.id} style={[styles.cmpColCell, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
                      <TouchableOpacity onPress={() => onRemoveCompare(col.id)} style={{ alignSelf: 'flex-end' }}>
                        <X size={14} color={colors.error} />
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => onOpenCollege(col)}>
                        <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 13 }} numberOfLines={2}>
                          {col.shortName}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>

                {rows.map((r) => (
                  <View key={r.label} style={[styles.cmpRow, { borderTopWidth: 1, borderTopColor: colors.borderLight }]}>
                    <View style={styles.cmpMetricCell}>
                      <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '700' }}>{r.label}</Text>
                    </View>
                    {selected.map((col) => (
                      <View key={col.id} style={[styles.cmpColCell, { borderColor: colors.borderLight }]}>
                        <Text style={{ color: colors.text, fontSize: 12, lineHeight: 17 }}>{r.value(col)}</Text>
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>

            <TouchableOpacity
              onPress={handleSaveAndShare}
              disabled={saving}
              style={[styles.primaryBtn, { backgroundColor: colors.primary, marginTop: 14 }]}
            >
              <Share2 size={15} color="#fff" />
              <Text style={styles.primaryBtnText}>
                {saving ? 'Saving...' : 'Save & Share Comparison Matrix'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
};

// ============================================================================
// 3. ENTRANCE EXAMS, SCHOLARSHIPS & CAREER GUIDANCE HUB
// ============================================================================
export const ExamsScholarshipsCareerView: React.FC<{
  exams: EntranceExamProfile[];
  scholarships: ExplorerScholarship[];
  scholarshipStatuses: ScholarshipStatusEntry[];
  careerGuides: CareerCourseGuide[];
  token?: string | null;
  userId?: string | null;
  onUpdateScholarshipStatuses: (statuses: ScholarshipStatusEntry[]) => void;
}> = ({
  exams,
  scholarships,
  scholarshipStatuses,
  careerGuides,
  token,
  userId,
  onUpdateScholarshipStatuses,
}) => {
  const { colors } = useTheme();
  const [subTab, setSubTab] = useState<'exams' | 'scholarships' | 'career'>('exams');
  const [examFilter, setExamFilter] = useState<'All' | 'National' | 'University'>('All');
  const [schFilter, setSchFilter] = useState<string>('All');

  const openPortal = (url: string) => {
    if (url.startsWith('https://') || url.startsWith('http://')) Linking.openURL(url);
  };

  const handleStatusChange = async (scholarshipId: string, status: ScholarshipApplicationStatus) => {
    try {
      const updated = await collegeExplorerApi.updateScholarshipStatus(
        scholarshipId,
        status,
        undefined,
        token,
        userId
      );
      onUpdateScholarshipStatuses(updated);
    } catch (err: any) {
      Alert.alert('Status Error', err.message || 'Could not update status.');
    }
  };

  return (
    <View>
      <View style={styles.pillSwitcher}>
        <TouchableOpacity
          onPress={() => setSubTab('exams')}
          style={[styles.switchBtn, subTab === 'exams' && { backgroundColor: colors.primary }]}
        >
          <GraduationCap size={14} color={subTab === 'exams' ? '#fff' : colors.textMuted} />
          <Text style={[styles.switchTxt, { color: subTab === 'exams' ? '#fff' : colors.textSecondary }]}>
            Exams ({exams.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setSubTab('scholarships')}
          style={[styles.switchBtn, subTab === 'scholarships' && { backgroundColor: colors.primary }]}
        >
          <Award size={14} color={subTab === 'scholarships' ? '#fff' : colors.textMuted} />
          <Text style={[styles.switchTxt, { color: subTab === 'scholarships' ? '#fff' : colors.textSecondary }]}>
            Scholarships
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setSubTab('career')}
          style={[styles.switchBtn, subTab === 'career' && { backgroundColor: colors.primary }]}
        >
          <Briefcase size={14} color={subTab === 'career' ? '#fff' : colors.textMuted} />
          <Text style={[styles.switchTxt, { color: subTab === 'career' ? '#fff' : colors.textSecondary }]}>
            Courses & Careers
          </Text>
        </TouchableOpacity>
      </View>

      {subTab === 'exams' && (
        <View>
          <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
            {(['All', 'National', 'University'] as const).map((lvl) => (
              <TouchableOpacity
                key={lvl}
                onPress={() => setExamFilter(lvl)}
                style={[styles.chip, { backgroundColor: examFilter === lvl ? colors.primary : colors.surface, borderColor: colors.border, borderWidth: 1 }]}
              >
                <Text style={{ color: examFilter === lvl ? '#fff' : colors.textSecondary, fontSize: 12, fontWeight: '700' }}>
                  {lvl}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {exams
            .filter((e) => examFilter === 'All' || e.level === examFilter)
            .map((ex) => (
              <View key={ex.id} style={[styles.cardPanel, { backgroundColor: colors.surface, borderColor: colors.border, marginBottom: 10 }, Shadows.card]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.panelTitle, { color: colors.text, flex: 1 }]}>{ex.shortName}</Text>
                  <View style={[styles.chip, { backgroundColor: colors.primaryLight }]}>
                    <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '700' }}>{ex.level}</Text>
                  </View>
                </View>
                <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600', marginTop: 2 }}>
                  {ex.name} · {ex.conductingAuthority}
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 6 }}>
                  Courses: {ex.eligibleCourses.join(', ')}
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4 }}>
                  Pattern: {ex.examPattern}
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 4 }}>
                  Eligibility: {ex.eligibility}
                </Text>
                <TouchableOpacity onPress={() => openPortal(ex.applicationPortalUrl)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 }}>
                  <ExternalLink size={13} color={colors.primary} />
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
                    Official Exam Portal ({ex.academicYear})
                  </Text>
                </TouchableOpacity>
              </View>
            ))}
        </View>
      )}

      {subTab === 'scholarships' && (
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
            {['All', 'Government', 'Merit-Based', 'Need-Based', 'Category-Specific', 'Private'].map((cat) => (
              <TouchableOpacity
                key={cat}
                onPress={() => setSchFilter(cat)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: schFilter === cat ? colors.primary : colors.surface,
                    borderColor: colors.border,
                    borderWidth: 1,
                    marginRight: 6,
                  },
                ]}
              >
                <Text style={{ color: schFilter === cat ? '#fff' : colors.textSecondary, fontSize: 12, fontWeight: '700' }}>
                  {cat}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {scholarships
            .filter((s) => schFilter === 'All' || s.category === schFilter)
            .map((sch) => {
              const currentStatus =
                scholarshipStatuses.find((st) => st.scholarshipId === sch.id)?.status || null;
              return (
                <View key={sch.id} style={[styles.cardPanel, { backgroundColor: colors.surface, borderColor: colors.border, marginBottom: 10 }, Shadows.card]}>
                  <Text style={[styles.panelTitle, { color: colors.text }]}>{sch.title}</Text>
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700', marginTop: 2 }}>
                    {sch.provider} · {sch.amountLabel || sch.benefits}
                  </Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4 }}>{sch.eligibility}</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 4 }}>
                    Deadline: {sch.deadlineISO} · Scope: {sch.stateScope || 'All India'}
                  </Text>

                  {/* Scholarship Tracking Status */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                    {(['Interested', 'Checking Eligibility', 'Documents Prepared', 'Submitted'] as ScholarshipApplicationStatus[]).map((st) => (
                      <TouchableOpacity
                        key={st}
                        onPress={() => handleStatusChange(sch.id, st)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: currentStatus === st ? colors.success : colors.surfaceElevated,
                            marginRight: 6,
                          },
                        ]}
                      >
                        <Text style={{ color: currentStatus === st ? '#fff' : colors.textSecondary, fontSize: 10, fontWeight: '700' }}>
                          {st}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  <TouchableOpacity onPress={() => openPortal(sch.officialSourceUrl)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 10 }}>
                    <ExternalLink size={13} color={colors.primary} />
                    <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Open Official Scholarship Portal</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
        </View>
      )}

      {subTab === 'career' && (
        <View>
          {careerGuides.map((g) => (
            <View key={g.id} style={[styles.cardPanel, { backgroundColor: colors.surface, borderColor: colors.border, marginBottom: 10 }, Shadows.card]}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>{g.title}</Text>
              <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
                {g.discipline} · {g.duration}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 6 }}>
                Eligibility: {g.eligibility}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 4 }}>
                Core Subjects: {g.coreSubjects.join(' · ')}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 4 }}>
                Skills: {g.importantSkills.join(', ')}
              </Text>
              <Text style={{ color: colors.success, fontSize: 11, fontWeight: '700', marginTop: 4 }}>
                Paths: {g.careerPaths.join(' · ')}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 11, marginTop: 4 }}>
                Relevant Exams: {g.relevantExams.join(', ')}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
};

// ============================================================================
// 4. ADMISSION PLANNER & SAVED SHORTLISTS VIEW
// ============================================================================
export const AdmissionPlannerAndSavedView: React.FC<{
  colleges: CollegeRecord[];
  admissions: AdmissionTrackerEntry[];
  savedColleges: SavedCollegeEntry[];
  collections: ShortlistCollection[];
  token?: string | null;
  userId?: string | null;
  onAdmissionsChange: (list: AdmissionTrackerEntry[]) => void;
  onSavedChange: (list: SavedCollegeEntry[]) => void;
  onCollectionsChange: (list: ShortlistCollection[]) => void;
  onOpenCollege: (c: CollegeRecord) => void;
  onToggleCompare: (id: string) => void;
}> = ({
  colleges,
  admissions,
  savedColleges,
  collections,
  token,
  userId,
  onAdmissionsChange,
  onSavedChange,
  onCollectionsChange,
  onOpenCollege,
  onToggleCompare,
}) => {
  const { colors } = useTheme();
  const [subTab, setSubTab] = useState<'planner' | 'saved'>('planner');
  const [selectedFolder, setSelectedFolder] = useState<string>('All');
  const [newFolderName, setNewFolderName] = useState('');
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(admissions[0]?.id || null);

  const handleUpdatePlan = async (id: string, patch: Partial<AdmissionTrackerEntry>) => {
    try {
      const updated = await collegeExplorerApi.updateAdmissionPlan(id, patch, token, userId);
      onAdmissionsChange(admissions.map((a) => (a.id === id ? updated : a)));
    } catch (err: any) {
      Alert.alert('Update Error', err.message || 'Could not update admission plan.');
    }
  };

  const handleToggleChecklist = (plan: AdmissionTrackerEntry, itemId: string) => {
    const nextList = plan.checklist.map((c) =>
      c.id === itemId ? { ...c, completed: !c.completed } : c
    );
    handleUpdatePlan(plan.id, { checklist: nextList });
  };

  const handleUploadPlanDoc = async (plan: AdmissionTrackerEntry) => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]) return;
      const asset = picked.assets[0];
      if ((asset.size || 0) > 5 * 1024 * 1024) {
        Alert.alert('File Too Large', 'Maximum document size allowed is 5 MB.');
        return;
      }
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      const base64Data: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to encode file'));
        reader.readAsDataURL(blob);
      });
      const uploaded = await collegeExplorerApi.uploadAdmissionDoc(
        {
          fileName: asset.name || `document_${Date.now()}.pdf`,
          mimeType: asset.mimeType || 'application/pdf',
          base64Data,
        },
        token,
        userId
      );
      await handleUpdatePlan(plan.id, { documents: [...(plan.documents || []), uploaded] });
      Alert.alert('Document Uploaded', `${uploaded.fileName} is securely attached to your plan.`);
    } catch (err: any) {
      Alert.alert('Upload Failed', err.message || 'Could not upload document.');
    }
  };

  const handleReminder = async (plan: AdmissionTrackerEntry) => {
    try {
      const dateStr = plan.deadlineISO || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
      const res = await collegeExplorerApi.scheduleReminderNotification(
        {
          title: `${plan.courseName} Application`,
          collegeName: plan.collegeName,
          dateISO: dateStr,
        },
        token,
        userId
      );
      Alert.alert('Reminder Active', res.message);
    } catch (err: any) {
      Alert.alert('Reminder Notice', err.message || 'Could not schedule reminder.');
    }
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    try {
      const updated = await collegeExplorerApi.createCollection(newFolderName.trim(), token, userId);
      onCollectionsChange(updated);
      setNewFolderName('');
    } catch (err: any) {
      Alert.alert('Folder Error', err.message || 'Could not create collection.');
    }
  };

  const filteredSaved = savedColleges
    .filter((s) => selectedFolder === 'All' || s.collectionName === selectedFolder)
    .map((s) => ({ entry: s, college: colleges.find((c) => c.id === s.collegeId) }))
    .filter((item): item is { entry: SavedCollegeEntry; college: CollegeRecord } => Boolean(item.college));

  return (
    <View>
      <View style={styles.pillSwitcher}>
        <TouchableOpacity
          onPress={() => setSubTab('planner')}
          style={[styles.switchBtn, subTab === 'planner' && { backgroundColor: colors.primary }]}
        >
          <ListChecks size={14} color={subTab === 'planner' ? '#fff' : colors.textMuted} />
          <Text style={[styles.switchTxt, { color: subTab === 'planner' ? '#fff' : colors.textSecondary }]}>
            Admission Planner ({admissions.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setSubTab('saved')}
          style={[styles.switchBtn, subTab === 'saved' && { backgroundColor: colors.primary }]}
        >
          <Bookmark size={14} color={subTab === 'saved' ? '#fff' : colors.textMuted} />
          <Text style={[styles.switchTxt, { color: subTab === 'saved' ? '#fff' : colors.textSecondary }]}>
            Saved Shortlist ({savedColleges.length})
          </Text>
        </TouchableOpacity>
      </View>

      {subTab === 'planner' ? (
        admissions.length === 0 ? (
          <View style={[styles.cardPanel, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center', paddingVertical: 28 }]}>
            <ListChecks size={40} color={colors.textMuted} />
            <Text style={[styles.panelTitle, { color: colors.text, marginTop: 10 }]}>Your Admission Planner is Empty</Text>
            <Text style={[styles.panelSub, { color: colors.textMuted, textAlign: 'center' }]}>
              Open any college profile and tap "Add to Admission Plan" to track application statuses, deadlines, and document checklists.
            </Text>
          </View>
        ) : (
          admissions.map((plan) => {
            const doneCount = plan.checklist.filter((c) => c.completed).length;
            const totalCount = plan.checklist.length || 1;
            const expanded = expandedPlanId === plan.id;
            return (
              <View key={plan.id} style={[styles.cardPanel, { backgroundColor: colors.surface, borderColor: colors.border, marginBottom: 12 }, Shadows.card]}>
                <TouchableOpacity
                  onPress={() => setExpandedPlanId(expanded ? null : plan.id)}
                  style={styles.rowBetween}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.panelTitle, { color: colors.text }]}>{plan.collegeName}</Text>
                    <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
                      {plan.courseName} · {plan.status}
                    </Text>
                    <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>
                      Checklist: {doneCount}/{totalCount} completed · Docs: {plan.documents.length} uploaded
                    </Text>
                  </View>
                  {expanded ? <ChevronUp size={18} color={colors.textMuted} /> : <ChevronDown size={18} color={colors.textMuted} />}
                </TouchableOpacity>

                {expanded && (
                  <View style={{ marginTop: 12 }}>
                    <Text style={[styles.lbl, { color: colors.textMuted }]}>APPLICATION STATUS</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
                      {(['Interested', 'Researching', 'Application Started', 'Applied', 'Counselling', 'Admitted', 'Selected', 'Rejected'] as TrackerApplicationStatus[]).map((st) => (
                        <TouchableOpacity
                          key={st}
                          onPress={() => handleUpdatePlan(plan.id, { status: st })}
                          style={[
                            styles.chip,
                            { backgroundColor: plan.status === st ? colors.primary : colors.surfaceElevated, marginRight: 6 },
                          ]}
                        >
                          <Text style={{ color: plan.status === st ? '#fff' : colors.textSecondary, fontSize: 11, fontWeight: '700' }}>
                            {st}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>

                    <Text style={[styles.lbl, { color: colors.textMuted, marginTop: 8 }]}>DOCUMENT CHECKLIST</Text>
                    {plan.checklist.map((chk) => (
                      <TouchableOpacity
                        key={chk.id}
                        onPress={() => handleToggleChecklist(plan, chk.id)}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 }}
                      >
                        <CheckCircle2 size={16} color={chk.completed ? colors.success : colors.textMuted} />
                        <Text
                          style={{
                            color: chk.completed ? colors.textMuted : colors.text,
                            textDecorationLine: chk.completed ? 'line-through' : 'none',
                            fontSize: 12,
                          }}
                        >
                          {chk.label}
                        </Text>
                      </TouchableOpacity>
                    ))}

                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                      <TouchableOpacity
                        onPress={() => handleUploadPlanDoc(plan)}
                        style={[styles.secondaryBtn, { borderColor: colors.primary, flex: 1 }]}
                      >
                        <Upload size={14} color={colors.primary} />
                        <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Attach Document</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleReminder(plan)}
                        style={[styles.secondaryBtn, { borderColor: colors.border, flex: 1 }]}
                      >
                        <BellPlus size={14} color={colors.text} />
                        <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Notify Deadline</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => {
                          Alert.alert('Remove Plan', 'Delete this admission tracker entry?', [
                            { text: 'Cancel', style: 'cancel' },
                            {
                              text: 'Delete',
                              style: 'destructive',
                              onPress: async () => {
                                await collegeExplorerApi.deleteAdmissionPlan(plan.id, token, userId);
                                onAdmissionsChange(admissions.filter((a) => a.id !== plan.id));
                              },
                            },
                          ]);
                        }}
                        style={{ padding: 8 }}
                      >
                        <Trash2 size={16} color={colors.error} />
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            );
          })
        )
      ) : (
        <View>
          <View style={[styles.cardPanel, { backgroundColor: colors.surface, borderColor: colors.border, marginBottom: 12 }]}>
            <Text style={[styles.lbl, { color: colors.textSecondary }]}>Shortlist Folders (Dream / Target / Options)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 8 }}>
              <TouchableOpacity
                onPress={() => setSelectedFolder('All')}
                style={[styles.chip, { backgroundColor: selectedFolder === 'All' ? colors.primary : colors.surfaceElevated, marginRight: 6 }]}
              >
                <Text style={{ color: selectedFolder === 'All' ? '#fff' : colors.textSecondary, fontSize: 11, fontWeight: '700' }}>
                  All ({savedColleges.length})
                </Text>
              </TouchableOpacity>
              {collections.map((f) => (
                <TouchableOpacity
                  key={f.id}
                  onPress={() => setSelectedFolder(f.name)}
                  style={[styles.chip, { backgroundColor: selectedFolder === f.name ? colors.primary : colors.surfaceElevated, marginRight: 6 }]}
                >
                  <Text style={{ color: selectedFolder === f.name ? '#fff' : colors.textSecondary, fontSize: 11, fontWeight: '700' }}>
                    {f.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={newFolderName}
                onChangeText={setNewFolderName}
                placeholder="New shortlist folder name..."
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { flex: 1, backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
              />
              <TouchableOpacity onPress={handleCreateFolder} style={[styles.primaryBtn, { backgroundColor: colors.primary, paddingHorizontal: 14 }]}>
                <FolderPlus size={16} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>

          {filteredSaved.length === 0 ? (
            <View style={[styles.cardPanel, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center', paddingVertical: 24 }]}>
              <Bookmark size={36} color={colors.textMuted} />
              <Text style={[styles.panelSub, { color: colors.textMuted, marginTop: 8 }]}>
                No saved colleges in "{selectedFolder}".
              </Text>
            </View>
          ) : (
            filteredSaved.map(({ college }) => (
              <CollegeCard
                key={college.id}
                college={college}
                isSaved
                isCompared={false}
                onPressDetails={() => onOpenCollege(college)}
                onToggleSave={async () => {
                  const updated = await collegeExplorerApi.toggleSaveCollege(
                    { collegeId: college.id, action: 'remove' },
                    token,
                    userId
                  );
                  onSavedChange(updated);
                }}
                onToggleCompare={() => onToggleCompare(college.id)}
              />
            ))
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  pillSwitcher: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  switchBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: BorderRadius.md,
    backgroundColor: 'rgba(148, 163, 184, 0.14)',
  },
  switchTxt: {
    fontSize: 12,
    fontWeight: '700',
  },
  cardPanel: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: 14,
  },
  panelTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  panelSub: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
    marginBottom: 10,
  },
  formRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  lbl: {
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 10,
    height: 40,
    fontSize: 13,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  toggleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  primaryBtn: {
    height: 42,
    borderRadius: BorderRadius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryBtn: {
    height: 36,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  resultBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  disclaimer: {
    fontSize: 11,
    lineHeight: 16,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cmpRow: {
    flexDirection: 'row',
  },
  cmpMetricCell: {
    width: 110,
    padding: 8,
    justifyContent: 'center',
  },
  cmpColCell: {
    width: 155,
    padding: 8,
    borderLeftWidth: 1,
  },
});
