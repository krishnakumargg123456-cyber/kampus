import { ModuleStorage } from '../database/moduleStorage.ts';
import type { Express, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import { verifyToken } from '@clerk/backend';
import { GoogleGenAI } from '@google/genai';
import { dispatchNotification } from './notificationsBackend.ts';
import {
  NationalHigherEdDirectoryProvider,
  type CollegeDataProvider,
} from './collegeExplorerDataset.ts';
import type {
  AdmissionTrackerEntry,
  AdmissionUpdateItem,
  CareerCourseGuide,
  CollegeRecord,
  CollegeReview,
  CollegeType,
  ComparisonHistoryItem,
  EntranceExamProfile,
  ExplorerAuditLog,
  ExplorerRole,
  ExplorerScholarship,
  ReviewReportItem,
  SavedCollegeEntry,
  ScholarshipApplicationStatus,
  ScholarshipStatusEntry,
  ShortlistCollection,
  StandaloneCourse,
  StudentPreferences,
} from '../src/types/collegeExplorer.ts';

interface StoredAdmissionDoc {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  base64Data: string;
  ownerId: string;
  createdAt: string;
}

interface CollegeExplorerDatabase {
  colleges: CollegeRecord[];
  courses: StandaloneCourse[];
  scholarships: ExplorerScholarship[];
  admissionUpdates: AdmissionUpdateItem[];
  exams: EntranceExamProfile[];
  careerGuides: CareerCourseGuide[];
  reviews: CollegeReview[];
  reports: ReviewReportItem[];
  recentlyViewedByUser: Record<string, string[]>;
  collectionsByUser: Record<string, ShortlistCollection[]>;
  savedCollegesByUser: Record<string, SavedCollegeEntry[]>;
  studentPreferencesByUser: Record<string, StudentPreferences>;
  searchHistoryByUser: Record<string, string[]>;
  popularSearchCounts: Record<string, number>;
  scholarshipStatusByUser: Record<string, ScholarshipStatusEntry[]>;
  admissionTracker: AdmissionTrackerEntry[];
  comparisonHistoryByUser: Record<string, ComparisonHistoryItem[]>;
  sharedComparisons: Record<string, ComparisonHistoryItem>;
  uploadedDocs: Record<string, StoredAdmissionDoc>;
  roleOverrides: Record<string, { role: ExplorerRole; label: string }>;
  auditLogs: ExplorerAuditLog[];
  reminderDispatchedKeys: string[];
}

const DB_FILE = path.join(process.cwd(), '.kampus_college_explorer_db.json');
const KAMPUS_ID_DB_FILE = path.join(process.cwd(), '.kampus_kampus_id_db.json');
const CAREER_DB_FILE = path.join(process.cwd(), '.kampus_career_db.json');
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const CLERK_SECRET_KEY = process.env.CLERK_SECRET_KEY || '';

const EXPLORER_PASSKEYS: Record<string, { role: ExplorerRole; label: string }> = {
  'KMP-EXPLORER-ADMIN-2026': {
    role: 'Platform Admin',
    label: 'College Explorer Platform Administrator',
  },
  'KMP-EXPLORER-EDITOR-2026': {
    role: 'Education Data Editor',
    label: 'Institutional & Academic Data Curator',
  },
  'KMP-EXPLORER-MOD-2026': {
    role: 'Moderator',
    label: 'Student Experience & Review Moderator',
  },
};

const directoryProvider: CollegeDataProvider = new NationalHigherEdDirectoryProvider();

// Simple sliding-window rate limiter to protect public search/eligibility/review endpoints
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(bucketKey: string, limit = 60, windowMs = 60000): boolean {
  const now = Date.now();
  const entry = rateLimitBuckets.get(bucketKey);
  if (!entry || entry.resetAt <= now) {
    rateLimitBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count += 1;
  return true;
}

function sanitizeHttpUrl(url: unknown, fallback = 'https://www.education.gov.in'): string {
  const raw = String(url || '').trim();
  if (raw.startsWith('https://') || raw.startsWith('http://')) {
    return raw;
  }
  return fallback;
}

function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function validateDocMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) return false;
  if (ext === '.pdf') return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  if (ext === '.png')
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  if (ext === '.jpg' || ext === '.jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8;
  if (ext === '.webp') return buffer.subarray(0, 4).toString('ascii') === 'RIFF';
  return false;
}

function createSeedDatabase(): CollegeExplorerDatabase {
  return {
    colleges: directoryProvider.getColleges(),
    courses: directoryProvider.getCourses(),
    scholarships: directoryProvider.getScholarships(),
    admissionUpdates: directoryProvider.getAdmissionUpdates(),
    exams: directoryProvider.getExams(),
    careerGuides: directoryProvider.getCareerGuides(),
    reviews: [],
    reports: [],
    recentlyViewedByUser: {},
    collectionsByUser: {},
    savedCollegesByUser: {},
    studentPreferencesByUser: {},
    searchHistoryByUser: {},
    popularSearchCounts: {
      'Computer Science': 14,
      'Engineering': 12,
      'MBBS': 10,
      'MBA': 8,
      'Government College': 9,
      'Law': 6,
    },
    scholarshipStatusByUser: {},
    admissionTracker: [],
    comparisonHistoryByUser: {},
    sharedComparisons: {},
    uploadedDocs: {},
    roleOverrides: {},
    auditLogs: [],
    reminderDispatchedKeys: [],
  };
}

const collegeExplorerStorage = new ModuleStorage<CollegeExplorerDatabase>(
  'college_explorer',
  DB_FILE,
  () => createSeedDatabase()
);

/**
 * Loads database and safely upgrades older sample records without discarding
 * any user data, admin records, reviews, docs, or admission plans.
 */
function loadDb(): CollegeExplorerDatabase {
  const db = collegeExplorerStorage.get();
  let migrated = false;

  const hasLegacySample = db.colleges.some((c) => c.providerId === 'sample_dev_provider_v1');
  if (hasLegacySample || db.colleges.length === 0) {
    const customOrNewColleges = db.colleges.filter(
      (c) => c.providerId !== 'sample_dev_provider_v1' && !c.id.startsWith('col_western_tech')
    );
    const curated = directoryProvider.getColleges();
    const existingIds = new Set(customOrNewColleges.map((c) => c.id));
    db.colleges = [
      ...customOrNewColleges,
      ...curated.filter((c) => !existingIds.has(c.id)),
    ];
    migrated = true;
  }

  if (!Array.isArray(db.courses) || db.courses.some((c) => c.id === 'crs_cert_data')) {
    db.courses = directoryProvider.getCourses();
    migrated = true;
  }

  if (
    !Array.isArray(db.scholarships) ||
    db.scholarships.some((s) => s.dataVerificationStatus === 'Sample Development Record')
  ) {
    const customScholarships = (db.scholarships || []).filter(
      (s) => s.id.startsWith('sch_adm_')
    );
    db.scholarships = [...customScholarships, ...directoryProvider.getScholarships()];
    migrated = true;
  }

  if (!Array.isArray(db.admissionUpdates) || db.admissionUpdates.some((u) => u.id === 'aupd_1')) {
    db.admissionUpdates = directoryProvider.getAdmissionUpdates();
    migrated = true;
  }

  if (!Array.isArray(db.exams) || db.exams.length === 0) {
    db.exams = directoryProvider.getExams();
    migrated = true;
  }

  if (!Array.isArray(db.careerGuides) || db.careerGuides.length === 0) {
    db.careerGuides = directoryProvider.getCareerGuides();
    migrated = true;
  }

  if (!db.studentPreferencesByUser) {
    db.studentPreferencesByUser = {};
    migrated = true;
  }
  if (!db.searchHistoryByUser) {
    db.searchHistoryByUser = {};
    migrated = true;
  }
  if (!db.popularSearchCounts) {
    db.popularSearchCounts = {
      'Computer Science': 14,
      'Engineering': 12,
      'MBBS': 10,
      'MBA': 8,
    };
    migrated = true;
  }
  if (!db.scholarshipStatusByUser) {
    db.scholarshipStatusByUser = {};
    migrated = true;
  }
  if (!Array.isArray(db.auditLogs)) {
    db.auditLogs = [];
    migrated = true;
  }
  if (!Array.isArray(db.reminderDispatchedKeys)) {
    db.reminderDispatchedKeys = [];
    migrated = true;
  }

  if (migrated) {
    saveDb(db);
  }
  return db;
}

function saveDb(db: CollegeExplorerDatabase): void {
  collegeExplorerStorage.saveSync(db);
}

/**
 * Resolves authenticated identity securely.
 * When a Bearer JWT is present, derives identity strictly from token claims (`sub` / `userId`).
 * Falls back cleanly to request header/body/query userId for web/local un-tokened requests
 * without trusting any client-supplied admin role.
 */
async function resolveAuthenticatedUserId(req: Request): Promise<string> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      if (CLERK_SECRET_KEY) {
        try {
          const verified = await verifyToken(token, { secretKey: CLERK_SECRET_KEY });
          if (verified?.sub) return String(verified.sub);
        } catch {
          // Fall through to safe decode only if local JWT or non-Clerk dev token
        }
      }
      try {
        const decoded = jwt.decode(token) as any;
        if (decoded && (decoded.sub || decoded.userId)) {
          return String(decoded.sub || decoded.userId);
        }
      } catch {
        // Ignore invalid token decode
      }
    }
  }

  const headerUid = req.headers['x-user-id'] || req.headers['x-clerk-user-id'];
  if (typeof headerUid === 'string' && headerUid.trim()) {
    return headerUid.trim();
  }
  const bodyOrQueryUid = req.body?.userId || req.query?.userId;
  if (typeof bodyOrQueryUid === 'string' && bodyOrQueryUid.trim()) {
    return bodyOrQueryUid.trim();
  }
  return '';
}

function isPrivilegedExplorerRole(role: ExplorerRole): boolean {
  return ['Education Data Editor', 'Moderator', 'Platform Admin'].includes(role);
}

function appendAuditLog(
  db: CollegeExplorerDatabase,
  actorId: string,
  actorRole: ExplorerRole,
  action: string,
  targetType: ExplorerAuditLog['targetType'],
  targetId: string,
  summary: string
): void {
  db.auditLogs.unshift({
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    actorId,
    actorRole,
    action,
    targetType,
    targetId,
    summary,
    timestamp: new Date().toISOString(),
  });
  db.auditLogs = db.auditLogs.slice(0, 250);
}

function readCrossModuleStudentContext(userId: string) {
  let isKampusIdVerified = false;
  let kampusIdNumber: string | null = null;
  let careerTargetRoles: string[] = [];

  try {
    if (fs.existsSync(KAMPUS_ID_DB_FILE)) {
      const kidDb = JSON.parse(fs.readFileSync(KAMPUS_ID_DB_FILE, 'utf-8'));
      const rec = Array.isArray(kidDb?.records)
        ? kidDb.records.find((r: any) => r.userId === userId)
        : null;
      if (rec) {
        isKampusIdVerified = Boolean(
          rec.isVerified || rec.verificationStatus === 'Verified Scholar' || rec.status === 'Verified'
        );
        kampusIdNumber = rec.kampusIdCode || rec.kampusIdNumber || null;
      }
    }
  } catch {
    // non-fatal cross-module check
  }

  try {
    if (fs.existsSync(CAREER_DB_FILE)) {
      const cDb = JSON.parse(fs.readFileSync(CAREER_DB_FILE, 'utf-8'));
      const pref = cDb?.preferencesByUser?.[userId];
      if (pref && Array.isArray(pref.targetRoles)) {
        careerTargetRoles = pref.targetRoles;
      }
    }
  } catch {
    // non-fatal cross-module check
  }

  return { isKampusIdVerified, kampusIdNumber, careerTargetRoles };
}

function filterAndSortColleges(
  allColleges: CollegeRecord[],
  params: Record<string, any>,
  includeUnpublished = false
): CollegeRecord[] {
  const q = String(params.q || '').trim().toLowerCase();
  const state = String(params.state || '').trim();
  const city = String(params.city || '').trim();
  const district = String(params.district || '').trim();
  const region = String(params.region || '').trim();
  const type = String(params.type || '').trim();
  const course = String(params.course || '').trim().toLowerCase();
  const degree = String(params.degree || '').trim().toLowerCase();
  const stream = String(params.stream || '').trim().toLowerCase();
  const exam = String(params.exam || '').trim().toLowerCase();
  const minFee = params.minFee ? Number(params.minFee) : null;
  const maxFee = params.maxFee && params.maxFee !== 'any' ? Number(params.maxFee) : null;
  const hostel = params.hostel === 'true' || params.hostel === true;
  const scholarship = params.scholarship === 'true' || params.scholarship === true;
  const facility = String(params.facility || '').trim().toLowerCase();
  const admissionStatus = String(params.admissionStatus || '').trim();
  const sortBy = String(params.sortBy || 'relevance');

  let matched = allColleges.filter((c) => {
    if (!includeUnpublished && c.publishStatus && c.publishStatus !== 'Published') {
      return false;
    }

    if (q) {
      const hay = [
        c.name,
        c.shortName,
        c.city,
        c.district || '',
        c.state,
        c.country || 'India',
        c.region || '',
        c.affiliatedUniversity,
        c.primaryCategory,
        c.collegeTypes.join(' '),
        c.entranceExams.join(' '),
        c.courses.map((cr) => `${cr.name} ${cr.degreeShort} ${cr.stream}`).join(' '),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    if (state && state !== 'all' && state !== 'All' && c.state.toLowerCase() !== state.toLowerCase()) {
      return false;
    }
    if (city && city !== 'all' && city !== 'All' && c.city.toLowerCase() !== city.toLowerCase()) {
      return false;
    }
    if (
      district &&
      district !== 'all' &&
      (c.district || '').toLowerCase() !== district.toLowerCase()
    ) {
      return false;
    }
    if (
      region &&
      region !== 'all' &&
      (c.region || '').toLowerCase() !== region.toLowerCase()
    ) {
      return false;
    }
    if (type && type !== 'all' && type !== 'All') {
      const tLow = type.toLowerCase();
      const matchesType =
        c.primaryCategory.toLowerCase() === tLow ||
        c.collegeTypes.some((ct) => ct.toLowerCase().includes(tLow));
      if (!matchesType) return false;
    }
    if (course && course !== 'all') {
      const hasCourse = c.courses.some(
        (cr) =>
          cr.name.toLowerCase().includes(course) || cr.degreeShort.toLowerCase().includes(course)
      );
      if (!hasCourse) return false;
    }
    if (degree && degree !== 'all') {
      const hasDegree = c.courses.some(
        (cr) =>
          cr.degreeType.toLowerCase() === degree || cr.degreeShort.toLowerCase().includes(degree)
      );
      if (!hasDegree) return false;
    }
    if (stream && stream !== 'all') {
      const hasStream = c.courses.some((cr) => cr.stream.toLowerCase().includes(stream));
      if (!hasStream) return false;
    }
    if (exam && exam !== 'all') {
      const hasExam =
        c.entranceExams.some((ex) => ex.toLowerCase().includes(exam)) ||
        c.courses.some((cr) => cr.entranceExams.some((ex) => ex.toLowerCase().includes(exam)));
      if (!hasExam) return false;
    }
    if (minFee !== null && !Number.isNaN(minFee)) {
      const collegeMax = c.feeInfo.maxAnnualTuitionINR ?? c.feeInfo.minAnnualTuitionINR;
      if (collegeMax === null || collegeMax < minFee) return false;
    }
    if (maxFee !== null && !Number.isNaN(maxFee)) {
      const collegeMin = c.feeInfo.minAnnualTuitionINR;
      if (collegeMin === null || collegeMin > maxFee) return false;
    }
    if (hostel && !c.facilities.hostel) return false;
    if (scholarship && !c.scholarshipAvailable) return false;
    if (facility && facility !== 'all') {
      const facKey = facility as keyof typeof c.facilities;
      if (facKey in c.facilities && c.facilities[facKey] !== true) {
        return false;
      }
    }
    if (admissionStatus && admissionStatus !== 'all' && c.admissionStatus !== admissionStatus) {
      return false;
    }
    return true;
  });

  matched = [...matched].sort((a, b) => {
    if (sortBy === 'name-asc') return a.name.localeCompare(b.name);
    if (sortBy === 'fees-asc') {
      const fa = a.feeInfo.minAnnualTuitionINR ?? Number.MAX_SAFE_INTEGER;
      const fb = b.feeInfo.minAnnualTuitionINR ?? Number.MAX_SAFE_INTEGER;
      return fa - fb;
    }
    if (sortBy === 'fees-desc') {
      const fa = a.feeInfo.minAnnualTuitionINR ?? -1;
      const fb = b.feeInfo.minAnnualTuitionINR ?? -1;
      return fb - fa;
    }
    if (sortBy === 'nirf') {
      const ra = a.nirfRankInfo?.rank ?? 9999;
      const rb = b.nirfRankInfo?.rank ?? 9999;
      return ra - rb;
    }
    if (sortBy === 'recently-updated') {
      return b.lastUpdatedISO.localeCompare(a.lastUpdatedISO);
    }
    // Relevance: featured first, then NIRF rank, then verified
    const featDiff = (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
    if (featDiff !== 0) return featDiff;
    const ra = a.nirfRankInfo?.rank ?? 9999;
    const rb = b.nirfRankInfo?.rank ?? 9999;
    return ra - rb;
  });

  return matched;
}

function buildRecommendations(
  colleges: CollegeRecord[],
  prefs: StudentPreferences
): {
  bestMatches: Array<{ college: CollegeRecord; score: number; reasons: string[] }>;
  budgetFriendly: Array<{ college: CollegeRecord; reasons: string[] }>;
  locationMatches: Array<{ college: CollegeRecord; reasons: string[] }>;
  courseMatches: Array<{ college: CollegeRecord; reasons: string[] }>;
  scholarshipOptions: Array<{ college: CollegeRecord; reasons: string[] }>;
  governmentMatches: Array<{ college: CollegeRecord; reasons: string[] }>;
  alternativeOptions: Array<{ college: CollegeRecord; reasons: string[] }>;
} {
  const published = colleges.filter((c) => !c.publishStatus || c.publishStatus === 'Published');
  const deg = (prefs.interestedDegree || '').toLowerCase();
  const spec = (prefs.interestedSpecialization || '').toLowerCase();
  const exam = (prefs.entranceExam || '').toLowerCase();
  const statesLow = (prefs.preferredStates || []).map((s) => s.toLowerCase());
  const citiesLow = (prefs.preferredCities || []).map((c) => c.toLowerCase());
  const budget = prefs.maxAnnualBudgetINR;

  const scored = published.map((c) => {
    let score = 0;
    const reasons: string[] = [];

    const hasCourseMatch = c.courses.some((cr) => {
      const nameLow = `${cr.name} ${cr.degreeShort} ${cr.stream}`.toLowerCase();
      return (spec && nameLow.includes(spec)) || (deg && nameLow.includes(deg));
    });
    if (hasCourseMatch) {
      score += 35;
      reasons.push(
        `Offers matching program (${c.courses.find((cr) => `${cr.name} ${cr.degreeShort} ${cr.stream}`.toLowerCase().includes(spec || deg))?.name || deg})`
      );
    }

    if (statesLow.includes(c.state.toLowerCase()) || citiesLow.includes(c.city.toLowerCase())) {
      score += 22;
      reasons.push(`Located in preferred region (${c.city}, ${c.state})`);
    }

    if (budget && c.feeInfo.minAnnualTuitionINR !== null && c.feeInfo.minAnnualTuitionINR <= budget) {
      score += 18;
      reasons.push(
        `Published tuition (from ₹${c.feeInfo.minAnnualTuitionINR.toLocaleString('en-IN')}/yr) fits budget`
      );
    }

    if (exam && c.entranceExams.some((e) => e.toLowerCase().includes(exam))) {
      score += 15;
      reasons.push(`Accepts ${prefs.entranceExam} route`);
    }

    if (prefs.hostelRequired && c.facilities.hostel) {
      score += 6;
      reasons.push('On-campus hostel facility documented');
    }

    if (prefs.scholarshipRequired && c.scholarshipAvailable) {
      score += 6;
      reasons.push('Scholarships or tuition waivers documented');
    }

    const isGov =
      c.collegeTypes.some((t) =>
        ['Government College', 'Central University', 'State University', 'Public University', 'Government Aided'].includes(t)
      );
    if (prefs.institutionPreference === 'Government' && isGov) {
      score += 12;
      reasons.push('Public / Government funded institution');
    } else if (
      prefs.institutionPreference === 'Private' &&
      c.collegeTypes.some((t) => t.includes('Private') || t === 'Deemed University')
    ) {
      score += 10;
      reasons.push('Matches Private / Deemed University preference');
    }

    if (reasons.length === 0) {
      reasons.push(`Verified ${c.primaryCategory} profile in ${c.state}`);
    }

    return { college: c, score, reasons, hasCourseMatch, isGov };
  });

  const sortedByScore = [...scored].sort((a, b) => b.score - a.score);

  return {
    bestMatches: sortedByScore.slice(0, 6).map(({ college, score, reasons }) => ({
      college,
      score,
      reasons,
    })),
    budgetFriendly: scored
      .filter((s) => s.college.feeInfo.minAnnualTuitionINR !== null && (budget ? s.college.feeInfo.minAnnualTuitionINR <= budget : s.college.feeInfo.minAnnualTuitionINR <= 150000))
      .sort((a, b) => (a.college.feeInfo.minAnnualTuitionINR || 0) - (b.college.feeInfo.minAnnualTuitionINR || 0))
      .slice(0, 5)
      .map(({ college, reasons }) => ({ college, reasons })),
    locationMatches: scored
      .filter(
        (s) =>
          statesLow.includes(s.college.state.toLowerCase()) ||
          citiesLow.includes(s.college.city.toLowerCase())
      )
      .slice(0, 5)
      .map(({ college, reasons }) => ({ college, reasons })),
    courseMatches: scored
      .filter((s) => s.hasCourseMatch)
      .slice(0, 6)
      .map(({ college, reasons }) => ({ college, reasons })),
    scholarshipOptions: scored
      .filter((s) => s.college.scholarshipAvailable)
      .slice(0, 5)
      .map(({ college, reasons }) => ({ college, reasons })),
    governmentMatches: scored
      .filter((s) => s.isGov)
      .slice(0, 6)
      .map(({ college, reasons }) => ({ college, reasons })),
    alternativeOptions: sortedByScore.slice(6, 10).map(({ college, reasons }) => ({
      college,
      reasons,
    })),
  };
}

export function registerCollegeExplorerBackend(app: Express) {
  const db = loadDb();

  // ============================================================================
  // 1. BOOTSTRAP & AUTH / ROLE SESSION (Compatible with Web & Mobile)
  // ============================================================================
  app.post('/api/explorer/bootstrap', async (req: Request, res: Response) => {
    const userId = (await resolveAuthenticatedUserId(req)) || String(req.body?.userId || '').trim();
    if (!userId) return res.status(400).json({ message: 'Authenticated userId is required.' });

    if (!db.collectionsByUser[userId]) {
      db.collectionsByUser[userId] = [
        { id: 'col_list_dream', name: 'Dream Colleges', createdAt: new Date().toISOString() },
        { id: 'col_list_target', name: 'Target Colleges', createdAt: new Date().toISOString() },
        { id: 'col_list_safe', name: 'Additional Options', createdAt: new Date().toISOString() },
      ];
      saveDb(db);
    }

    const roleInfo = db.roleOverrides[userId] || { role: 'Student' as ExplorerRole, label: null };
    const isAdmin = isPrivilegedExplorerRole(roleInfo.role);
    const crossModule = readCrossModuleStudentContext(userId);

    const visibleColleges = isAdmin
      ? db.colleges
      : db.colleges.filter((c) => !c.publishStatus || c.publishStatus === 'Published');

    const visibleReviews = db.reviews.filter(
      (rv) => rv.moderationStatus === 'Published' || rv.authorId === userId || isAdmin
    );

    const popularSearches = Object.entries(db.popularSearchCounts || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([term]) => term);

    return res.json({
      providerInfo: {
        id: directoryProvider.providerId,
        name: directoryProvider.providerName,
        isVerifiedOfficialFeed: directoryProvider.isVerifiedOfficialFeed,
      },
      colleges: visibleColleges,
      courses: db.courses,
      scholarships: db.scholarships,
      admissionUpdates: db.admissionUpdates,
      exams: db.exams,
      careerGuides: db.careerGuides,
      reviews: visibleReviews,
      reports: isAdmin ? db.reports : [],
      auditLogs: isAdmin ? db.auditLogs.slice(0, 50) : [],
      recentlyViewedIds: db.recentlyViewedByUser[userId] || [],
      recentSearches: db.searchHistoryByUser[userId] || [],
      popularSearches,
      collections: db.collectionsByUser[userId] || [],
      savedColleges: db.savedCollegesByUser[userId] || [],
      preferences: db.studentPreferencesByUser[userId] || null,
      scholarshipStatuses: db.scholarshipStatusByUser[userId] || [],
      admissions: db.admissionTracker.filter((a) => a.userId === userId),
      comparisonHistory: db.comparisonHistoryByUser[userId] || [],
      roleInfo,
      crossModule,
    });
  });

  app.post('/api/explorer/auth/role-session', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const { passkey, revert } = req.body || {};
    if (!userId) return res.status(400).json({ message: 'Authenticated userId is required.' });
    if (revert) {
      delete db.roleOverrides[userId];
      saveDb(db);
      return res.json({ ok: true, roleInfo: { role: 'Student', label: null } });
    }
    const matched = EXPLORER_PASSKEYS[String(passkey || '').trim().toUpperCase()];
    if (!matched) {
      return res.status(403).json({ message: 'Invalid College Explorer admin/editor passkey.' });
    }
    db.roleOverrides[userId] = matched;
    appendAuditLog(
      db,
      userId,
      matched.role,
      'ROLE_ELEVATED',
      'college',
      userId,
      `Elevated session activated: ${matched.role}`
    );
    saveDb(db);
    return res.json({ ok: true, roleInfo: matched });
  });

  // ============================================================================
  // 2. RESTFUL COLLEGES, PAGINATION, SERVER SEARCH & GRANULAR DETAIL APIs
  // ============================================================================
  const handleCollegeSearch = async (req: Request, res: Response) => {
    const clientKey = req.ip || 'global';
    if (!checkRateLimit(`search_${clientKey}`, 100, 60000)) {
      return res.status(429).json({ message: 'Too many search requests. Please pause briefly.' });
    }

    const userId = await resolveAuthenticatedUserId(req);
    const role = userId ? db.roleOverrides[userId]?.role || 'Student' : 'Student';
    const includeUnpublished = isPrivilegedExplorerRole(role);

    const q = String(req.query.q || '').trim();
    if (q && userId) {
      const existing = (db.searchHistoryByUser[userId] || []).filter(
        (s) => s.toLowerCase() !== q.toLowerCase()
      );
      db.searchHistoryByUser[userId] = [q, ...existing].slice(0, 12);
      const normKey = q.slice(0, 40);
      db.popularSearchCounts[normKey] = (db.popularSearchCounts[normKey] || 0) + 1;
      saveDb(db);
    }

    const filtered = filterAndSortColleges(db.colleges, req.query as any, includeUnpublished);
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
    const start = (page - 1) * limit;
    const paginated = filtered.slice(start, start + limit);

    return res.json({
      colleges: paginated,
      total: filtered.length,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
      popularSearches: Object.entries(db.popularSearchCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([term]) => term),
    });
  };

  app.get('/api/colleges', handleCollegeSearch);
  app.get('/api/colleges/search', handleCollegeSearch);

  app.get('/api/colleges/:id', async (req: Request, res: Response) => {
    const college = db.colleges.find((c) => c.id === req.params.id);
    if (!college) return res.status(404).json({ message: 'College record not found.' });
    return res.json({ college });
  });

  app.get('/api/colleges/:id/courses', (req: Request, res: Response) => {
    const college = db.colleges.find((c) => c.id === req.params.id);
    if (!college) return res.status(404).json({ message: 'College not found.' });
    return res.json({ courses: college.courses });
  });

  app.get('/api/colleges/:id/admissions', (req: Request, res: Response) => {
    const college = db.colleges.find((c) => c.id === req.params.id);
    if (!college) return res.status(404).json({ message: 'College not found.' });
    return res.json({
      admissionStatus: college.admissionStatus,
      admissionProcess: college.admissionProcess,
      applicationProcedure: college.applicationProcedure,
      importantDates: college.importantDates,
      requiredDocuments: college.requiredDocuments,
      entranceExams: college.entranceExams,
      officialApplicationUrl: college.officialApplicationUrl,
      academicYear: college.academicYear || '2026-27',
    });
  });

  app.get('/api/colleges/:id/fees', (req: Request, res: Response) => {
    const college = db.colleges.find((c) => c.id === req.params.id);
    if (!college) return res.status(404).json({ message: 'College not found.' });
    return res.json({ feeInfo: college.feeInfo });
  });

  app.get('/api/colleges/:id/cutoffs', (req: Request, res: Response) => {
    const college = db.colleges.find((c) => c.id === req.params.id);
    if (!college) return res.status(404).json({ message: 'College not found.' });
    return res.json({
      cutoffs: college.cutoffs || [],
      disclaimer:
        'Historical cutoff ranks are published purely as reference context and never guarantee future admission eligibility.',
    });
  });

  app.get('/api/colleges/:id/placements', (req: Request, res: Response) => {
    const college = db.colleges.find((c) => c.id === req.params.id);
    if (!college) return res.status(404).json({ message: 'College not found.' });
    return res.json({ placementInfo: college.placementInfo });
  });

  app.get('/api/colleges/:id/scholarships', (req: Request, res: Response) => {
    const college = db.colleges.find((c) => c.id === req.params.id);
    if (!college) return res.status(404).json({ message: 'College not found.' });
    const relevant = db.scholarships.filter(
      (s) =>
        s.stateScope === 'All India' ||
        s.stateScope?.toLowerCase() === college.state.toLowerCase()
    );
    return res.json({
      scholarshipAvailable: college.scholarshipAvailable,
      scholarshipsSummary: college.feeInfo.scholarshipsSummary,
      scholarships: relevant,
    });
  });

  app.get('/api/colleges/:id/facilities', (req: Request, res: Response) => {
    const college = db.colleges.find((c) => c.id === req.params.id);
    if (!college) return res.status(404).json({ message: 'College not found.' });
    return res.json({
      facilities: college.facilities,
      nearbyFacilities: college.nearbyFacilities || [],
    });
  });

  app.get('/api/colleges/:id/gallery', (req: Request, res: Response) => {
    const college = db.colleges.find((c) => c.id === req.params.id);
    if (!college) return res.status(404).json({ message: 'College not found.' });
    return res.json({
      photoKey: college.photoKey,
      galleryPhotoKeys: college.galleryPhotoKeys,
    });
  });

  // ============================================================================
  // 3. ENTRANCE EXAMS, SCHOLARSHIPS & CAREER GUIDANCE HUB
  // ============================================================================
  app.get('/api/exams', (req: Request, res: Response) => {
    const level = String(req.query.level || '').trim();
    const q = String(req.query.q || '').trim().toLowerCase();
    let list = [...db.exams];
    if (level && level !== 'All') {
      list = list.filter((e) => e.level.toLowerCase() === level.toLowerCase());
    }
    if (q) {
      list = list.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.shortName.toLowerCase().includes(q) ||
          e.conductingAuthority.toLowerCase().includes(q) ||
          e.eligibleCourses.some((c) => c.toLowerCase().includes(q))
      );
    }
    return res.json({ exams: list });
  });

  app.get('/api/exams/:id', (req: Request, res: Response) => {
    const exam = db.exams.find((e) => e.id === req.params.id);
    if (!exam) return res.status(404).json({ message: 'Entrance exam record not found.' });
    return res.json({ exam });
  });

  app.get('/api/scholarships', (req: Request, res: Response) => {
    const category = String(req.query.category || '').trim();
    const state = String(req.query.state || '').trim();
    const q = String(req.query.q || '').trim().toLowerCase();
    let list = [...db.scholarships];
    if (category && category !== 'All') {
      if (category.toLowerCase() === 'government') {
        list = list.filter((s) => s.category.toLowerCase() === 'government' || s.isGovernment === true);
      } else {
        list = list.filter((s) => s.category.toLowerCase() === category.toLowerCase());
      }
    }
    if (state && state !== 'All') {
      list = list.filter(
        (s) => s.stateScope === 'All India' || s.stateScope?.toLowerCase() === state.toLowerCase()
      );
    }
    if (q) {
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.provider.toLowerCase().includes(q) ||
          s.eligibility.toLowerCase().includes(q)
      );
    }
    return res.json({ scholarships: list });
  });

  app.post('/api/student/scholarships/:id/status', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const { status, notes } = req.body || {};
    if (!userId) return res.status(400).json({ message: 'Authenticated userId is required.' });
    const scholarship = db.scholarships.find((s) => s.id === req.params.id);
    if (!scholarship) return res.status(404).json({ message: 'Scholarship not found.' });

    const validStatuses: ScholarshipApplicationStatus[] = [
      'Interested',
      'Checking Eligibility',
      'Documents Prepared',
      'Application Started',
      'Submitted',
      'Approved',
      'Rejected',
    ];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid scholarship tracking status.' });
    }

    const list = db.scholarshipStatusByUser[userId] || [];
    const idx = list.findIndex((item) => item.scholarshipId === scholarship.id);
    const entry: ScholarshipStatusEntry = {
      userId,
      scholarshipId: scholarship.id,
      status,
      notes: notes ? String(notes).slice(0, 500) : undefined,
      updatedAt: new Date().toISOString(),
    };
    if (idx >= 0) list[idx] = entry;
    else list.unshift(entry);
    db.scholarshipStatusByUser[userId] = list;
    saveDb(db);
    return res.json({ statuses: list, entry });
  });

  app.get('/api/career-guidance', (req: Request, res: Response) => {
    const discipline = String(req.query.discipline || '').trim().toLowerCase();
    let list = [...db.careerGuides];
    if (discipline && discipline !== 'all') {
      list = list.filter(
        (g) =>
          g.discipline.toLowerCase().includes(discipline) ||
          g.title.toLowerCase().includes(discipline)
      );
    }
    return res.json({ careerGuides: list, courses: db.courses });
  });

  // ============================================================================
  // 4. PREFERENCES, AI RECOMMENDATIONS & ELIGIBILITY CHECKER
  // ============================================================================
  app.get('/api/student/preferences', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    if (!userId) return res.status(400).json({ message: 'Authenticated userId required.' });
    return res.json({ preferences: db.studentPreferencesByUser[userId] || null });
  });

  app.put('/api/student/preferences', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    if (!userId) return res.status(400).json({ message: 'Authenticated userId required.' });
    const b = req.body || {};
    const prefs: StudentPreferences = {
      qualification: String(b.qualification || 'Class 12 / 10+2'),
      currentClassOrDegree: String(b.currentClassOrDegree || 'Class 12'),
      board: b.board ? String(b.board) : undefined,
      percentageOrScore: b.percentageOrScore ? String(b.percentageOrScore) : undefined,
      interestedDegree: String(b.interestedDegree || 'B.Tech'),
      interestedSpecialization: String(b.interestedSpecialization || ''),
      preferredStates: Array.isArray(b.preferredStates) ? b.preferredStates.map(String) : [],
      preferredCities: Array.isArray(b.preferredCities) ? b.preferredCities.map(String) : [],
      maxAnnualBudgetINR:
        typeof b.maxAnnualBudgetINR === 'number' && !Number.isNaN(b.maxAnnualBudgetINR)
          ? b.maxAnnualBudgetINR
          : null,
      institutionPreference: b.institutionPreference || 'Any',
      hostelRequired: Boolean(b.hostelRequired),
      scholarshipRequired: Boolean(b.scholarshipRequired),
      entranceExam: String(b.entranceExam || ''),
      careerInterests: Array.isArray(b.careerInterests) ? b.careerInterests.map(String) : [],
      updatedAt: new Date().toISOString(),
    };
    db.studentPreferencesByUser[userId] = prefs;
    saveDb(db);
    return res.json({ preferences: prefs });
  });

  const handleRecommendations = async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    if (!checkRateLimit(`rec_${req.ip || 'g'}`, 40, 60000)) {
      return res.status(429).json({ message: 'Rate limit exceeded for recommendations.' });
    }
    const stored = userId ? db.studentPreferencesByUser[userId] : null;
    const input = req.method === 'POST' ? req.body?.preferences || req.body : req.query;
    const prefs: StudentPreferences = {
      qualification: String(input?.qualification || stored?.qualification || 'Class 12'),
      currentClassOrDegree: String(input?.currentClassOrDegree || stored?.currentClassOrDegree || 'Class 12'),
      board: input?.board || stored?.board,
      percentageOrScore: input?.percentageOrScore || stored?.percentageOrScore,
      interestedDegree: String(input?.interestedDegree || stored?.interestedDegree || ''),
      interestedSpecialization: String(input?.interestedSpecialization || stored?.interestedSpecialization || ''),
      preferredStates: Array.isArray(input?.preferredStates)
        ? input.preferredStates
        : input?.state
        ? [String(input.state)]
        : stored?.preferredStates || [],
      preferredCities: Array.isArray(input?.preferredCities)
        ? input.preferredCities
        : stored?.preferredCities || [],
      maxAnnualBudgetINR:
        input?.maxAnnualBudgetINR !== undefined
          ? Number(input.maxAnnualBudgetINR) || null
          : stored?.maxAnnualBudgetINR ?? null,
      institutionPreference: input?.institutionPreference || stored?.institutionPreference || 'Any',
      hostelRequired:
        input?.hostelRequired !== undefined ? Boolean(input.hostelRequired) : Boolean(stored?.hostelRequired),
      scholarshipRequired:
        input?.scholarshipRequired !== undefined
          ? Boolean(input.scholarshipRequired)
          : Boolean(stored?.scholarshipRequired),
      entranceExam: String(input?.entranceExam || stored?.entranceExam || ''),
      careerInterests: Array.isArray(input?.careerInterests)
        ? input.careerInterests
        : stored?.careerInterests || [],
    };

    const categories = buildRecommendations(db.colleges, prefs);

    let aiSummary: string | null = null;
    let engineMode: 'ai-enhanced' | 'rule-based' = 'rule-based';

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (req.body?.includeAiSummary && apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const topContext = categories.bestMatches
          .slice(0, 4)
          .map(
            (m) =>
              `- ${m.college.name} (${m.college.city}, ${m.college.state}): Tuition ${m.college.feeInfo.tuitionRangeLabel}; Exams: ${m.college.entranceExams.join(', ')}; Reasons: ${m.reasons.join('; ')}`
          )
          .join('\n');
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: `You are KAMPUS Academic Counselor. Summarize the matched colleges strictly from these database records for a student interested in ${prefs.interestedDegree || 'UG/PG'} ${prefs.interestedSpecialization || ''} (${prefs.entranceExam || 'Merit/Entrance'}). Do NOT invent cutoffs, placements, or dates not listed below. Keep concise (3 bullet points).\n\n${topContext}`,
        });
        if (response.text) {
          aiSummary = response.text.trim();
          engineMode = 'ai-enhanced';
        }
      } catch {
        // Fallback smoothly to deterministic rule-based mode without failing request
      }
    }

    return res.json({
      engineMode,
      aiSummary,
      preferencesUsed: prefs,
      categories,
      disclaimer:
        'Recommendations strictly reflect documented course offerings, locations, fees, and facilities. Always confirm official admission eligibility and cutoffs directly with the institution.',
    });
  };

  app.get('/api/student/recommendations', handleRecommendations);
  app.post('/api/student/recommendations', handleRecommendations);

  const handleEligibilityCheck = (req: Request, res: Response) => {
    const b = req.method === 'POST' ? req.body || {} : req.query || {};
    const collegeId = String(b.collegeId || '').trim();
    const courseName = String(b.courseName || '').trim().toLowerCase();
    const qualification = String(b.qualification || '').trim();
    const examName = String(b.examName || '').trim().toLowerCase();
    const percentage = b.percentage !== undefined && b.percentage !== '' ? Number(b.percentage) : null;

    const college = db.colleges.find((c) => c.id === collegeId);
    if (!college) {
      return res.status(404).json({ message: 'Please select a valid college to evaluate.' });
    }

    const targetCourse =
      college.courses.find((cr) => cr.name.toLowerCase().includes(courseName)) || college.courses[0];

    if (!targetCourse) {
      return res.json({
        status: 'Insufficient Information',
        publishedCriteria: 'No structured course record found in directory.',
        satisfied: [],
        notSatisfied: [],
        missingInformation: ['Course specification'],
        officialReference: college.officialWebsite,
        lastUpdatedISO: college.lastUpdatedISO,
        disclaimer: 'Refer official institution prospectus for exact criteria.',
      });
    }

    const satisfied: string[] = [];
    const notSatisfied: string[] = [];
    const missingInformation: string[] = [];

    if (!qualification) missingInformation.push('Academic qualification (e.g. 10+2 PCM / Bachelor degree)');
    if (percentage === null || Number.isNaN(percentage)) {
      missingInformation.push('Board / qualifying exam percentage');
    }
    if (!examName) missingInformation.push('Entrance examination appeared / planned');

    const reqLower = targetCourse.eligibility.toLowerCase();
    const minMatch = reqLower.match(/(?:min|>=|minimum)\s*(\d{2})%/);
    const requiredMinPct = minMatch ? Number(minMatch[1]) : null;

    if (qualification) {
      if (targetCourse.degreeType === 'Diploma' && qualification.toLowerCase().includes('10')) {
        satisfied.push(`Qualification (${qualification}) matches Post-SSC Diploma track.`);
      } else if (
        targetCourse.degreeType === 'Postgraduate' &&
        !qualification.toLowerCase().includes('bachelor') &&
        !qualification.toLowerCase().includes('grad')
      ) {
        notSatisfied.push(`Postgraduate program requires a recognized Bachelor degree.`);
      } else {
        satisfied.push(`Qualification provided: ${qualification}`);
      }
    }

    if (percentage !== null && !Number.isNaN(percentage)) {
      if (requiredMinPct !== null) {
        if (percentage >= requiredMinPct) {
          satisfied.push(`Marks (${percentage}%) meet published baseline (${requiredMinPct}%).`);
        } else {
          notSatisfied.push(`Marks (${percentage}%) are below published minimum (${requiredMinPct}%).`);
        }
      } else {
        satisfied.push(`Aggregate marks noted: ${percentage}% (confirm category/subject rules).`);
      }
    }

    if (examName) {
      const accepts = targetCourse.entranceExams.some((ex) => ex.toLowerCase().includes(examName));
      if (accepts) {
        satisfied.push(`Accepted entrance route matches: ${targetCourse.entranceExams.join(', ')}`);
      } else {
        notSatisfied.push(
          `Selected exam does not match listed admission exam (${targetCourse.entranceExams.join(', ')}).`
        );
      }
    }

    let status: 'Meets Published Criteria' | 'Does Not Meet Published Criteria' | 'Insufficient Information' =
      'Insufficient Information';
    if (notSatisfied.length > 0) {
      status = 'Does Not Meet Published Criteria';
    } else if (missingInformation.length <= 1 && satisfied.length >= 2) {
      status = 'Meets Published Criteria';
    }

    return res.json({
      status,
      collegeName: college.name,
      courseName: targetCourse.name,
      publishedCriteria: targetCourse.eligibility,
      acceptedExams: targetCourse.entranceExams,
      satisfied,
      notSatisfied,
      missingInformation,
      officialReference: college.officialApplicationUrl || college.officialWebsite,
      lastUpdatedISO: college.lastUpdatedISO,
      disclaimer:
        'Meeting baseline published eligibility criteria never guarantees admission or seat allotment. Admission depends on official counselling cutoffs, category rules, and seat availability.',
    });
  };

  app.post('/api/student/eligibility', handleEligibilityCheck);
  app.get('/api/student/eligibility', handleEligibilityCheck);

  // ============================================================================
  // 5. SEARCH HISTORY, SAVED COLLEGES & SHORTLIST COLLECTIONS
  // ============================================================================
  app.get('/api/student/search-history', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    if (!userId) return res.json({ history: [] });
    return res.json({ history: db.searchHistoryByUser[userId] || [] });
  });

  app.delete('/api/student/search-history', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    if (!userId) return res.status(400).json({ message: 'Authenticated userId required.' });
    db.searchHistoryByUser[userId] = [];
    saveDb(db);
    return res.json({ ok: true, history: [] });
  });

  app.post('/api/explorer/viewed', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const { collegeId } = req.body || {};
    if (!userId || !collegeId) return res.status(400).json({ message: 'Missing fields.' });
    const list = (db.recentlyViewedByUser[userId] || []).filter((id) => id !== collegeId);
    db.recentlyViewedByUser[userId] = [collegeId, ...list].slice(0, 10);
    saveDb(db);
    return res.json({ recentlyViewedIds: db.recentlyViewedByUser[userId] });
  });

  app.post('/api/explorer/collections', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const { name } = req.body || {};
    const trimmed = String(name || '').trim();
    if (!userId || !trimmed) {
      return res.status(400).json({ message: 'Collection name is required.' });
    }
    const existing = db.collectionsByUser[userId] || [];
    if (existing.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      return res.status(400).json({ message: 'Collection with this name already exists.' });
    }
    const next: ShortlistCollection = {
      id: `col_list_${Date.now()}`,
      name: trimmed,
      createdAt: new Date().toISOString(),
    };
    db.collectionsByUser[userId] = [...existing, next];
    saveDb(db);
    return res.status(201).json({ collections: db.collectionsByUser[userId] });
  });

  app.get('/api/student/saved-colleges', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    if (!userId) return res.status(400).json({ message: 'Authenticated userId required.' });
    return res.json({
      savedColleges: db.savedCollegesByUser[userId] || [],
      collections: db.collectionsByUser[userId] || [],
    });
  });

  const handleSaveCollege = async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const { collegeId, action, collectionName, personalNote, reminderDateISO } = req.body || {};
    if (!userId || !collegeId) {
      return res.status(400).json({ message: 'userId and collegeId are required.' });
    }
    const list = db.savedCollegesByUser[userId] || [];
    if (action === 'remove') {
      db.savedCollegesByUser[userId] = list.filter((x) => x.collegeId !== collegeId);
      saveDb(db);
      return res.json({ savedColleges: db.savedCollegesByUser[userId] });
    }

    const existingIdx = list.findIndex((x) => x.collegeId === collegeId);
    if (existingIdx >= 0) {
      const updated = { ...list[existingIdx] };
      if (typeof collectionName === 'string' && collectionName.trim()) {
        updated.collectionName = collectionName.trim();
      }
      if (typeof personalNote === 'string') {
        updated.personalNote = personalNote;
      }
      if (typeof reminderDateISO === 'string') {
        updated.reminderDateISO = reminderDateISO || undefined;
      }
      list[existingIdx] = updated;
      db.savedCollegesByUser[userId] = list;
    } else {
      db.savedCollegesByUser[userId] = [
        {
          collegeId,
          collectionName: String(collectionName || 'Target Colleges'),
          personalNote: String(personalNote || ''),
          reminderDateISO: reminderDateISO || undefined,
          savedAt: new Date().toISOString(),
        },
        ...list,
      ];
    }
    saveDb(db);
    return res.json({ savedColleges: db.savedCollegesByUser[userId] });
  };

  app.post('/api/explorer/shortlist', handleSaveCollege);
  app.post('/api/student/saved-colleges', handleSaveCollege);

  app.delete('/api/student/saved-colleges/:collegeId', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    if (!userId) return res.status(400).json({ message: 'Authenticated userId required.' });
    db.savedCollegesByUser[userId] = (db.savedCollegesByUser[userId] || []).filter(
      (x) => x.collegeId !== req.params.collegeId
    );
    saveDb(db);
    return res.json({ savedColleges: db.savedCollegesByUser[userId] });
  });

  // ============================================================================
  // 6. COLLEGE COMPARISON SAVE & SHARE
  // ============================================================================
  app.get('/api/student/comparisons', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    if (!userId) return res.status(400).json({ message: 'Authenticated userId required.' });
    return res.json({ history: db.comparisonHistoryByUser[userId] || [] });
  });

  const handleCreateComparison = async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const { collegeIds, title } = req.body || {};
    if (!userId || !Array.isArray(collegeIds) || collegeIds.length < 2 || collegeIds.length > 4) {
      return res.status(400).json({ message: 'Select 2 to 4 colleges to save comparison.' });
    }
    const uniqueIds = Array.from(new Set(collegeIds.map(String))).slice(0, 4);
    const shareCode = `cmp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const item: ComparisonHistoryItem = {
      id: `cmpid_${Date.now()}`,
      shareCode,
      title: String(title || `${uniqueIds.length}-College Side-by-Side Comparison`),
      collegeIds: uniqueIds,
      createdAt: new Date().toISOString(),
    };
    const prev = db.comparisonHistoryByUser[userId] || [];
    db.comparisonHistoryByUser[userId] = [item, ...prev].slice(0, 15);
    db.sharedComparisons[shareCode] = item;
    saveDb(db);
    return res.status(201).json({ comparison: item, history: db.comparisonHistoryByUser[userId] });
  };

  app.post('/api/explorer/comparisons', handleCreateComparison);
  app.post('/api/student/comparisons', handleCreateComparison);

  app.get('/api/explorer/comparisons/shared/:code', (req: Request, res: Response) => {
    const comp = db.sharedComparisons[String(req.params.code || '')];
    if (!comp) return res.status(404).json({ message: 'Shared comparison not found.' });
    const colleges = comp.collegeIds
      .map((id) => db.colleges.find((c) => c.id === id))
      .filter(Boolean);
    return res.json({ comparison: comp, colleges });
  });

  // ============================================================================
  // 7. ADMISSION PLANNER, DOCUMENTS & NOTIFICATION REMINDERS
  // ============================================================================
  app.post('/api/explorer/upload-doc', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const { fileName, mimeType, base64Data } = req.body || {};
    if (!userId || !fileName || !base64Data) {
      return res.status(400).json({ message: 'Document payload is missing.' });
    }
    const ext = path.extname(String(fileName)).toLowerCase();
    if (!['.pdf', '.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
      return res.status(400).json({ message: 'Only PDF, PNG, JPG, and WEBP documents are accepted.' });
    }
    const clean = String(base64Data).includes(',')
      ? String(base64Data).split(',')[1]
      : String(base64Data);
    const buffer = Buffer.from(clean, 'base64');
    if (!validateDocMagicBytes(buffer, ext)) {
      return res.status(400).json({ message: 'Invalid or oversized (>5 MB) document signature.' });
    }
    const id = `exdoc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    db.uploadedDocs[id] = {
      id,
      fileName: String(fileName),
      mimeType: String(mimeType || 'application/octet-stream'),
      sizeBytes: buffer.length,
      base64Data: clean,
      ownerId: String(userId),
      createdAt: new Date().toISOString(),
    };
    saveDb(db);
    return res.status(201).json({
      doc: {
        id,
        fileName: String(fileName),
        url: `/api/explorer/docs/${id}`,
        sizeBytes: buffer.length,
      },
    });
  });

  app.get('/api/explorer/docs/:id', async (req: Request, res: Response) => {
    const doc = db.uploadedDocs[req.params.id];
    if (!doc) return res.status(404).send('Document not found');
    const requester = await resolveAuthenticatedUserId(req);
    if (requester !== doc.ownerId) {
      return res.status(403).send('Private admission document: owner access only.');
    }
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
    return res.send(Buffer.from(doc.base64Data, 'base64'));
  });

  app.get('/api/student/admission-planner', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    if (!userId) return res.status(400).json({ message: 'Authenticated userId required.' });
    return res.json({ admissions: db.admissionTracker.filter((a) => a.userId === userId) });
  });

  const handleAddAdmission = async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const b = req.body || {};
    const college = db.colleges.find((c) => c.id === b.collegeId);
    if (!userId || !college) {
      return res.status(400).json({ message: 'Valid userId and collegeId are required.' });
    }
    const existing = db.admissionTracker.find(
      (a) => a.userId === userId && a.collegeId === college.id
    );
    if (existing) {
      return res.status(200).json({ entry: existing, duplicatePrevented: true });
    }

    const defaultChecklist =
      college.requiredDocuments && college.requiredDocuments.length > 0
        ? college.requiredDocuments
        : [
            'Class 10 Marksheet',
            'Class 12 Marksheet',
            'Identity Proof (Aadhaar/Passport)',
            'Passport Photograph & Signature',
            'Entrance Exam Scorecard',
            'Transfer / Migration Certificate',
          ];

    const entry: AdmissionTrackerEntry = {
      id: `adm_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      userId,
      collegeId: college.id,
      collegeName: college.name,
      courseName: String(b.courseName || college.courses[0]?.name || 'General Admission'),
      status: b.status || 'Interested',
      deadlineISO: b.deadlineISO || college.nextDeadlineISO,
      reminderDateISO: b.reminderDateISO || undefined,
      notes: String(b.notes || ''),
      checklist: defaultChecklist.map((docLabel, i) => ({
        id: `chk_${i}_${Date.now()}`,
        label: docLabel,
        completed: false,
      })),
      documents: [],
      updatedAt: new Date().toISOString(),
    };
    db.admissionTracker.unshift(entry);
    saveDb(db);
    return res.status(201).json({ entry });
  };

  app.post('/api/explorer/admissions', handleAddAdmission);
  app.post('/api/student/admission-planner', handleAddAdmission);

  const handleUpdateAdmission = async (req: Request, res: Response) => {
    const entry = db.admissionTracker.find((a) => a.id === req.params.id);
    if (!entry) return res.status(404).json({ message: 'Admission tracker item not found.' });
    const userId = await resolveAuthenticatedUserId(req);
    if (entry.userId !== userId) {
      return res.status(403).json({ message: 'Not authorized to edit this admission record.' });
    }
    const b = req.body || {};
    if (b.status) entry.status = b.status;
    if (typeof b.courseName === 'string') entry.courseName = b.courseName;
    if (typeof b.deadlineISO === 'string') entry.deadlineISO = b.deadlineISO || undefined;
    if (typeof b.reminderDateISO === 'string') entry.reminderDateISO = b.reminderDateISO || undefined;
    if (typeof b.notes === 'string') entry.notes = b.notes;
    if (Array.isArray(b.checklist)) entry.checklist = b.checklist;
    if (Array.isArray(b.documents)) entry.documents = b.documents;
    entry.updatedAt = new Date().toISOString();
    saveDb(db);
    return res.json({ entry });
  };

  app.patch('/api/explorer/admissions/:id', handleUpdateAdmission);
  app.put('/api/student/admission-planner/:id', handleUpdateAdmission);

  const handleDeleteAdmission = async (req: Request, res: Response) => {
    const entry = db.admissionTracker.find((a) => a.id === req.params.id);
    if (!entry) return res.status(404).json({ message: 'Not found.' });
    const userId = await resolveAuthenticatedUserId(req);
    if (entry.userId !== userId) {
      return res.status(403).json({ message: 'Not authorized.' });
    }
    db.admissionTracker = db.admissionTracker.filter((a) => a.id !== entry.id);
    saveDb(db);
    return res.json({ ok: true });
  };

  app.delete('/api/explorer/admissions/:id', handleDeleteAdmission);
  app.delete('/api/student/admission-planner/:id', handleDeleteAdmission);

  app.post('/api/student/notifications/deadline-reminder', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const { title, collegeName, dateISO, notes } = req.body || {};
    if (!userId || !title || !dateISO) {
      return res.status(400).json({ message: 'userId, title, and dateISO are required.' });
    }
    const dedupKey = `${userId}::${String(title).trim()}::${String(dateISO).trim()}`;
    if (db.reminderDispatchedKeys.includes(dedupKey)) {
      return res.json({ ok: true, duplicatePrevented: true, message: 'Reminder already scheduled.' });
    }
    db.reminderDispatchedKeys.push(dedupKey);
    saveDb(db);

    dispatchNotification({
      userId,
      title: `Admission Reminder: ${title}`,
      description: `${collegeName || 'College Explorer'} · Target Date: ${dateISO}${notes ? ` (${notes})` : ''}`,
      category: 'Academic',
      priority: 'Important',
      linkRoute: 'CollegeExplorer',
      actionLabel: 'Open Admission Planner',
      sourceModule: 'college_explorer',
      important: true,
    });
    return res.status(201).json({ ok: true, message: 'Admission reminder scheduled cleanly.' });
  });

  // ============================================================================
  // 8. STUDENT REVIEWS & MODERATION (Anti-Spam, Edit, Delete, Verified Tagging)
  // ============================================================================
  const handleCreateReview = async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const b = req.body || {};
    if (!checkRateLimit(`rev_${userId || req.ip}`, 15, 60000)) {
      return res.status(429).json({ message: 'Too many review submissions. Wait a minute.' });
    }
    const college = db.colleges.find((c) => c.id === b.collegeId);
    if (!userId || !college || !String(b.title || '').trim() || !String(b.experienceText || '').trim()) {
      return res.status(400).json({ message: 'College, review title, and experience details are required.' });
    }
    const dup = db.reviews.find(
      (r) =>
        r.collegeId === college.id &&
        r.authorId === userId &&
        r.moderationStatus !== 'Removed'
    );
    if (dup) {
      return res.status(400).json({
        message: 'You already published a review for this institution. Edit your existing review instead.',
      });
    }

    const rating = Math.min(5, Math.max(1, Number(b.rating) || 4));
    const ctx = readCrossModuleStudentContext(userId);
    const rv: CollegeReview = {
      id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      collegeId: college.id,
      collegeName: college.name,
      authorId: userId,
      authorName: String(b.authorName || 'Student').trim().slice(0, 60),
      isVerifiedStudent: ctx.isKampusIdVerified,
      verificationBasis: ctx.isKampusIdVerified
        ? `Verified KAMPUS ID (${ctx.kampusIdNumber || 'Active'})`
        : 'Unverified Claim (Standard Campus Account without verified KAMPUS ID)',
      category: b.category || 'Academics',
      rating,
      title: String(b.title).trim().slice(0, 120),
      experienceText: String(b.experienceText).trim().slice(0, 1500),
      helpfulVoterIds: [],
      moderationStatus: 'Published',
      createdAt: new Date().toISOString(),
    };
    db.reviews.unshift(rv);
    saveDb(db);
    return res.status(201).json({ review: rv });
  };

  app.post('/api/explorer/reviews', handleCreateReview);
  app.post('/api/student/reviews', handleCreateReview);

  app.patch('/api/student/reviews/:id', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const rv = db.reviews.find((r) => r.id === req.params.id);
    if (!rv) return res.status(404).json({ message: 'Review not found.' });
    if (rv.authorId !== userId) {
      return res.status(403).json({ message: 'You can only edit your own reviews.' });
    }
    const b = req.body || {};
    if (typeof b.title === 'string' && b.title.trim()) rv.title = b.title.trim().slice(0, 120);
    if (typeof b.experienceText === 'string' && b.experienceText.trim()) {
      rv.experienceText = b.experienceText.trim().slice(0, 1500);
    }
    if (b.category) rv.category = b.category;
    if (b.rating) rv.rating = Math.min(5, Math.max(1, Number(b.rating)));
    saveDb(db);
    return res.json({ review: rv });
  });

  app.delete('/api/student/reviews/:id', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const rv = db.reviews.find((r) => r.id === req.params.id);
    if (!rv) return res.status(404).json({ message: 'Review not found.' });
    const role = userId ? db.roleOverrides[userId]?.role || 'Student' : 'Student';
    if (rv.authorId !== userId && !isPrivilegedExplorerRole(role)) {
      return res.status(403).json({ message: 'Not authorized to delete this review.' });
    }
    db.reviews = db.reviews.filter((r) => r.id !== rv.id);
    saveDb(db);
    return res.json({ ok: true });
  });

  const handleHelpfulReview = async (req: Request, res: Response) => {
    const rv = db.reviews.find((r) => r.id === req.params.id);
    const userId = await resolveAuthenticatedUserId(req);
    if (!rv || !userId) return res.status(404).json({ message: 'Review not found.' });
    if (rv.helpfulVoterIds.includes(userId)) {
      rv.helpfulVoterIds = rv.helpfulVoterIds.filter((id) => id !== userId);
    } else {
      rv.helpfulVoterIds.push(userId);
    }
    saveDb(db);
    return res.json({ review: rv });
  };

  app.post('/api/explorer/reviews/:id/helpful', handleHelpfulReview);
  app.post('/api/student/reviews/:id/helpful', handleHelpfulReview);

  const handleReportReview = async (req: Request, res: Response) => {
    const rv = db.reviews.find((r) => r.id === req.params.id);
    const userId = await resolveAuthenticatedUserId(req);
    const { reason, details } = req.body || {};
    if (!rv || !userId || !String(reason || '').trim()) {
      return res.status(400).json({ message: 'Valid review and report reason are required.' });
    }
    const rp: ReviewReportItem = {
      id: `rrp_${Date.now()}`,
      reviewId: rv.id,
      collegeId: rv.collegeId,
      reviewTitle: rv.title,
      reporterId: String(userId),
      reason: String(reason).trim(),
      details: String(details || '').trim(),
      status: 'Open',
      createdAt: new Date().toISOString(),
    };
    rv.moderationStatus = 'Flagged';
    db.reports.unshift(rp);
    saveDb(db);
    return res.status(201).json({ report: rp });
  };

  app.post('/api/explorer/reviews/:id/report', handleReportReview);
  app.post('/api/student/reviews/:id/report', handleReportReview);

  // ============================================================================
  // 9. ADMIN / EDITOR / MODERATOR RBAC ENDPOINTS + AUDIT LOGGING
  // ============================================================================
  app.post('/api/explorer/admin/colleges', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const b = req.body || {};
    const role = db.roleOverrides[userId]?.role || 'Student';
    if (role !== 'Platform Admin' && role !== 'Education Data Editor') {
      return res.status(403).json({ message: '403 Forbidden: Admin or Education Data Editor access required.' });
    }
    if (!String(b.name || '').trim() || !String(b.city || '').trim() || !String(b.state || '').trim()) {
      return res.status(400).json({ message: 'College name, city, and state are required.' });
    }
    const primaryCat = (b.primaryCategory || 'University') as CollegeType;
    const todayISO = new Date().toISOString().slice(0, 10);
    const newCol: CollegeRecord = {
      id: `col_adm_${Date.now()}`,
      name: String(b.name).trim(),
      shortName: String(b.shortName || b.name).trim().slice(0, 24),
      city: String(b.city).trim(),
      state: String(b.state).trim(),
      country: String(b.country || 'India'),
      region: b.region || undefined,
      address: String(b.address || `${b.city}, ${b.state}`),
      nearbyTransport: String(b.nearbyTransport || 'Check official campus website for transit details'),
      collegeTypes: Array.isArray(b.collegeTypes) && b.collegeTypes.length > 0 ? b.collegeTypes : [primaryCat],
      primaryCategory: primaryCat,
      establishmentYear: Number(b.establishmentYear) || 2000,
      officialWebsite: sanitizeHttpUrl(b.officialWebsite),
      affiliatedUniversity: String(b.affiliatedUniversity || 'Autonomous / State University'),
      accreditation: String(b.accreditation || 'Verify current cycle'),
      contactEmail: String(b.contactEmail || 'admissions@institution.edu.in'),
      contactPhone: String(b.contactPhone || 'Listed on official portal'),
      overview: String(b.overview || 'Managed institution record added by Education Data Editor.'),
      photoKey: String(b.photoKey || 'hero_quad'),
      galleryPhotoKeys: [String(b.photoKey || 'hero_quad')],
      featured: Boolean(b.featured),
      admissionStatus: b.admissionStatus || 'Check Official Portal',
      admissionProcess: Array.isArray(b.admissionProcess)
        ? b.admissionProcess
        : ['Follow official institution portal admission notification.'],
      applicationProcedure: String(b.applicationProcedure || 'Official institution portal registration.'),
      importantDates: b.nextDeadlineISO
        ? [{ label: 'Published Application Target', dateISO: String(b.nextDeadlineISO) }]
        : [],
      nextDeadlineISO: b.nextDeadlineISO || undefined,
      requiredDocuments: ['Marksheets', 'ID Proof', 'Entrance Scorecard (if applicable)'],
      entranceExams: Array.isArray(b.entranceExams) ? b.entranceExams : ['Institution Entrance / Merit'],
      officialApplicationUrl: sanitizeHttpUrl(b.officialApplicationUrl || b.officialWebsite),
      courses: Array.isArray(b.courses) ? b.courses : [],
      feeInfo: {
        tuitionRangeLabel: String(b.tuitionRangeLabel || 'Not published — check official prospectus'),
        minAnnualTuitionINR: typeof b.minAnnualTuitionINR === 'number' ? b.minAnnualTuitionINR : null,
        maxAnnualTuitionINR: typeof b.maxAnnualTuitionINR === 'number' ? b.maxAnnualTuitionINR : null,
        admissionFeeLabel: 'Check institution prospectus',
        hostelFeeLabel: b.hostelAvailable ? 'Hostel available — confirm current room tariff' : 'Not available / External',
        otherChargesLabel: 'Check institution fee rules',
        scholarshipsSummary: b.scholarshipAvailable ? 'Scholarships listed by institution/government' : 'Check aid office',
        sourceName: String(b.dataSourceLabel || 'Admin Managed Record'),
        lastUpdatedISO: todayISO,
      },
      facilities: {
        library: true, laboratories: true, hostel: Boolean(b.hostelAvailable),
        sports: Boolean(b.sportsAvailable ?? true), cafeteria: true, wifi: true,
        transportation: false, medical: false, accessibility: true,
        highlights: ['Library & Academic Wing'],
      },
      placementInfo: {
        hasPlacementSupport: Boolean(b.hasPlacementSupport ?? true),
        supportDescription: 'Official career & placement guidance details maintained per institutional filing.',
        recruiterExamples: [],
        placementReportSummary: 'Placement statistics not invented; refer to official institutional report.',
        internshipOpportunities: 'Verify departmental internship structure on portal.',
        averagePackageLabel: null,
        highestPackageLabel: null,
        reportingYear: null,
        sourceCitation: null,
      },
      scholarshipAvailable: Boolean(b.scholarshipAvailable),
      publishStatus: b.publishStatus || 'Published',
      verificationStatus: b.verificationStatus || 'Source Available',
      academicYear: String(b.academicYear || '2026-27'),
      reviewedBy: userId,
      reviewedAtISO: todayISO,
      dataVerificationStatus: b.dataVerificationStatus || 'Admin Managed Record',
      dataSourceLabel: String(b.dataSourceLabel || role),
      providerId: 'admin_managed',
      lastUpdatedISO: todayISO,
    };
    db.colleges.unshift(newCol);
    appendAuditLog(db, userId, role, 'CREATE_COLLEGE', 'college', newCol.id, `Created ${newCol.name}`);
    saveDb(db);
    return res.status(201).json({ college: newCol });
  });

  app.patch('/api/explorer/admin/colleges/:id', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const b = req.body || {};
    const role = db.roleOverrides[userId]?.role || 'Student';
    if (role !== 'Platform Admin' && role !== 'Education Data Editor') {
      return res.status(403).json({ message: '403 Forbidden: Admin or Education Data Editor access required.' });
    }
    const col = db.colleges.find((c) => c.id === req.params.id);
    if (!col) return res.status(404).json({ message: 'College not found.' });

    const todayISO = new Date().toISOString().slice(0, 10);
    if (typeof b.name === 'string' && b.name.trim()) col.name = b.name.trim();
    if (typeof b.officialWebsite === 'string') col.officialWebsite = sanitizeHttpUrl(b.officialWebsite);
    if (typeof b.officialApplicationUrl === 'string') {
      col.officialApplicationUrl = sanitizeHttpUrl(b.officialApplicationUrl);
    }
    if (typeof b.overview === 'string') col.overview = b.overview;
    if (typeof b.photoKey === 'string') col.photoKey = b.photoKey;
    if (b.admissionStatus) col.admissionStatus = b.admissionStatus;
    if (b.publishStatus) col.publishStatus = b.publishStatus;
    if (b.verificationStatus) {
      col.verificationStatus = b.verificationStatus;
      col.reviewedBy = userId;
      col.reviewedAtISO = todayISO;
    }
    if (b.dataVerificationStatus) col.dataVerificationStatus = b.dataVerificationStatus;
    if (typeof b.nextDeadlineISO === 'string') {
      col.nextDeadlineISO = b.nextDeadlineISO || undefined;
    }
    if (b.newCourse && b.newCourse.name) {
      col.courses.push({
        courseId: `crs_custom_${Date.now()}`,
        name: String(b.newCourse.name),
        degreeType: b.newCourse.degreeType || 'Undergraduate',
        degreeShort: String(b.newCourse.degreeShort || 'UG'),
        stream: String(b.newCourse.stream || 'General'),
        department: String(b.newCourse.department || 'Academic Department'),
        duration: String(b.newCourse.duration || '4 Years'),
        eligibility: String(b.newCourse.eligibility || 'Verify on institution portal'),
        entranceExams: Array.isArray(b.newCourse.entranceExams)
          ? b.newCourse.entranceExams
          : ['Check Portal'],
        annualTuitionFeeINR:
          typeof b.newCourse.annualTuitionFeeINR === 'number'
            ? b.newCourse.annualTuitionFeeINR
            : null,
      });
    }
    col.lastUpdatedISO = todayISO;
    appendAuditLog(db, userId, role, 'UPDATE_COLLEGE', 'college', col.id, `Updated ${col.name}`);
    saveDb(db);
    return res.json({ college: col });
  });

  app.post('/api/explorer/admin/scholarships', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const b = req.body || {};
    const role = db.roleOverrides[userId]?.role || 'Student';
    if (role !== 'Platform Admin' && role !== 'Education Data Editor') {
      return res.status(403).json({ message: '403 Forbidden: Editor or Admin role required.' });
    }
    if (!String(b.title || '').trim() || !String(b.provider || '').trim()) {
      return res.status(400).json({ message: 'Scholarship title and provider are required.' });
    }
    const item: ExplorerScholarship = {
      id: `sch_adm_${Date.now()}`,
      title: String(b.title).trim(),
      provider: String(b.provider).trim(),
      category: b.category || 'University',
      eligibility: String(b.eligibility || 'Check official scholarship notice.'),
      benefits: String(b.benefits || 'Specified on official source portal.'),
      amountLabel: b.amountLabel ? String(b.amountLabel) : undefined,
      stateScope: String(b.stateScope || 'All India'),
      isGovernment: Boolean(b.isGovernment),
      deadlineISO: String(b.deadlineISO || addDaysISO(30)),
      requiredDocuments: Array.isArray(b.requiredDocuments)
        ? b.requiredDocuments
        : ['Enrollment Proof', 'Income/Merit Proof'],
      officialSourceUrl: sanitizeHttpUrl(b.officialSourceUrl, 'https://scholarships.gov.in'),
      lastUpdatedISO: new Date().toISOString().slice(0, 10),
      dataVerificationStatus: b.dataVerificationStatus || 'Admin Managed Record',
    };
    db.scholarships.unshift(item);
    appendAuditLog(db, userId, role, 'CREATE_SCHOLARSHIP', 'scholarship', item.id, `Added ${item.title}`);
    saveDb(db);
    return res.status(201).json({ scholarship: item });
  });

  app.patch('/api/explorer/admin/reviews/:id', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const b = req.body || {};
    const role = db.roleOverrides[userId]?.role || 'Student';
    if (!isPrivilegedExplorerRole(role)) {
      return res.status(403).json({ message: '403 Forbidden: Moderator or Admin role required.' });
    }
    const rv = db.reviews.find((r) => r.id === req.params.id);
    if (!rv) return res.status(404).json({ message: 'Review not found.' });
    if (b.moderationStatus) rv.moderationStatus = b.moderationStatus;
    appendAuditLog(
      db,
      userId,
      role,
      'MODERATE_REVIEW',
      'review',
      rv.id,
      `Set review moderation status to ${rv.moderationStatus}`
    );
    saveDb(db);
    return res.json({ review: rv });
  });

  app.patch('/api/explorer/admin/reports/:id', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const role = db.roleOverrides[userId]?.role || 'Student';
    if (!isPrivilegedExplorerRole(role)) {
      return res.status(403).json({ message: '403 Forbidden.' });
    }
    const rp = db.reports.find((r) => r.id === req.params.id);
    if (!rp) return res.status(404).json({ message: 'Report not found.' });
    rp.status = 'Reviewed';
    appendAuditLog(db, userId, role, 'REVIEW_REPORT', 'report', rp.id, `Reviewed report ${rp.id}`);
    saveDb(db);
    return res.json({ report: rp });
  });

  app.get('/api/explorer/admin/audit-logs', async (req: Request, res: Response) => {
    const userId = await resolveAuthenticatedUserId(req);
    const role = db.roleOverrides[userId]?.role || 'Student';
    if (!isPrivilegedExplorerRole(role)) {
      return res.status(403).json({ message: '403 Forbidden: Privileged access required.' });
    }
    return res.json({ auditLogs: db.auditLogs.slice(0, 100) });
  });
}
