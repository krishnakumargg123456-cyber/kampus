import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  Image,
  TextInput,
  Alert,
  Linking,
  Share,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Bookmark,
  GitCompare,
  Share2,
  ExternalLink,
  ShieldCheck,
  MapPin,
  Building2,
  GraduationCap,
  Calendar,
  Award,
  CheckCircle2,
  Star,
  ThumbsUp,
  Flag,
  Trash2,
  ListChecks,
  Navigation,
  Phone,
  Mail,
  Info,
  Search,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { BorderRadius, Shadows } from '../../theme/tokens';
import {
  calculateDistanceKm,
  formatINR,
  resolveMobileCollegePhoto,
} from '../../services/collegeExplorerApi';
import type {
  CollegeRecord,
  CollegeReview,
  ExplorerScholarship,
  ReviewCategory,
} from '../../../../src/types/collegeExplorer';

interface CollegeDetailModalProps {
  visible: boolean;
  college: CollegeRecord | null;
  reviews: CollegeReview[];
  scholarships: ExplorerScholarship[];
  currentUserId: string;
  currentUserName: string;
  isSaved: boolean;
  isCompared: boolean;
  userCoordinates?: { lat: number; lng: number } | null;
  onClose: () => void;
  onToggleSave: (collegeId: string) => void;
  onToggleCompare: (collegeId: string) => void;
  onAddToPlanner: (college: CollegeRecord) => void;
  onSubmitReview: (payload: {
    collegeId: string;
    category: ReviewCategory;
    rating: number;
    title: string;
    experienceText: string;
  }) => Promise<void>;
  onDeleteReview: (reviewId: string) => Promise<void>;
  onToggleHelpful: (reviewId: string) => Promise<void>;
  onReportReview: (reviewId: string, reason: string) => Promise<void>;
}

const SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'courses', label: 'Courses' },
  { id: 'admissions', label: 'Admissions' },
  { id: 'fees', label: 'Fees' },
  { id: 'cutoffs', label: 'Cutoffs' },
  { id: 'placements', label: 'Placements' },
  { id: 'scholarships', label: 'Scholarships' },
  { id: 'facilities', label: 'Facilities' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'location', label: 'Location' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'links', label: 'Official Sources' },
] as const;

type DetailSection = (typeof SECTIONS)[number]['id'];

export const CollegeDetailModal: React.FC<CollegeDetailModalProps> = ({
  visible,
  college,
  reviews,
  scholarships,
  currentUserId,
  isSaved,
  isCompared,
  userCoordinates,
  onClose,
  onToggleSave,
  onToggleCompare,
  onAddToPlanner,
  onSubmitReview,
  onDeleteReview,
  onToggleHelpful,
  onReportReview,
}) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const topPadding =
    Math.max(insets.top, Platform.OS === 'android' ? RNStatusBar.currentHeight || 28 : 44) + 8;

  const [section, setSection] = useState<DetailSection>('overview');
  const [courseSearch, setCourseSearch] = useState('');
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);

  // Review state
  const [reviewFilter, setReviewFilter] = useState<string>('All');
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [revCategory, setRevCategory] = useState<ReviewCategory>('Academics');
  const [revRating, setRevRating] = useState(4);
  const [revTitle, setRevTitle] = useState('');
  const [revText, setRevText] = useState('');
  const [submittingRev, setSubmittingRev] = useState(false);

  const filteredCourses = useMemo(() => {
    if (!college) return [];
    const q = courseSearch.trim().toLowerCase();
    if (!q) return college.courses;
    return college.courses.filter(
      (cr) =>
        cr.name.toLowerCase().includes(q) ||
        cr.degreeShort.toLowerCase().includes(q) ||
        cr.stream.toLowerCase().includes(q)
    );
  }, [college, courseSearch]);

  const collegeReviews = useMemo(() => {
    if (!college) return [];
    return reviews.filter(
      (r) =>
        r.collegeId === college.id &&
        (reviewFilter === 'All' || r.category === reviewFilter)
    );
  }, [reviews, college, reviewFilter]);

  const linkedScholarships = useMemo(() => {
    if (!college) return [];
    return scholarships.filter(
      (s) =>
        !s.stateScope ||
        s.stateScope === 'All India' ||
        s.stateScope.toLowerCase() === college.state.toLowerCase()
    );
  }, [college, scholarships]);

  if (!college) return null;

  const galleryKeys = Array.from(new Set([college.photoKey, ...(college.galleryPhotoKeys || [])]));
  const activeHeroUrl = resolveMobileCollegePhoto(galleryKeys[selectedPhotoIdx] || college.photoKey);

  const distanceKm =
    userCoordinates && college.mapCoordinates
      ? calculateDistanceKm(
          userCoordinates.lat,
          userCoordinates.lng,
          college.mapCoordinates.lat,
          college.mapCoordinates.lng
        )
      : null;

  const openSafeUrl = async (url?: string) => {
    if (!url || (!url.startsWith('https://') && !url.startsWith('http://'))) {
      Alert.alert('Unavailable', 'Official portal link is not published for this item.');
      return;
    }
    const ok = await Linking.canOpenURL(url).catch(() => false);
    if (ok) Linking.openURL(url);
    else Alert.alert('Cannot Open Browser', url);
  };

  const handleOpenDirections = () => {
    if (college.mapCoordinates) {
      const { lat, lng } = college.mapCoordinates;
      openSafeUrl(
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`
      );
    } else {
      openSafeUrl(
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${college.name} ${college.city} ${college.state}`
        )}`
      );
    }
  };

  const handlePostReview = async () => {
    if (!revTitle.trim() || !revText.trim()) {
      Alert.alert('Incomplete Review', 'Please provide both a headline and experience details.');
      return;
    }
    setSubmittingRev(true);
    try {
      await onSubmitReview({
        collegeId: college.id,
        category: revCategory,
        rating: revRating,
        title: revTitle.trim(),
        experienceText: revText.trim(),
      });
      setRevTitle('');
      setRevText('');
      setShowReviewForm(false);
    } catch (err: any) {
      Alert.alert('Review Notice', err.message || 'Could not post review.');
    } finally {
      setSubmittingRev(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        {/* Header Bar */}
        <View
          style={[
            styles.topBar,
            {
              paddingTop: topPadding,
              backgroundColor: colors.surface,
              borderBottomColor: colors.borderLight,
            },
          ]}
        >
          <TouchableOpacity onPress={onClose} style={styles.backBtn}>
            <ArrowLeft size={20} color={colors.text} />
          </TouchableOpacity>
          <View style={{ flex: 1, marginHorizontal: 10 }}>
            <Text style={[styles.topTitle, { color: colors.text }]} numberOfLines={1}>
              {college.shortName}
            </Text>
            <Text style={[styles.topSub, { color: colors.textMuted }]} numberOfLines={1}>
              {college.city}, {college.state} · {college.primaryCategory}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => onToggleSave(college.id)}
            style={[styles.iconBtn, { backgroundColor: colors.surfaceElevated }]}
          >
            <Bookmark
              size={18}
              color={isSaved ? colors.primary : colors.textSecondary}
              fill={isSaved ? colors.primary : 'transparent'}
            />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() =>
              Share.share({
                title: college.name,
                message: `${college.name} (${college.city}, ${college.state})\nOfficial Website: ${college.officialWebsite}`,
              })
            }
            style={[styles.iconBtn, { backgroundColor: colors.surfaceElevated, marginLeft: 8 }]}
          >
            <Share2 size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Horizontal 12-Section Tabs */}
        <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.borderLight }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sectionTabs}>
            {SECTIONS.map((s) => {
              const active = section === s.id;
              return (
                <TouchableOpacity
                  key={s.id}
                  onPress={() => setSection(s.id)}
                  style={[
                    styles.sectionTabBtn,
                    active && { borderBottomColor: colors.primary, borderBottomWidth: 2 },
                  ]}
                >
                  <Text
                    style={[
                      styles.sectionTabText,
                      { color: active ? colors.primary : colors.textMuted, fontWeight: active ? '700' : '500' },
                    ]}
                  >
                    {s.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
          {/* Hero Campus Banner */}
          <View style={styles.bannerWrap}>
            <Image source={{ uri: activeHeroUrl }} style={styles.bannerImg} resizeMode="cover" />
            <View style={styles.bannerBadges}>
              <View style={styles.darkTag}>
                <ShieldCheck size={12} color="#34d399" />
                <Text style={styles.darkTagText}>
                  {college.verificationStatus || college.dataVerificationStatus}
                </Text>
              </View>
              {college.nirfRankInfo && (
                <View style={styles.darkTag}>
                  <Award size={12} color="#fbbf24" />
                  <Text style={styles.darkTagText}>
                    NIRF #{college.nirfRankInfo.rank} ({college.nirfRankInfo.category})
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* Action Strip */}
          <View style={styles.quickActions}>
            <TouchableOpacity
              onPress={() => onAddToPlanner(college)}
              style={[styles.actionBtnPrimary, { backgroundColor: colors.primary }]}
            >
              <ListChecks size={15} color="#fff" />
              <Text style={styles.actionBtnPrimaryText}>Add to Admission Plan</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => onToggleCompare(college.id)}
              style={[
                styles.actionBtnSecondary,
                {
                  borderColor: isCompared ? colors.primary : colors.border,
                  backgroundColor: isCompared ? colors.primaryLight : colors.surface,
                },
              ]}
            >
              <GitCompare size={15} color={isCompared ? colors.primary : colors.text} />
              <Text style={{ color: isCompared ? colors.primary : colors.text, fontSize: 12, fontWeight: '700' }}>
                {isCompared ? 'In Compare' : 'Compare'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* 1. OVERVIEW */}
          {section === 'overview' && (
            <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>{college.name}</Text>
              <Text style={[styles.bodyCopy, { color: colors.textSecondary }]}>{college.overview}</Text>

              <View style={styles.kvGrid}>
                <View style={styles.kvItem}>
                  <Text style={[styles.kvLabel, { color: colors.textMuted }]}>EST. YEAR</Text>
                  <Text style={[styles.kvVal, { color: colors.text }]}>{college.establishmentYear}</Text>
                </View>
                <View style={styles.kvItem}>
                  <Text style={[styles.kvLabel, { color: colors.textMuted }]}>ACCREDITATION</Text>
                  <Text style={[styles.kvVal, { color: colors.text }]}>{college.accreditation}</Text>
                </View>
                <View style={styles.kvItem}>
                  <Text style={[styles.kvLabel, { color: colors.textMuted }]}>AFFILIATION</Text>
                  <Text style={[styles.kvVal, { color: colors.text }]}>{college.affiliatedUniversity}</Text>
                </View>
                <View style={styles.kvItem}>
                  <Text style={[styles.kvLabel, { color: colors.textMuted }]}>ACADEMIC CYCLE</Text>
                  <Text style={[styles.kvVal, { color: colors.text }]}>{college.academicYear || '2026-27'}</Text>
                </View>
              </View>

              <Text style={[styles.subTitle, { color: colors.text }]}>Institution Categories</Text>
              <View style={styles.chipWrap}>
                {college.collegeTypes.map((ct) => (
                  <View key={ct} style={[styles.chip, { backgroundColor: colors.surfaceElevated }]}>
                    <Text style={[styles.chipText, { color: colors.textSecondary }]}>{ct}</Text>
                  </View>
                ))}
              </View>

              <Text style={[styles.subTitle, { color: colors.text }]}>Public Contact & Portal</Text>
              <Text style={[styles.contactLine, { color: colors.textSecondary }]}>Address: {college.address}</Text>
              <Text style={[styles.contactLine, { color: colors.textSecondary }]}>Email: {college.contactEmail}</Text>
              <Text style={[styles.contactLine, { color: colors.textSecondary }]}>Phone: {college.contactPhone}</Text>
            </View>
          )}

          {/* 2. COURSES */}
          {section === 'courses' && (
            <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>
                Offered Programs ({college.courses.length})
              </Text>
              <View style={[styles.searchMini, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
                <Search size={15} color={colors.textMuted} />
                <TextInput
                  placeholder="Filter courses by name or stream..."
                  placeholderTextColor={colors.textMuted}
                  value={courseSearch}
                  onChangeText={setCourseSearch}
                  style={[styles.searchMiniInput, { color: colors.text }]}
                />
              </View>
              {filteredCourses.length === 0 ? (
                <Text style={[styles.emptyNote, { color: colors.textMuted }]}>No matching courses listed.</Text>
              ) : (
                filteredCourses.map((cr) => (
                  <View
                    key={cr.courseId}
                    style={[styles.subCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight }]}
                  >
                    <View style={styles.subCardHead}>
                      <Text style={[styles.courseTitle, { color: colors.text }]}>{cr.name}</Text>
                      <View style={[styles.tagBlue, { backgroundColor: colors.primary + '20' }]}>
                        <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '700' }}>{cr.degreeType}</Text>
                      </View>
                    </View>
                    <Text style={[styles.courseMeta, { color: colors.textSecondary }]}>
                      {cr.department} · {cr.duration} · {cr.intakeSeats ? `${cr.intakeSeats} Seats` : 'Intake via portal'}
                    </Text>
                    <Text style={[styles.courseMeta, { color: colors.textMuted }]}>
                      Eligibility: {cr.eligibility}
                    </Text>
                    <Text style={[styles.courseMeta, { color: colors.primary, fontWeight: '700', marginTop: 4 }]}>
                      Annual Tuition: {formatINR(cr.annualTuitionFeeINR)} · Exams: {cr.entranceExams.join(', ')}
                    </Text>
                  </View>
                ))
              )}
            </View>
          )}

          {/* 3. ADMISSIONS */}
          {section === 'admissions' && (
            <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>Admissions & Counselling</Text>
              <Text style={[styles.subTitle, { color: colors.text }]}>Status: {college.admissionStatus}</Text>
              <Text style={[styles.bodyCopy, { color: colors.textSecondary }]}>
                Counselling Mode: {college.applicationProcedure}
              </Text>

              <Text style={[styles.subTitle, { color: colors.text }]}>Important Dates (Academic Cycle)</Text>
              {college.importantDates.length === 0 ? (
                <Text style={[styles.bodyCopy, { color: colors.textMuted }]}>Not Announced — check official admission portal.</Text>
              ) : (
                college.importantDates.map((d, i) => (
                  <View key={i} style={[styles.dateRow, { backgroundColor: colors.surfaceElevated }]}>
                    <Calendar size={14} color={colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.dateLbl, { color: colors.text }]}>{d.label}</Text>
                      <Text style={[styles.dateVal, { color: colors.textSecondary }]}>
                        {d.dateISO} {d.statusNote ? `· ${d.statusNote}` : ''}
                      </Text>
                    </View>
                  </View>
                ))
              )}

              <Text style={[styles.subTitle, { color: colors.text }]}>Step-by-Step Admission Process</Text>
              {college.admissionProcess.map((step, i) => (
                <Text key={i} style={[styles.listItemText, { color: colors.textSecondary }]}>
                  {i + 1}. {step}
                </Text>
              ))}

              <Text style={[styles.subTitle, { color: colors.text }]}>Required Documents</Text>
              {college.requiredDocuments.map((doc, i) => (
                <Text key={i} style={[styles.listItemText, { color: colors.textSecondary }]}>
                  • {doc}
                </Text>
              ))}

              <TouchableOpacity
                onPress={() => openSafeUrl(college.officialApplicationUrl || college.officialWebsite)}
                style={[styles.portalBtn, { backgroundColor: colors.primary }]}
              >
                <ExternalLink size={15} color="#fff" />
                <Text style={styles.portalBtnText}>Open Official Admission Portal</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* 4. FEES */}
          {section === 'fees' && (
            <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>Fees & Financial Expenses</Text>
              <View style={[styles.subCard, { backgroundColor: colors.surfaceElevated }]}>
                <Text style={[styles.kvLabel, { color: colors.textMuted }]}>ANNUAL TUITION RANGE</Text>
                <Text style={[styles.feeBig, { color: colors.primary }]}>{college.feeInfo.tuitionRangeLabel}</Text>
              </View>
              <Text style={[styles.listItemText, { color: colors.textSecondary }]}>
                Admission & Registration Fee: {college.feeInfo.admissionFeeLabel}
              </Text>
              <Text style={[styles.listItemText, { color: colors.textSecondary }]}>
                Hostel & Mess Charges: {college.feeInfo.hostelFeeLabel}
              </Text>
              <Text style={[styles.listItemText, { color: colors.textSecondary }]}>
                Other Documented Expenses: {college.feeInfo.otherChargesLabel}
              </Text>
              <Text style={[styles.listItemText, { color: colors.textSecondary }]}>
                Financial Aid & Waivers: {college.feeInfo.scholarshipsSummary}
              </Text>
              <Text style={[styles.disclaimer, { color: colors.textMuted }]}>
                Source: {college.feeInfo.sourceName} · Updated {college.feeInfo.lastUpdatedISO}. Fees are never estimated for missing components.
              </Text>
            </View>
          )}

          {/* 5. CUTOFFS */}
          {section === 'cutoffs' && (
            <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>Historical Cutoffs Archive</Text>
              <View style={[styles.warningBox, { backgroundColor: isDark ? '#1e293b' : '#fffbeb', borderColor: colors.warning }]}>
                <Info size={15} color={colors.warning} />
                <Text style={[styles.warningText, { color: colors.textSecondary }]}>
                  Historical cutoffs are reference snapshots from prior cycles only and never guarantee admission eligibility in upcoming cycles.
                </Text>
              </View>
              {!college.cutoffs || college.cutoffs.length === 0 ? (
                <Text style={[styles.emptyNote, { color: colors.textMuted }]}>
                  Structured historical cutoffs are not available in this snapshot. Check the official counselling authority ({college.entranceExams.join(', ')}).
                </Text>
              ) : (
                college.cutoffs.map((c, idx) => (
                  <View key={idx} style={[styles.subCard, { backgroundColor: colors.surfaceElevated }]}>
                    <Text style={[styles.courseTitle, { color: colors.text }]}>
                      {c.examName} ({c.year} · {c.round})
                    </Text>
                    <Text style={[styles.courseMeta, { color: colors.primary, fontWeight: '700' }]}>
                      {c.courseName} · {c.category}
                    </Text>
                    <Text style={[styles.courseMeta, { color: colors.textSecondary, marginTop: 4 }]}>
                      {c.cutoffScoreLabel
                        ? c.cutoffScoreLabel
                        : `Opening Rank: ${c.openingRank ?? 'N/A'}  |  Closing Rank: ${c.closingRank ?? 'N/A'}`}
                    </Text>
                    <Text style={[styles.disclaimer, { color: colors.textMuted }]}>Source: {c.sourceName}</Text>
                  </View>
                ))
              )}
            </View>
          )}

          {/* 6. PLACEMENTS */}
          {section === 'placements' && (
            <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>Placements & Career Cell</Text>
              <Text style={[styles.bodyCopy, { color: colors.textSecondary }]}>{college.placementInfo.supportDescription}</Text>
              <View style={styles.kvGrid}>
                <View style={styles.kvItem}>
                  <Text style={[styles.kvLabel, { color: colors.textMuted }]}>AVERAGE / MEDIAN CTC</Text>
                  <Text style={[styles.kvVal, { color: colors.success }]}>
                    {college.placementInfo.averagePackageLabel || 'Not Available'}
                  </Text>
                </View>
                <View style={styles.kvItem}>
                  <Text style={[styles.kvLabel, { color: colors.textMuted }]}>HIGHEST / AUDIT REF</Text>
                  <Text style={[styles.kvVal, { color: colors.text }]}>
                    {college.placementInfo.highestPackageLabel || 'Consult Official PDF'}
                  </Text>
                </View>
              </View>
              <Text style={[styles.subTitle, { color: colors.text }]}>Report Summary ({college.placementInfo.reportingYear || 'Latest'})</Text>
              <Text style={[styles.bodyCopy, { color: colors.textSecondary }]}>{college.placementInfo.placementReportSummary}</Text>
              <Text style={[styles.subTitle, { color: colors.text }]}>Internships</Text>
              <Text style={[styles.bodyCopy, { color: colors.textSecondary }]}>{college.placementInfo.internshipOpportunities}</Text>
              {college.placementInfo.sourceCitation && (
                <TouchableOpacity onPress={() => openSafeUrl(college.placementInfo.sourceCitation || undefined)}>
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700', marginTop: 6 }}>
                    View Official Placement Source →
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* 7. SCHOLARSHIPS */}
          {section === 'scholarships' && (
            <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>Applicable Scholarships & Financial Aid</Text>
              <Text style={[styles.bodyCopy, { color: colors.textSecondary }]}>{college.feeInfo.scholarshipsSummary}</Text>
              {linkedScholarships.map((sch) => (
                <View key={sch.id} style={[styles.subCard, { backgroundColor: colors.surfaceElevated }]}>
                  <Text style={[styles.courseTitle, { color: colors.text }]}>{sch.title}</Text>
                  <Text style={[styles.courseMeta, { color: colors.primary, fontWeight: '700' }]}>
                    {sch.provider} · {sch.amountLabel || sch.category}
                  </Text>
                  <Text style={[styles.courseMeta, { color: colors.textSecondary, marginTop: 4 }]}>{sch.eligibility}</Text>
                  <TouchableOpacity onPress={() => openSafeUrl(sch.officialSourceUrl)} style={{ marginTop: 6 }}>
                    <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Apply on Official Portal ↗</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          {/* 8. FACILITIES */}
          {section === 'facilities' && (
            <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>Campus Infrastructure & Facilities</Text>
              <View style={styles.chipWrap}>
                {[
                  { k: 'library', lbl: 'Library' },
                  { k: 'laboratories', lbl: 'Laboratories' },
                  { k: 'hostel', lbl: 'Residential Hostels' },
                  { k: 'sports', lbl: 'Sports Complex' },
                  { k: 'cafeteria', lbl: 'Cafeteria & Mess' },
                  { k: 'wifi', lbl: 'Campus Wi-Fi' },
                  { k: 'transportation', lbl: 'Campus Transport' },
                  { k: 'medical', lbl: 'Medical Centre' },
                  { k: 'accessibility', lbl: 'Accessibility Support' },
                ].map((item) => {
                  const enabled = Boolean((college.facilities as any)[item.k]);
                  return (
                    <View
                      key={item.k}
                      style={[
                        styles.chip,
                        { backgroundColor: enabled ? colors.primaryLight : colors.surfaceElevated },
                      ]}
                    >
                      <CheckCircle2 size={12} color={enabled ? colors.success : colors.textMuted} />
                      <Text
                        style={[
                          styles.chipText,
                          { color: enabled ? colors.text : colors.textMuted },
                        ]}
                      >
                        {item.lbl}
                      </Text>
                    </View>
                  );
                })}
              </View>
              <Text style={[styles.subTitle, { color: colors.text }]}>Campus Highlights</Text>
              {college.facilities.highlights.map((h, i) => (
                <Text key={i} style={[styles.listItemText, { color: colors.textSecondary }]}>• {h}</Text>
              ))}
            </View>
          )}

          {/* 9. CAMPUS GALLERY */}
          {section === 'gallery' && (
            <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>Campus Photography Gallery</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {galleryKeys.map((gk, idx) => (
                  <TouchableOpacity key={gk} onPress={() => setSelectedPhotoIdx(idx)}>
                    <Image
                      source={{ uri: resolveMobileCollegePhoto(gk) }}
                      style={[
                        styles.galleryThumb,
                        selectedPhotoIdx === idx && { borderColor: colors.primary, borderWidth: 3 },
                      ]}
                    />
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <Text style={[styles.disclaimer, { color: colors.textMuted, marginTop: 10 }]}>
                Tap any thumbnail above to update the institution preview banner.
              </Text>
            </View>
          )}

          {/* 10. LOCATION & MAP */}
          {section === 'location' && (
            <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>Campus Location & Nearby Transit</Text>
              <Text style={[styles.bodyCopy, { color: colors.textSecondary }]}>{college.address}</Text>
              <Text style={[styles.contactLine, { color: colors.primary, fontWeight: '700' }]}>
                {college.nearbyTransport}
              </Text>
              {college.mapCoordinates && (
                <Text style={[styles.disclaimer, { color: colors.textMuted }]}>
                  GPS Coordinates: {college.mapCoordinates.lat.toFixed(4)}° N, {college.mapCoordinates.lng.toFixed(4)}° E
                  {typeof distanceKm === 'number' ? ` · ${distanceKm} km from your device` : ''}
                </Text>
              )}
              {(college.nearbyFacilities || []).map((nf, idx) => (
                <View key={idx} style={[styles.dateRow, { backgroundColor: colors.surfaceElevated }]}>
                  <MapPin size={14} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.dateLbl, { color: colors.text }]}>{nf.name}</Text>
                    <Text style={[styles.dateVal, { color: colors.textMuted }]}>
                      {nf.type} · {nf.distanceNote}
                    </Text>
                  </View>
                </View>
              ))}
              <TouchableOpacity
                onPress={handleOpenDirections}
                style={[styles.portalBtn, { backgroundColor: colors.primary }]}
              >
                <Navigation size={15} color="#fff" />
                <Text style={styles.portalBtnText}>Open Campus Map & Directions</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* 11. REVIEWS */}
          {section === 'reviews' && (
            <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
              <View style={styles.subCardHead}>
                <Text style={[styles.panelTitle, { color: colors.text }]}>
                  Student Reviews ({collegeReviews.length})
                </Text>
                <TouchableOpacity
                  onPress={() => setShowReviewForm(!showReviewForm)}
                  style={[styles.tagBlue, { backgroundColor: colors.primary }]}
                >
                  <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>
                    {showReviewForm ? 'Cancel' : '+ Write Review'}
                  </Text>
                </TouchableOpacity>
              </View>

              {showReviewForm && (
                <View style={[styles.subCard, { backgroundColor: colors.surfaceElevated }]}>
                  <Text style={[styles.kvLabel, { color: colors.textMuted }]}>CATEGORY & RATING</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
                    {(['Academics', 'Faculty', 'Campus Facilities', 'Hostel', 'Placement Support'] as ReviewCategory[]).map((cat) => (
                      <TouchableOpacity
                        key={cat}
                        onPress={() => setRevCategory(cat)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: revCategory === cat ? colors.primary : colors.surface,
                            marginRight: 6,
                          },
                        ]}
                      >
                        <Text style={{ color: revCategory === cat ? '#fff' : colors.textSecondary, fontSize: 11 }}>
                          {cat}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                  <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <TouchableOpacity key={n} onPress={() => setRevRating(n)}>
                        <Star size={22} color="#f59e0b" fill={n <= revRating ? '#f59e0b' : 'transparent'} />
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput
                    placeholder="Short headline (e.g. Strong lab culture & library)"
                    placeholderTextColor={colors.textMuted}
                    value={revTitle}
                    onChangeText={setRevTitle}
                    style={[styles.inputField, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
                  />
                  <TextInput
                    placeholder="Share factual campus experience..."
                    placeholderTextColor={colors.textMuted}
                    value={revText}
                    onChangeText={setRevText}
                    multiline
                    numberOfLines={3}
                    style={[styles.inputField, { height: 76, textAlignVertical: 'top', backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
                  />
                  <TouchableOpacity
                    onPress={handlePostReview}
                    disabled={submittingRev}
                    style={[styles.portalBtn, { backgroundColor: colors.primary, marginTop: 8 }]}
                  >
                    <Text style={styles.portalBtnText}>{submittingRev ? 'Posting...' : 'Publish Review'}</Text>
                  </TouchableOpacity>
                </View>
              )}

              {collegeReviews.length === 0 ? (
                <Text style={[styles.emptyNote, { color: colors.textMuted }]}>
                  No genuine student reviews submitted for this institution yet. Be the first to share verified feedback!
                </Text>
              ) : (
                collegeReviews.map((rv) => (
                  <View key={rv.id} style={[styles.subCard, { backgroundColor: colors.surfaceElevated }]}>
                    <View style={styles.subCardHead}>
                      <Text style={[styles.courseTitle, { color: colors.text }]}>{rv.title}</Text>
                      <Text style={{ color: '#f59e0b', fontWeight: '800', fontSize: 12 }}>★ {rv.rating}/5</Text>
                    </View>
                    <Text style={{ fontSize: 10, color: rv.isVerifiedStudent ? colors.success : colors.textMuted, fontWeight: '700' }}>
                      {rv.isVerifiedStudent ? '✓ Verified Student Account' : 'Unverified Claim'} · {rv.category}
                    </Text>
                    <Text style={[styles.bodyCopy, { color: colors.textSecondary, marginTop: 4 }]}>{rv.experienceText}</Text>
                    <View style={{ flexDirection: 'row', gap: 14, marginTop: 8 }}>
                      <TouchableOpacity onPress={() => onToggleHelpful(rv.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <ThumbsUp size={13} color={colors.primary} />
                        <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '600' }}>
                          Helpful ({rv.helpfulVoterIds.length})
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => onReportReview(rv.id, 'Misleading Claim')}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                      >
                        <Flag size={13} color={colors.textMuted} />
                        <Text style={{ color: colors.textMuted, fontSize: 11 }}>Report</Text>
                      </TouchableOpacity>
                      {rv.authorId === currentUserId && (
                        <TouchableOpacity
                          onPress={() => onDeleteReview(rv.id)}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                        >
                          <Trash2 size={13} color={colors.error} />
                          <Text style={{ color: colors.error, fontSize: 11 }}>Delete</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                ))
              )}
            </View>
          )}

          {/* 12. OFFICIAL LINKS & VERIFICATION SOURCE */}
          {section === 'links' && (
            <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }, Shadows.card]}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>Official Links & Record Verification</Text>
              <Text style={[styles.listItemText, { color: colors.textSecondary }]}>
                Source Provider: {college.dataSourceLabel}
              </Text>
              <Text style={[styles.listItemText, { color: colors.textSecondary }]}>
                Verification Status: {college.verificationStatus || college.dataVerificationStatus}
              </Text>
              <Text style={[styles.listItemText, { color: colors.textSecondary }]}>
                Last Reviewed: {college.reviewedAtISO || college.lastUpdatedISO} ({college.reviewedBy || 'Directory Team'})
              </Text>
              <TouchableOpacity
                onPress={() => openSafeUrl(college.officialWebsite)}
                style={[styles.portalBtn, { backgroundColor: colors.primary }]}
              >
                <ExternalLink size={15} color="#fff" />
                <Text style={styles.portalBtnText}>Visit Official Website ({college.officialWebsite})</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => openSafeUrl(college.officialApplicationUrl)}
                style={[styles.portalBtn, { backgroundColor: colors.surfaceElevated, marginTop: 8 }]}
              >
                <ExternalLink size={15} color={colors.primary} />
                <Text style={[styles.portalBtnText, { color: colors.primary }]}>Open Admission Counselling Portal</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    padding: 6,
  },
  topTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  topSub: {
    fontSize: 11,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTabs: {
    paddingHorizontal: 12,
    gap: 6,
  },
  sectionTabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  sectionTabText: {
    fontSize: 13,
  },
  scrollBody: {
    padding: 14,
    paddingBottom: 40,
  },
  bannerWrap: {
    height: 170,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    marginBottom: 12,
    position: 'relative',
  },
  bannerImg: {
    width: '100%',
    height: '100%',
  },
  bannerBadges: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    flexDirection: 'row',
    gap: 8,
  },
  darkTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  darkTagText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  quickActions: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  actionBtnPrimary: {
    flex: 1,
    height: 40,
    borderRadius: BorderRadius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionBtnPrimaryText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  actionBtnSecondary: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  panel: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: 16,
  },
  panelTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 8,
  },
  bodyCopy: {
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 12,
  },
  subTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 6,
  },
  kvGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginVertical: 6,
  },
  kvItem: {
    width: '47%',
  },
  kvLabel: {
    fontSize: 10,
    fontWeight: '700',
  },
  kvVal: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  contactLine: {
    fontSize: 12,
    marginBottom: 4,
  },
  searchMini: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 10,
    height: 38,
    marginBottom: 10,
  },
  searchMiniInput: {
    flex: 1,
    fontSize: 12,
    marginLeft: 6,
  },
  subCard: {
    borderRadius: BorderRadius.md,
    padding: 12,
    marginBottom: 10,
  },
  subCardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  courseTitle: {
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },
  tagBlue: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  courseMeta: {
    fontSize: 12,
    marginTop: 3,
    lineHeight: 17,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: BorderRadius.md,
    marginBottom: 8,
  },
  dateLbl: {
    fontSize: 12,
    fontWeight: '700',
  },
  dateVal: {
    fontSize: 11,
  },
  listItemText: {
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 6,
  },
  portalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: BorderRadius.md,
    marginTop: 12,
  },
  portalBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  feeBig: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 4,
  },
  disclaimer: {
    fontSize: 11,
    marginTop: 8,
    lineHeight: 16,
  },
  warningBox: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: 12,
    alignItems: 'flex-start',
  },
  warningText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
  },
  emptyNote: {
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 20,
  },
  galleryThumb: {
    width: 120,
    height: 82,
    borderRadius: BorderRadius.md,
  },
  inputField: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    marginTop: 8,
  },
});
