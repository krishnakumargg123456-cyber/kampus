import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  Platform,
  RefreshControl,
  ActivityIndicator,
  Share,
  Modal,
  TextInput,
  StatusBar as RNStatusBar,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CreditCard,
  QrCode,
  ShieldCheck,
  ShieldAlert,
  Award,
  GraduationCap,
  Sparkles,
  Share2,
  Lock,
  CheckCircle2,
  ExternalLink,
  RotateCcw,
  Clock,
  Building2,
  AlertCircle,
  FileCheck,
  X,
  ChevronRight,
  Eye,
  Send,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { Spacing, BorderRadius, Typography, Shadows } from '../../theme/tokens';
import {
  kampusIdApi,
  KampusIdBootstrapResponse,
} from '../../services/kampusIdApi';
import API_BASE_URL from '../../config/api';
import { safeFormatDate } from '../../utils/dateUtils';
import type { KampusIdRecord } from '../../../../src/types/kampusId';

export const KampusIdScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { user, token } = useAuth();
  const topPadding = Math.max(insets.top, Platform.OS === 'android' ? (RNStatusBar.currentHeight || 28) : 44) + 8;

  // State
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [identity, setIdentity] = useState<KampusIdRecord | null>(null);
  const [qrPayload, setQrPayload] = useState<{
    token: string;
    expiresAt: string;
    verifyUrl: string;
    nonce: string;
  } | null>(null);
  const [publicVerificationUrl, setPublicVerificationUrl] = useState('');
  const [isRotatingQr, setIsRotatingQr] = useState(false);
  const [cardSide, setCardSide] = useState<'front' | 'back'>('front');

  // Modals
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [verificationModalVisible, setVerificationModalVisible] = useState(false);
  const [evidenceText, setEvidenceText] = useState('');
  const [documentType, setDocumentType] = useState('College ID Card');
  const [isSubmittingVerification, setIsSubmittingVerification] = useState(false);

  // Time remaining for QR TTL
  const [secondsRemaining, setSecondsRemaining] = useState<number>(300);
  const [verifyTokenInput, setVerifyTokenInput] = useState('');
  const [verifyResult, setVerifyResult] = useState<{ status: string; message: string } | null>(null);

  // Load Data
  const loadIdentityData = useCallback(async () => {
    try {
      setErrorMessage(null);
      const data = await kampusIdApi.getBootstrap(token, user?.userId);
      setIdentity(data.identity);
      setQrPayload(data.qrPayload);
      setPublicVerificationUrl(data.publicVerificationUrl);
    } catch (err: any) {
      console.warn('[KampusIdScreen] Bootstrap error:', err.message);
      setErrorMessage(err?.message || 'Could not load the campus identity from the server.');
      setIdentity(null);
      setQrPayload(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, user?.userId]);

  useEffect(() => {
    loadIdentityData();
  }, [loadIdentityData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadIdentityData();
  };

  // QR TTL Countdown Timer
  useEffect(() => {
    if (!qrPayload?.expiresAt) return;
    const interval = setInterval(() => {
      const diffMs = new Date(qrPayload.expiresAt).getTime() - Date.now();
      const sec = Math.max(0, Math.floor(diffMs / 1000));
      setSecondsRemaining(sec);
      if (sec === 0) {
        clearInterval(interval);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [qrPayload?.expiresAt]);

  // Rotate QR
  const handleRotateQr = async () => {
    setIsRotatingQr(true);
    try {
      const fresh = await kampusIdApi.rotateQr(token, user?.userId, qrPayload?.nonce);
      setQrPayload(fresh);
      Alert.alert('QR Rotated', 'A fresh security token has been generated. Previous tokens are now revoked.');
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not rotate QR code.');
    } finally {
      setIsRotatingQr(false);
    }
  };

  // Share Card
  const handleShareCard = async () => {
    if (!identity) return;
    Alert.alert(
      'Share Identity',
      'The public verification link may reveal limited identity details based on privacy settings. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Share',
          onPress: async () => {
            try {
              const urlToShare =
                publicVerificationUrl?.startsWith('http')
                  ? publicVerificationUrl
                  : `${API_BASE_URL}${publicVerificationUrl || `/verify/id/${identity.kampusIdNumber}`}`;
              await Share.share({
                title: `${identity.fullName} - KAMPUS Digital ID`,
                message: `KAMPUS Student Identity:\n${identity.fullName} (${identity.kampusIdNumber})\n${identity.college} · ${identity.course}\n\nVerify this KAMPUS identity: ${urlToShare}`,
              });
            } catch {}
          },
        },
      ]
    );
  };

  const handleDownloadPdf = async () => {
    if (!identity) return;
    Alert.alert(
      'Download Student ID',
      'Download and store a PDF copy of your official KAMPUS Digital Identity?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Download',
          onPress: async () => {
            try {
              const filename = `${identity.kampusIdNumber.replace(/[^A-Za-z0-9_-]/g, '_')}_ID_CARD.pdf`;
              const destination = `${FileSystem.documentDirectory}${filename}`;
              const download = await FileSystem.downloadAsync(
                `${API_BASE_URL}/api/kampus-id/download-pdf`,
                destination,
                {
                  headers: {
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    ...(user?.userId ? { 'x-user-id': user.userId } : {}),
                  },
                }
              );
              if (!download.status || download.status >= 400) {
                throw new Error(`PDF download failed (HTTP ${download.status}).`);
              }
              if (await Sharing.isAvailableAsync()) {
                await Sharing.shareAsync(download.uri, {
                  mimeType: 'application/pdf',
                  dialogTitle: 'Save or share KAMPUS Student ID',
                  UTI: 'com.adobe.pdf',
                });
              } else {
                Alert.alert('PDF Saved', `Saved on this device as ${filename}`);
              }
            } catch (err: any) {
              Alert.alert('Download Failed', err?.message || 'Could not download the student ID PDF.');
            }
          },
        },
      ]
    );
  };

  const openProfileEdit = () => {
    navigation?.navigate?.('EditProfile');
  };

  const handleValidateQr = async () => {
    const cleanToken = verifyTokenInput.trim();
    if (!cleanToken) {
      setVerifyResult({ status: 'Invalid', message: 'Paste or scan a KAMPUS verification token first.' });
      return;
    }
    try {
      const result = await kampusIdApi.verifyQrToken(cleanToken);
      setVerifyResult({
        status: result.status || (result.success ? 'Valid' : 'Invalid'),
        message: result.message || (result.success ? 'This KAMPUS identity verification is valid.' : 'Invalid identity verification.'),
      });
    } catch (err: any) {
      setVerifyResult({ status: 'Unavailable', message: err?.message || 'Backend verification is unavailable.' });
    }
  };

  const handleShowHistory = () => {
    const entries = identity?.activityHistory || [];
    if (entries.length === 0) {
      Alert.alert('ID Activity', 'No recorded Campus ID activity is available.');
      return;
    }
    Alert.alert(
      'ID Activity',
      entries
        .slice(0, 8)
        .map((entry) => `${safeFormatDate(entry.timestamp, { month: 'short', day: 'numeric', year: 'numeric' }, 'Recent')} — ${entry.action}: ${entry.detail}`)
        .join('\n\n')
    );
  };

  const handleOpenHelp = () => {
    Alert.alert(
      'Campus ID Help',
      'FAQ:\n• QR codes expire after 5 minutes.\n• Verification status is granted only by authorized campus administration.\n• This KAMPUS ID is not a government or university-issued physical ID.\n\nFor incorrect identity information, open Profile and edit the supported fields.',
      [
        { text: 'Close', style: 'cancel' },
        { text: 'Edit Profile', onPress: openProfileEdit },
        { text: 'Settings', onPress: () => navigation?.navigate?.('Settings') },
      ]
    );
  };

  // Submit Verification Request
  const handleSubmitVerification = async () => {
    if (!evidenceText.trim()) {
      Alert.alert('Required', 'Please enter your institutional email or verification document reference.');
      return;
    }

    setIsSubmittingVerification(true);
    try {
      const updated = await kampusIdApi.requestVerification(
        {
          documentType,
          evidenceText: evidenceText.trim(),
          studentNote: 'Submitted via KAMPUS Android Application',
        },
        token,
        user?.userId
      );
      setIdentity(updated);
      setVerificationModalVisible(false);
      setEvidenceText('');
      Alert.alert(
        'Request Submitted',
        'Your institutional student verification request is pending review by campus administration.'
      );
    } catch (err: any) {
      Alert.alert('Submission Error', err.message || 'Failed to submit verification request.');
    } finally {
      setIsSubmittingVerification(false);
    }
  };

  // Safe Display Values
  const displayName = identity?.fullName || user?.fullName || 'Campus Scholar';
  const displayIdNumber = identity?.kampusIdNumber || 'KMP-2026-PENDING';
  const displayCollege = identity?.college || user?.college || 'University Campus';
  const displayCourse = identity?.course || user?.course || 'Academic Program';
  const displayYear = identity?.yearOfStudy || 'Year 2';
  const displaySemester = identity?.semester || user?.semester || 'Semester 3';
  const displayEnrollment = identity?.enrollmentNumber || user?.enrollmentNo || 'N/A';
  const displayAvatar = identity?.avatarUrl || user?.avatarUrl;
  const isVerified = identity?.verificationStatus === 'APPROVED' || identity?.statusBadge === 'Verified Scholar';

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Header */}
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
        <View style={{ flex: 1 }}>
          <View style={styles.headerBadgeRow}>
            <CreditCard size={14} color="#F7941D" />
            <Text style={styles.headerBadgeText}>KAMPUS DIGITAL ID</Text>
          </View>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Digital Student Identity</Text>
          <Text style={[styles.headerSubtitle, { color: colors.textMuted }]}>
            Permanent cryptographically signed collegiate card
          </Text>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            style={[styles.actionIconBtn, { backgroundColor: 'rgba(247, 148, 29, 0.14)', borderWidth: 1, borderColor: 'rgba(247, 148, 29, 0.3)' }]}
            onPress={handleShareCard}
            activeOpacity={0.7}
          >
            <Share2 size={18} color="#F7941D" />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionIconBtn, { backgroundColor: 'rgba(9, 38, 83, 0.08)', borderWidth: 1, borderColor: 'rgba(9, 38, 83, 0.16)' }]}
            onPress={() => setQrModalVisible(true)}
            activeOpacity={0.7}
          >
            <QrCode size={18} color="#092653" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#F7941D" />}
      >
        {errorMessage && (
          <View style={styles.warningBanner}>
            <AlertCircle size={16} color="#D97706" />
            <View style={{ flex: 1 }}>
              <Text style={[styles.warningBannerTitle, { color: colors.text }]}>Campus ID unavailable</Text>
              <Text style={[styles.warningBannerText, { color: colors.textMuted }]}>
                {errorMessage}
              </Text>
            </View>
            <TouchableOpacity onPress={() => void loadIdentityData()} activeOpacity={0.7}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#F7941D" />
            <Text style={[styles.loadingText, { color: colors.textMuted }]}>
              Retrieving cryptographic student identity...
            </Text>
          </View>
        ) : (
          <>
            {/* 3D Student ID Card (Front / Back Flip) */}
            <TouchableOpacity
              activeOpacity={0.92}
              onPress={() => setCardSide((prev) => (prev === 'front' ? 'back' : 'front'))}
              style={[
                styles.idCardContainer,
                {
                  backgroundColor: '#092653',
                  borderColor: isVerified ? '#F7941D' : 'rgba(247, 148, 29, 0.45)',
                },
                Shadows.modal,
              ]}
            >
              {/* Card Holographic Top Bar */}
              <View style={styles.cardTopBar}>
                <View style={styles.brandRow}>
                  <Sparkles size={16} color="#F7941D" />
                  <Text style={styles.cardBrandTitle}>KAMPUS PLATFORM ID</Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor: isVerified ? 'rgba(16, 185, 129, 0.2)' : 'rgba(245, 158, 11, 0.2)',
                      borderColor: isVerified ? '#10b981' : '#f59e0b',
                    },
                  ]}
                >
                  {isVerified ? (
                    <ShieldCheck size={12} color="#10b981" />
                  ) : (
                    <AlertCircle size={12} color="#f59e0b" />
                  )}
                  <Text
                    style={[
                      styles.statusPillText,
                      { color: isVerified ? '#34d399' : '#fbbf24' },
                    ]}
                  >
                    {identity?.statusBadge || 'Campus Member'}
                  </Text>
                </View>
              </View>

              {cardSide === 'front' ? (
                /* FRONT SIDE */
                <View style={styles.cardFrontContent}>
                  <View style={styles.cardMiddleRow}>
                    <View style={styles.avatarWrapper}>
                      {displayAvatar ? (
                        <Image source={{ uri: displayAvatar }} style={styles.studentAvatar} />
                      ) : (
                        <View style={styles.avatarFallback}>
                          <Text style={styles.avatarFallbackText}>
                            {displayName.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <View style={styles.avatarShieldDot}>
                        <ShieldCheck size={12} color="#ffffff" />
                      </View>
                    </View>

                    <View style={styles.studentMetaColumn}>
                      <Text style={styles.studentNameText} numberOfLines={1}>
                        {displayName}
                      </Text>
                      <Text style={styles.idNumberCode}>{displayIdNumber}</Text>
                      <Text style={styles.collegeNameText} numberOfLines={1}>
                        {displayCollege}
                      </Text>
                      <Text style={styles.courseNameText} numberOfLines={1}>
                        {displayCourse}
                      </Text>
                    </View>
                  </View>

                  {/* Card Bottom Meta */}
                  <View style={styles.cardBottomGrid}>
                    <View style={styles.cardMetaBlock}>
                      <Text style={styles.metaLabel}>ACADEMIC STAGE</Text>
                      <Text style={styles.metaValue}>
                        {displayYear} · {displaySemester}
                      </Text>
                    </View>

                    <View style={styles.cardMetaBlock}>
                      <Text style={styles.metaLabel}>ENROLLMENT NO</Text>
                      <Text style={styles.metaValue}>{displayEnrollment}</Text>
                    </View>

                    <View style={styles.cardMetaBlock}>
                      <Text style={styles.metaLabel}>VALID THRU</Text>
                      <Text style={styles.metaValue}>
                        {safeFormatDate(identity?.validUntil, { month: 'short', year: 'numeric' }, 'July 2027')}
                      </Text>
                    </View>
                  </View>

                  {/* Tap to Flip Notice */}
                  <View style={styles.flipNoticeRow}>
                    <RotateCcw size={12} color="#94a3b8" />
                    <Text style={styles.flipNoticeText}>Tap card to flip for security back details</Text>
                  </View>
                </View>
              ) : (
                /* BACK SIDE */
                <View style={styles.cardBackContent}>
                  <Text style={styles.backSectionTitle}>OFFICIAL VERIFICATION DETAILS</Text>

                  <View style={styles.backInfoRow}>
                    <Text style={styles.backInfoLabel}>Issue Date:</Text>
                    <Text style={styles.backInfoValue}>
                      {safeFormatDate(identity?.issueDate, { month: 'long', day: 'numeric', year: 'numeric' }, 'November 2026')}
                    </Text>
                  </View>

                  <View style={styles.backInfoRow}>
                    <Text style={styles.backInfoLabel}>Security Nonce:</Text>
                    <Text style={[styles.backInfoValue, { fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' }]}>
                      {qrPayload?.nonce ? qrPayload.nonce.slice(0, 16) : 'SEC-9A8F4B22'}
                    </Text>
                  </View>

                  <View style={styles.backInfoRow}>
                    <Text style={styles.backInfoLabel}>Account Status:</Text>
                    <Text style={[styles.backInfoValue, { color: '#34d399' }]}>
                      {identity?.accountStatus || 'Active'}
                    </Text>
                  </View>

                  <View style={styles.backInfoRow}>
                    <Text style={styles.backInfoLabel}>Institutional Status:</Text>
                    <Text style={[styles.backInfoValue, { color: isVerified ? '#34d399' : '#fbbf24' }]}>
                      {identity?.verificationStatus || 'PENDING_REVIEW'}
                    </Text>
                  </View>

                  {/* Security Disclaimer */}
                  <View style={styles.backNoticeBox}>
                    <AlertCircle size={12} color="#fbbf24" style={{ marginTop: 1 }} />
                    <Text style={styles.backNoticeText}>
                      This card certifies active membership on the KAMPUS platform. Official institutional
                      verification is granted via university administration review.
                    </Text>
                  </View>

                  <View style={styles.flipNoticeRow}>
                    <RotateCcw size={12} color="#94a3b8" />
                    <Text style={styles.flipNoticeText}>Tap card to return to front</Text>
                  </View>
                </View>
              )}
            </TouchableOpacity>

            {/* Quick Actions Row */}
            <View style={styles.actionButtonsRow}>
              <TouchableOpacity
                style={[styles.primaryActionBtn, { backgroundColor: '#092653' }]}
                onPress={() => setQrModalVisible(true)}
                activeOpacity={0.8}
              >
                <QrCode size={18} color="#ffffff" />
                <Text style={styles.primaryActionText}>Show Verification QR</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.secondaryActionBtn,
                  { backgroundColor: colors.surface, borderColor: '#F7941D' },
                ]}
                onPress={() => setVerificationModalVisible(true)}
                activeOpacity={0.8}
              >
                <FileCheck size={18} color="#F7941D" />
                <Text style={[styles.secondaryActionText, { color: colors.text }]}>
                  Request Verification
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.actionButtonsRow}>
              <TouchableOpacity
                style={[styles.secondaryActionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={openProfileEdit}
                activeOpacity={0.8}
              >
                <Eye size={18} color="#092653" />
                <Text style={[styles.secondaryActionText, { color: colors.text }]}>Edit Profile</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.secondaryActionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={handleDownloadPdf}
                activeOpacity={0.8}
              >
                <FileCheck size={18} color="#092653" />
                <Text style={[styles.secondaryActionText, { color: colors.text }]}>Download PDF</Text>
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.infoCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.infoCardHeader}>
                <CreditCard size={18} color="#092653" />
                <Text style={[styles.infoCardTitle, { color: colors.text }]}>Campus ID Modules</Text>
              </View>
              <View style={styles.badgeList}>
                {[
                  ['Personal Information', 'Profile', () => navigation?.navigate?.('Profile')],
                  ['Academic Details', 'Academic', () => navigation?.navigate?.('Profile')],
                  ['Verification Status', 'Verified', () => setVerificationModalVisible(true)],
                  ['ID History', 'Activity', handleShowHistory],
                  ['QR Verification', 'Validate', () => setQrModalVisible(true)],
                  ['Help & Support', 'Support', handleOpenHelp],
                ].map(([label, caption, handler]: any[]) => (
                  <TouchableOpacity
                    key={String(label)}
                    style={[
                      styles.badgeItem,
                      { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight, minWidth: '47%' },
                    ]}
                    onPress={handler}
                    activeOpacity={0.75}
                  >
                    <ChevronRight size={14} color="#F7941D" />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.badgeItemText, { color: colors.text }]}>{label}</Text>
                      <Text style={{ color: colors.textMuted, fontSize: 10, marginTop: 2 }}>{caption}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Institutional Verification Status Card */}
            <View
              style={[
                styles.infoCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.infoCardHeader}>
                <Building2 size={18} color="#092653" />
                <Text style={[styles.infoCardTitle, { color: colors.text }]}>
                  Institutional Accreditation
                </Text>
              </View>

              <Text style={[styles.infoCardBody, { color: colors.textMuted }]}>
                {isVerified
                  ? 'Your student status has been reviewed and verified by institutional administrators. Your card displays the official Verified Scholar badge.'
                  : 'Submit proof of enrollment (such as your college email or physical student ID) to receive the Verified Scholar badge and unlock full platform campus perks.'}
              </Text>

              {!isVerified && (
                <TouchableOpacity
                  style={[styles.verifyLinkBtn, { borderColor: '#F7941D' }]}
                  onPress={() => setVerificationModalVisible(true)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.verifyLinkText}>Submit Verification Evidence →</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Connected Achievements & Badges */}
            <View
              style={[
                styles.infoCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.infoCardHeader}>
                <Award size={18} color="#f59e0b" />
                <Text style={[styles.infoCardTitle, { color: colors.text }]}>
                  Campus Badges & Recognition
                </Text>
              </View>

              <View style={styles.badgeList}>
                {(identity?.skills && identity.skills.length > 0
                  ? identity.skills
                  : ['Academic Member', 'Campus Life Explorer', 'Study Hub Scholar']
                ).map((badge: string, idx: number) => (
                  <View
                    key={idx}
                    style={[
                      styles.badgeItem,
                      { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight },
                    ]}
                  >
                    <CheckCircle2 size={14} color="#10b981" />
                    <Text style={[styles.badgeItemText, { color: colors.text }]}>{badge}</Text>
                  </View>
                ))}
              </View>
            </View>
          </>
        )}
      </ScrollView>

      {/* QR Code Modal with Rotating Countdown Timer */}
      <Modal visible={qrModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.surface, borderColor: '#F7941D' }]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={[styles.modalTitleText, { color: colors.text }]}>Security Verification QR</Text>
                <Text style={[styles.modalSubtitleText, { color: colors.textMuted }]}>
                  Cryptographically signed • 5-minute dynamic TTL
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setQrModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            {/* QR Visual Box */}
            <View style={styles.qrVisualContainer}>
              <View style={styles.qrCodeFrame}>
                {qrPayload?.token ? (
                  <QRCode
                    value={qrPayload.token}
                    size={190}
                    color="#092653"
                    backgroundColor="#FFFFFF"
                    ecl="M"
                  />
                ) : (
                  <ActivityIndicator size="large" color="#092653" />
                )}
              </View>

              {/* Countdown Progress */}
              <View style={styles.timerBadge}>
                <Clock size={14} color="#F7941D" />
                <Text style={styles.timerText}>
                  Rotating in: {Math.floor(secondsRemaining / 60)}:
                  {String(secondsRemaining % 60).padStart(2, '0')}
                </Text>
              </View>
            </View>

            <Text style={styles.qrNoticeText}>
              Scan this code using any campus verifier or visit the public URL to instantly authenticate
              student status. Nonce rotates automatically to prevent unauthorized screenshot sharing.
            </Text>

            <Text style={[styles.formLabel, { marginTop: 10 }]}>VALIDATE A SCANNED QR TOKEN</Text>
            <TextInput
              style={styles.textInputBox}
              value={verifyTokenInput}
              onChangeText={setVerifyTokenInput}
              placeholder="Paste KMP-ID verification token"
              placeholderTextColor="#64748b"
              autoCapitalize="none"
            />
            {verifyResult && (
              <View
                style={[
                  styles.verifyResultBox,
                  {
                    borderColor:
                      verifyResult.status === 'Valid'
                        ? '#10B981'
                        : verifyResult.status === 'Unavailable'
                        ? '#F59E0B'
                        : '#EF4444',
                  },
                ]}
              >
                <Text style={[styles.verifyResultTitle, { color: colors.text }]}>
                  {verifyResult.status}
                </Text>
                <Text style={[styles.verifyResultText, { color: colors.textMuted }]}>
                  {verifyResult.message}
                </Text>
              </View>
            )}
            <TouchableOpacity
              style={[styles.verifyLinkBtn, { borderColor: '#092653', marginBottom: 12 }]}
              onPress={handleValidateQr}
              activeOpacity={0.75}
            >
              <Text style={[styles.verifyLinkText, { color: '#092653' }]}>Validate Token with Backend</Text>
            </TouchableOpacity>

            <View style={styles.qrModalActions}>
              <TouchableOpacity
                style={[styles.rotateBtn, { opacity: isRotatingQr ? 0.6 : 1 }]}
                onPress={handleRotateQr}
                disabled={isRotatingQr}
                activeOpacity={0.8}
              >
                {isRotatingQr ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <>
                    <RotateCcw size={16} color="#ffffff" />
                    <Text style={styles.rotateBtnText}>Rotate & Invalidate Prior QR</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalShareBtn}
                onPress={handleShareCard}
                activeOpacity={0.8}
              >
                <Share2 size={16} color="#F7941D" />
                <Text style={styles.modalShareText}>Share Public Verification Link</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Institutional Verification Request Modal */}
      <Modal visible={verificationModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.surface, borderColor: '#F7941D' }]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={[styles.modalTitleText, { color: colors.text }]}>Institutional Verification</Text>
                <Text style={[styles.modalSubtitleText, { color: colors.textMuted }]}>
                  Request official Verified Scholar status
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setVerificationModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={styles.formLabel}>VERIFICATION DOCUMENT / EVIDENCE TYPE</Text>
            <View style={styles.docTypeRow}>
              {['College ID Card', 'Institutional Email', 'Fee Receipt'].map((dt) => (
                <TouchableOpacity
                  key={dt}
                  style={[
                    styles.docTypePill,
                    documentType === dt && styles.docTypePillActive,
                  ]}
                  onPress={() => setDocumentType(dt)}
                >
                  <Text
                    style={[
                      styles.docTypePillText,
                      documentType === dt && styles.docTypePillTextActive,
                    ]}
                  >
                    {dt}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.formLabel, { marginTop: 16 }]}>
              DOCUMENT REFERENCE OR COLLEGE EMAIL
            </Text>
            <TextInput
              style={styles.textInputBox}
              value={evidenceText}
              onChangeText={setEvidenceText}
              placeholder="e.g., scholar@iitb.ac.in or Roll No 22B030149"
              placeholderTextColor="#64748b"
            />

            <TouchableOpacity
              style={[
                styles.submitVerificationBtn,
                { opacity: isSubmittingVerification ? 0.6 : 1 },
              ]}
              onPress={handleSubmitVerification}
              disabled={isSubmittingVerification}
              activeOpacity={0.8}
            >
              {isSubmittingVerification ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <>
                  <Send size={16} color="#ffffff" />
                  <Text style={styles.submitVerificationText}>Submit for Administrator Review</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  warningBanner: {
    marginBottom: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: '#F59E0B',
    backgroundColor: 'rgba(245, 158, 11, 0.10)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  warningBannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 2,
  },
  warningBannerText: {
    fontSize: 11,
    lineHeight: 16,
  },
  retryText: {
    color: '#F7941D',
    fontSize: 12,
    fontWeight: '800',
  },
  verifyResultBox: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
  },
  verifyResultTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  verifyResultText: {
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },
  header: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  headerBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  headerBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#F7941D',
    letterSpacing: 0.8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionIconBtn: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  loadingContainer: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 13,
    marginTop: 12,
    fontWeight: '600',
  },
  idCardContainer: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1.5,
    padding: Spacing.md + 4,
    minHeight: 220,
    marginBottom: Spacing.md,
  },
  cardTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    paddingBottom: 10,
    marginBottom: 12,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardBrandTitle: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  cardFrontContent: {
    flex: 1,
  },
  cardMiddleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 14,
  },
  avatarWrapper: {
    position: 'relative',
  },
  studentAvatar: {
    width: 70,
    height: 70,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#F7941D',
  },
  avatarFallback: {
    width: 70,
    height: 70,
    borderRadius: 18,
    backgroundColor: '#061B3B',
    borderWidth: 2,
    borderColor: '#F7941D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: {
    color: '#F7941D',
    fontSize: 26,
    fontWeight: '800',
  },
  avatarShieldDot: {
    position: 'absolute',
    bottom: -3,
    right: -3,
    backgroundColor: '#10b981',
    borderRadius: 10,
    padding: 3,
    borderWidth: 1.5,
    borderColor: '#092653',
  },
  studentMetaColumn: {
    flex: 1,
  },
  studentNameText: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  idNumberCode: {
    color: '#FDB856',
    fontSize: 13,
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    marginTop: 2,
    letterSpacing: 0.5,
  },
  collegeNameText: {
    color: '#F7941D',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 3,
  },
  courseNameText: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  cardBottomGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: BorderRadius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(247, 148, 29, 0.35)',
  },
  cardMetaBlock: {
    flex: 1,
  },
  metaLabel: {
    color: '#94a3b8',
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  metaValue: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  flipNoticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
  },
  flipNoticeText: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '600',
  },
  cardBackContent: {
    flex: 1,
    paddingVertical: 4,
  },
  backSectionTitle: {
    color: '#F7941D',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  backInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  backInfoLabel: {
    color: '#94a3b8',
    fontSize: 11,
  },
  backInfoValue: {
    color: '#f8fafc',
    fontSize: 11,
    fontWeight: '700',
  },
  backNoticeBox: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderRadius: BorderRadius.sm,
    padding: 8,
    flexDirection: 'row',
    gap: 6,
    marginVertical: 10,
  },
  backNoticeText: {
    color: '#fde68a',
    fontSize: 10,
    flex: 1,
    lineHeight: 14,
  },
  actionButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: Spacing.md,
  },
  primaryActionBtn: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: BorderRadius.md,
  },
  primaryActionText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 46,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  secondaryActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  infoCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  infoCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  infoCardTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  infoCardBody: {
    fontSize: 12,
    lineHeight: 18,
  },
  verifyLinkBtn: {
    borderTopWidth: 1,
    marginTop: 10,
    paddingTop: 8,
  },
  verifyLinkText: {
    color: '#F7941D',
    fontSize: 12,
    fontWeight: '700',
  },
  badgeList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  badgeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  badgeItemText: {
    fontSize: 11,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    borderTopWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitleText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '800',
  },
  modalSubtitleText: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
  },
  qrVisualContainer: {
    alignItems: 'center',
    marginVertical: 12,
  },
  qrCodeFrame: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#F7941D',
    shadowColor: '#F7941D',
    shadowOpacity: 0.18,
    shadowRadius: 14,
  },
  timerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(247, 148, 29, 0.12)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    marginTop: 14,
  },
  timerText: {
    color: '#F7941D',
    fontSize: 12,
    fontWeight: '700',
  },
  qrNoticeText: {
    color: '#94a3b8',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
    marginBottom: 16,
  },
  qrModalActions: {
    gap: 10,
  },
  rotateBtn: {
    backgroundColor: '#092653',
    height: 44,
    borderRadius: BorderRadius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  rotateBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  modalShareBtn: {
    backgroundColor: 'rgba(247, 148, 29, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(247, 148, 29, 0.35)',
    height: 44,
    borderRadius: BorderRadius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modalShareText: {
    color: '#F7941D',
    fontSize: 13,
    fontWeight: '700',
  },
  formLabel: {
    color: '#667085',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  docTypeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  docTypePill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.3)',
    backgroundColor: 'rgba(148, 163, 184, 0.08)',
    alignItems: 'center',
  },
  docTypePillActive: {
    backgroundColor: 'rgba(247, 148, 29, 0.14)',
    borderColor: '#F7941D',
  },
  docTypePillText: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '600',
  },
  docTypePillTextActive: {
    color: '#F7941D',
    fontWeight: '800',
  },
  textInputBox: {
    backgroundColor: 'rgba(148, 163, 184, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.3)',
    borderRadius: BorderRadius.md,
    paddingHorizontal: 14,
    height: 46,
    color: '#092653',
    fontSize: 13,
  },
  submitVerificationBtn: {
    backgroundColor: '#092653',
    height: 46,
    borderRadius: BorderRadius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 20,
  },
  submitVerificationText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
});
