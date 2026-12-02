import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Share,
  Linking,
  Alert,
} from 'react-native';
import {
  MapPin,
  Bookmark,
  GitCompare,
  Share2,
  ExternalLink,
  ShieldCheck,
  Building2,
  Home,
  Award,
  ArrowRight,
  Clock,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { BorderRadius, Shadows } from '../../theme/tokens';
import { resolveMobileCollegePhoto } from '../../services/collegeExplorerApi';
import type { CollegeRecord } from '../../../../src/types/collegeExplorer';

interface CollegeCardProps {
  college: CollegeRecord;
  isSaved: boolean;
  isCompared: boolean;
  reasons?: string[];
  distanceKm?: number | null;
  onPressDetails: () => void;
  onToggleSave: () => void;
  onToggleCompare: () => void;
}

export const CollegeCard: React.FC<CollegeCardProps> = ({
  college,
  isSaved,
  isCompared,
  reasons,
  distanceKm,
  onPressDetails,
  onToggleSave,
  onToggleCompare,
}) => {
  const { colors, isDark } = useTheme();

  const handleShare = async () => {
    try {
      await Share.share({
        title: college.name,
        message: `${college.name} (${college.city}, ${college.state})\nCategory: ${college.primaryCategory}\nTuition: ${college.feeInfo.tuitionRangeLabel}\nOfficial Website: ${college.officialWebsite}`,
      });
    } catch {
      // Cancelled
    }
  };

  const handleOpenWebsite = async () => {
    const url = college.officialWebsite;
    if (!url || (!url.startsWith('https://') && !url.startsWith('http://'))) {
      Alert.alert('Website Unavailable', 'No verified URL listed for this institution.');
      return;
    }
    const supported = await Linking.canOpenURL(url).catch(() => false);
    if (supported) {
      Linking.openURL(url);
    } else {
      Alert.alert('Unable to Open Link', url);
    }
  };

  const isVerified =
    college.verificationStatus === 'Verified' ||
    college.dataVerificationStatus === 'Verified Provider Record' ||
    college.dataVerificationStatus === 'Verified';

  return (
    <TouchableOpacity
      activeOpacity={0.94}
      onPress={onPressDetails}
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
        Shadows.card,
      ]}
    >
      {/* Top Institutional Hero Image */}
      <View style={styles.imageContainer}>
        <Image
          source={{ uri: resolveMobileCollegePhoto(college.photoKey) }}
          style={styles.heroImage}
          resizeMode="cover"
        />
        <View style={styles.imageOverlayTop}>
          <View style={styles.topLeftBadges}>
            {college.nirfRankInfo ? (
              <View style={[styles.badgeDark, { backgroundColor: 'rgba(15, 23, 42, 0.88)' }]}>
                <Award size={11} color="#fbbf24" />
                <Text style={styles.badgeTextLight}>
                  NIRF #{college.nirfRankInfo.rank} ({college.nirfRankInfo.year})
                </Text>
              </View>
            ) : (
              <View style={[styles.badgeDark, { backgroundColor: 'rgba(15, 23, 42, 0.82)' }]}>
                <Text style={styles.badgeTextLight}>{college.primaryCategory}</Text>
              </View>
            )}
            {isVerified && (
              <View style={[styles.badgeVerified, { backgroundColor: 'rgba(16, 185, 129, 0.92)' }]}>
                <ShieldCheck size={11} color="#ffffff" />
                <Text style={styles.badgeTextLight}>Verified</Text>
              </View>
            )}
          </View>

          <TouchableOpacity
            onPress={onToggleSave}
            style={[styles.iconCircle, { backgroundColor: colors.surface }]}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Bookmark
              size={17}
              color={isSaved ? colors.primary : colors.textMuted}
              fill={isSaved ? colors.primary : 'transparent'}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Institutional Body */}
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <View style={[styles.monogram, { backgroundColor: colors.primaryLight }]}>
            <Text style={[styles.monogramText, { color: colors.primary }]}>
              {college.shortName.slice(0, 3).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
              {college.name}
            </Text>
            <View style={styles.locationRow}>
              <MapPin size={12} color={colors.textMuted} />
              <Text style={[styles.locationText, { color: colors.textSecondary }]} numberOfLines={1}>
                {college.city}, {college.state}
                {typeof distanceKm === 'number' ? ` · ${distanceKm} km away` : ''}
              </Text>
            </View>
          </View>
        </View>

        {/* Institution Type & Accreditation Pills */}
        <View style={styles.pillRow}>
          <View style={[styles.metaPill, { backgroundColor: colors.surfaceElevated }]}>
            <Building2 size={11} color={colors.primary} />
            <Text style={[styles.metaPillText, { color: colors.textSecondary }]} numberOfLines={1}>
              {college.primaryCategory}
            </Text>
          </View>
          {college.facilities.hostel && (
            <View style={[styles.metaPill, { backgroundColor: isDark ? '#1C2538' : '#ecfdf5' }]}>
              <Home size={11} color={colors.success} />
              <Text style={[styles.metaPillText, { color: colors.success }]}>Hostel</Text>
            </View>
          )}
          {college.scholarshipAvailable && (
            <View style={[styles.metaPill, { backgroundColor: isDark ? '#1C2538' : '#fffbeb' }]}>
              <Award size={11} color={colors.warning} />
              <Text style={[styles.metaPillText, { color: colors.warning }]}>Scholarships</Text>
            </View>
          )}
        </View>

        {/* AI / Preference Match Reasons (when recommended) */}
        {reasons && reasons.length > 0 && (
          <View style={[styles.reasonBox, { backgroundColor: isDark ? '#141C2B' : '#FFF7ED', borderColor: 'rgba(247, 148, 29, 0.4)' }]}>
            <Text style={[styles.reasonHeader, { color: isDark ? '#F7941D' : '#092653' }]}>
              Why this matches your preferences:
            </Text>
            {reasons.slice(0, 2).map((r, i) => (
              <Text key={i} style={[styles.reasonItem, { color: colors.textSecondary }]} numberOfLines={1}>
                • {r}
              </Text>
            ))}
          </View>
        )}

        {/* Info Grid */}
        <View style={[styles.metricsBox, { backgroundColor: colors.surfaceElevated }]}>
          <View style={styles.metricCol}>
            <Text style={[styles.metricLabel, { color: colors.textMuted }]}>Published Fees</Text>
            <Text style={[styles.metricValue, { color: colors.text }]} numberOfLines={1}>
              {college.feeInfo.minAnnualTuitionINR !== null
                ? `₹${college.feeInfo.minAnnualTuitionINR.toLocaleString('en-IN')}/yr+`
                : 'Check Portal'}
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.metricCol}>
            <Text style={[styles.metricLabel, { color: colors.textMuted }]}>Programs</Text>
            <Text style={[styles.metricValue, { color: colors.text }]} numberOfLines={1}>
              {college.courses.length} Listed ({college.courses[0]?.degreeShort || 'UG/PG'})
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.metricCol}>
            <Text style={[styles.metricLabel, { color: colors.textMuted }]}>Accreditation</Text>
            <Text style={[styles.metricValue, { color: colors.text }]} numberOfLines={1}>
              {college.naacGrade || 'Statutory'}
            </Text>
          </View>
        </View>

        {/* Freshness & Placement Indicator */}
        <View style={styles.freshnessRow}>
          <View style={styles.freshnessLeft}>
            <Clock size={11} color={colors.textMuted} />
            <Text style={[styles.freshnessText, { color: colors.textMuted }]}>
              Updated {college.lastUpdatedISO}
            </Text>
          </View>
          <Text style={[styles.placementNote, { color: colors.success }]} numberOfLines={1}>
            {college.placementInfo.hasPlacementSupport ? 'Placement Cell Verified' : 'Admissions Open Check'}
          </Text>
        </View>

        {/* Action Footer */}
        <View style={[styles.actionsRow, { borderTopColor: colors.borderLight }]}>
          <TouchableOpacity
            onPress={onToggleCompare}
            style={[
              styles.secondaryBtn,
              {
                borderColor: isCompared ? colors.primary : colors.border,
                backgroundColor: isCompared ? colors.primaryLight : 'transparent',
              },
            ]}
          >
            <GitCompare size={14} color={isCompared ? colors.primary : colors.textSecondary} />
            <Text style={[styles.secondaryBtnText, { color: isCompared ? colors.primary : colors.textSecondary }]}>
              {isCompared ? 'Compared' : 'Compare'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleShare}
            style={[styles.iconActionBtn, { borderColor: colors.border }]}
          >
            <Share2 size={14} color={colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleOpenWebsite}
            style={[styles.iconActionBtn, { borderColor: colors.border }]}
          >
            <ExternalLink size={14} color={colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onPressDetails}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.primaryBtnText}>View Details</Text>
            <ArrowRight size={14} color="#ffffff" />
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 14,
  },
  imageContainer: {
    height: 136,
    width: '100%',
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  imageOverlayTop: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topLeftBadges: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  badgeDark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeVerified: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeTextLight: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '700',
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  body: {
    padding: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  monogram: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monogramText: {
    fontSize: 12,
    fontWeight: '800',
  },
  name: {
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 20,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  locationText: {
    fontSize: 12,
    flex: 1,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  metaPillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  reasonBox: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: 8,
    marginBottom: 10,
  },
  reasonHeader: {
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 2,
  },
  reasonItem: {
    fontSize: 11,
    lineHeight: 16,
  },
  metricsBox: {
    flexDirection: 'row',
    borderRadius: BorderRadius.md,
    padding: 10,
    marginBottom: 8,
    alignItems: 'center',
  },
  metricCol: {
    flex: 1,
    paddingHorizontal: 4,
  },
  divider: {
    width: 1,
    height: 24,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  freshnessRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  freshnessLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  freshnessText: {
    fontSize: 10,
  },
  placementNote: {
    fontSize: 10,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 34,
    borderRadius: BorderRadius.md,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
});
