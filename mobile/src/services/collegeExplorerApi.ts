import AsyncStorage from '@react-native-async-storage/async-storage';
import API_BASE_URL from '../config/api';
import type {
  AdmissionTrackerEntry,
  AdmissionUpdateItem,
  CareerCourseGuide,
  CollegeRecord,
  CollegeReview,
  ComparisonHistoryItem,
  EntranceExamProfile,
  ExplorerAuditLog,
  ExplorerRole,
  ExplorerScholarship,
  ReviewCategory,
  ReviewReportItem,
  SavedCollegeEntry,
  ScholarshipApplicationStatus,
  ScholarshipStatusEntry,
  ShortlistCollection,
  StandaloneCourse,
  StudentPreferences,
  TrackerApplicationStatus,
} from '../../../src/types/collegeExplorer';

const CACHE_STORAGE_KEY = '@kampus_college_explorer_public_cache_v2';

export interface ExplorerBootstrapData {
  isOfflineCache?: boolean;
  cachedAtISO?: string;
  providerInfo: { id: string; name: string; isVerifiedOfficialFeed: boolean } | null;
  colleges: CollegeRecord[];
  courses: StandaloneCourse[];
  scholarships: ExplorerScholarship[];
  admissionUpdates: AdmissionUpdateItem[];
  exams: EntranceExamProfile[];
  careerGuides: CareerCourseGuide[];
  reviews: CollegeReview[];
  reports: ReviewReportItem[];
  auditLogs: ExplorerAuditLog[];
  recentlyViewedIds: string[];
  recentSearches: string[];
  popularSearches: string[];
  collections: ShortlistCollection[];
  savedColleges: SavedCollegeEntry[];
  preferences: StudentPreferences | null;
  scholarshipStatuses: ScholarshipStatusEntry[];
  admissions: AdmissionTrackerEntry[];
  comparisonHistory: ComparisonHistoryItem[];
  roleInfo: { role: ExplorerRole; label: string | null };
  crossModule: {
    isKampusIdVerified: boolean;
    kampusIdNumber: string | null;
    careerTargetRoles: string[];
  };
}

export interface SearchCollegesParams {
  q?: string;
  state?: string;
  city?: string;
  district?: string;
  region?: string;
  type?: string;
  course?: string;
  degree?: string;
  stream?: string;
  exam?: string;
  minFee?: number | null;
  maxFee?: number | null;
  hostel?: boolean;
  scholarship?: boolean;
  facility?: string;
  admissionStatus?: string;
  sortBy?: 'relevance' | 'name-asc' | 'fees-asc' | 'fees-desc' | 'nirf' | 'recently-updated';
  page?: number;
  limit?: number;
}

export interface RecommendationResponse {
  engineMode: 'ai-enhanced' | 'rule-based';
  aiSummary: string | null;
  preferencesUsed: StudentPreferences;
  categories: {
    bestMatches: Array<{ college: CollegeRecord; score: number; reasons: string[] }>;
    budgetFriendly: Array<{ college: CollegeRecord; reasons: string[] }>;
    locationMatches: Array<{ college: CollegeRecord; reasons: string[] }>;
    courseMatches: Array<{ college: CollegeRecord; reasons: string[] }>;
    scholarshipOptions: Array<{ college: CollegeRecord; reasons: string[] }>;
    governmentMatches: Array<{ college: CollegeRecord; reasons: string[] }>;
    alternativeOptions: Array<{ college: CollegeRecord; reasons: string[] }>;
  };
  disclaimer: string;
}

export interface EligibilityCheckResponse {
  status: 'Meets Published Criteria' | 'Does Not Meet Published Criteria' | 'Insufficient Information';
  collegeName?: string;
  courseName?: string;
  publishedCriteria: string;
  acceptedExams?: string[];
  satisfied: string[];
  notSatisfied: string[];
  missingInformation: string[];
  officialReference: string;
  lastUpdatedISO: string;
  disclaimer: string;
}

const PHOTO_URL_MAP: Record<string, string> = {
  tech_campus: 'https://images.unsplash.com/photo-1562774053-701939374585?w=800&auto=format&fit=crop&q=80',
  medical_campus: 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=800&auto=format&fit=crop&q=80',
  management_campus: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?w=800&auto=format&fit=crop&q=80',
  arts_heritage: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=800&auto=format&fit=crop&q=80',
  pharmacy_research: 'https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?w=800&auto=format&fit=crop&q=80',
  law_library: 'https://images.unsplash.com/photo-1505664194779-8beaceb93744?w=800&auto=format&fit=crop&q=80',
  hackathon_center: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=800&auto=format&fit=crop&q=80',
  stem_lab: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=800&auto=format&fit=crop&q=80',
  library_desk: 'https://images.unsplash.com/photo-1521587760476-6c12a4b040da?w=800&auto=format&fit=crop&q=80',
  seminar_hall: 'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?w=800&auto=format&fit=crop&q=80',
  hero_quad: 'https://images.unsplash.com/photo-1592280771190-3e2e4d571952?w=800&auto=format&fit=crop&q=80',
  campus_life: 'https://images.unsplash.com/photo-1523580494863-6f3031224c94?w=800&auto=format&fit=crop&q=80',
};

export function resolveMobileCollegePhoto(photoKey?: string): string {
  if (!photoKey) return PHOTO_URL_MAP.hero_quad;
  if (photoKey.startsWith('https://') || photoKey.startsWith('http://')) return photoKey;
  return PHOTO_URL_MAP[photoKey] || PHOTO_URL_MAP.hero_quad;
}

export function formatINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return 'Not published';
  }
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

function getHeaders(token?: string | null, userId?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (userId) headers['x-user-id'] = userId;
  return headers;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 8000
): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

export const collegeExplorerApi = {
  async bootstrap(
    token?: string | null,
    userId?: string | null
  ): Promise<ExplorerBootstrapData> {
    try {
      const res = await fetchWithTimeout(`${API_BASE_URL}/api/explorer/bootstrap`, {
        method: 'POST',
        headers: getHeaders(token, userId),
        body: JSON.stringify({ userId: userId || 'student_guest' }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data: ExplorerBootstrapData = await res.json();
      // Cache public non-sensitive discovery arrays only
      AsyncStorage.setItem(
        CACHE_STORAGE_KEY,
        JSON.stringify({
          cachedAtISO: new Date().toISOString(),
          providerInfo: data.providerInfo,
          colleges: data.colleges,
          courses: data.courses,
          scholarships: data.scholarships,
          exams: data.exams,
          careerGuides: data.careerGuides,
        })
      ).catch(() => {});
      return data;
    } catch (err) {
      // Load cached public snapshot if network offline / unreachable
      const rawCache = await AsyncStorage.getItem(CACHE_STORAGE_KEY).catch(() => null);
      if (rawCache) {
        const parsed = JSON.parse(rawCache);
        return {
          isOfflineCache: true,
          cachedAtISO: parsed.cachedAtISO,
          providerInfo: parsed.providerInfo || null,
          colleges: parsed.colleges || [],
          courses: parsed.courses || [],
          scholarships: parsed.scholarships || [],
          admissionUpdates: [],
          exams: parsed.exams || [],
          careerGuides: parsed.careerGuides || [],
          reviews: [],
          reports: [],
          auditLogs: [],
          recentlyViewedIds: [],
          recentSearches: [],
          popularSearches: ['Computer Science', 'Engineering', 'MBBS', 'MBA'],
          collections: [],
          savedColleges: [],
          preferences: null,
          scholarshipStatuses: [],
          admissions: [],
          comparisonHistory: [],
          roleInfo: { role: 'Student', label: null },
          crossModule: {
            isKampusIdVerified: false,
            kampusIdNumber: null,
            careerTargetRoles: [],
          },
        };
      }
      throw err;
    }
  },

  async searchColleges(
    params: SearchCollegesParams,
    token?: string | null,
    userId?: string | null
  ): Promise<{
    colleges: CollegeRecord[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    popularSearches: string[];
  }> {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 'all' && v !== false) {
        qs.append(k, String(v));
      }
    });
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/colleges/search?${qs.toString()}`,
      { headers: getHeaders(token, userId) }
    );
    if (!res.ok) throw new Error(`Search failed (HTTP ${res.status})`);
    return res.json();
  },

  async markViewed(
    collegeId: string,
    token?: string | null,
    userId?: string | null
  ): Promise<string[]> {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/explorer/viewed`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, collegeId }),
    });
    if (!res.ok) return [];
    const json = await res.json();
    return json.recentlyViewedIds || [];
  },

  async toggleSaveCollege(
    payload: {
      collegeId: string;
      action?: 'save' | 'remove';
      collectionName?: string;
      personalNote?: string;
    },
    token?: string | null,
    userId?: string | null
  ): Promise<SavedCollegeEntry[]> {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/student/saved-colleges`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...payload }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Unable to update saved college.');
    }
    const json = await res.json();
    return json.savedColleges || [];
  },

  async createCollection(
    name: string,
    token?: string | null,
    userId?: string | null
  ): Promise<ShortlistCollection[]> {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/explorer/collections`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, name }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Unable to create shortlist folder.');
    return json.collections || [];
  },

  async saveComparison(
    collegeIds: string[],
    title: string | undefined,
    token?: string | null,
    userId?: string | null
  ): Promise<{ comparison: ComparisonHistoryItem; history: ComparisonHistoryItem[] }> {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/student/comparisons`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, collegeIds, title }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Could not save comparison.');
    return json;
  },

  async savePreferences(
    preferences: Partial<StudentPreferences>,
    token?: string | null,
    userId?: string | null
  ): Promise<StudentPreferences> {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/student/preferences`, {
      method: 'PUT',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...preferences }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to save preferences.');
    return json.preferences;
  },

  async getRecommendations(
    preferences: Partial<StudentPreferences>,
    includeAiSummary: boolean,
    token?: string | null,
    userId?: string | null
  ): Promise<RecommendationResponse> {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/student/recommendations`,
      {
        method: 'POST',
        headers: getHeaders(token, userId),
        body: JSON.stringify({ userId, preferences, includeAiSummary }),
      },
      12000
    );
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Unable to generate recommendations.');
    return json;
  },

  async checkEligibility(
    payload: {
      collegeId: string;
      courseName?: string;
      qualification: string;
      examName: string;
      percentage: string;
    },
    token?: string | null,
    userId?: string | null
  ): Promise<EligibilityCheckResponse> {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/student/eligibility`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...payload }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Eligibility check failed.');
    return json;
  },

  async updateScholarshipStatus(
    scholarshipId: string,
    status: ScholarshipApplicationStatus,
    notes: string | undefined,
    token?: string | null,
    userId?: string | null
  ): Promise<ScholarshipStatusEntry[]> {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/student/scholarships/${scholarshipId}/status`,
      {
        method: 'POST',
        headers: getHeaders(token, userId),
        body: JSON.stringify({ userId, status, notes }),
      }
    );
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to update scholarship status.');
    return json.statuses || [];
  },

  async addAdmissionPlan(
    payload: {
      collegeId: string;
      courseName?: string;
      status?: TrackerApplicationStatus;
      deadlineISO?: string;
      notes?: string;
    },
    token?: string | null,
    userId?: string | null
  ): Promise<AdmissionTrackerEntry> {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/student/admission-planner`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...payload }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to add admission plan.');
    return json.entry;
  },

  async updateAdmissionPlan(
    id: string,
    patch: Partial<AdmissionTrackerEntry>,
    token?: string | null,
    userId?: string | null
  ): Promise<AdmissionTrackerEntry> {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/student/admission-planner/${id}`, {
      method: 'PUT',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...patch }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to update plan.');
    return json.entry;
  },

  async deleteAdmissionPlan(
    id: string,
    token?: string | null,
    userId?: string | null
  ): Promise<void> {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/student/admission-planner/${id}?userId=${encodeURIComponent(userId || '')}`,
      {
        method: 'DELETE',
        headers: getHeaders(token, userId),
      }
    );
    if (!res.ok) throw new Error('Failed to delete admission record.');
  },

  async scheduleReminderNotification(
    payload: { title: string; collegeName: string; dateISO: string; notes?: string },
    token?: string | null,
    userId?: string | null
  ): Promise<{ ok: boolean; message: string }> {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/student/notifications/deadline-reminder`,
      {
        method: 'POST',
        headers: getHeaders(token, userId),
        body: JSON.stringify({ userId, ...payload }),
      }
    );
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Could not schedule reminder.');
    return json;
  },

  async uploadAdmissionDoc(
    payload: { fileName: string; mimeType: string; base64Data: string },
    token?: string | null,
    userId?: string | null
  ): Promise<{ id: string; fileName: string; url: string; sizeBytes: number }> {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/explorer/upload-doc`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...payload }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Document upload failed.');
    return json.doc;
  },

  async submitReview(
    payload: {
      collegeId: string;
      authorName: string;
      category: ReviewCategory;
      rating: number;
      title: string;
      experienceText: string;
    },
    token?: string | null,
    userId?: string | null
  ): Promise<CollegeReview> {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/student/reviews`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...payload }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Review submission failed.');
    return json.review;
  },

  async deleteOwnReview(
    reviewId: string,
    token?: string | null,
    userId?: string | null
  ): Promise<void> {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/student/reviews/${reviewId}?userId=${encodeURIComponent(userId || '')}`,
      {
        method: 'DELETE',
        headers: getHeaders(token, userId),
      }
    );
    if (!res.ok) throw new Error('Unable to delete review.');
  },

  async toggleHelpfulReview(
    reviewId: string,
    token?: string | null,
    userId?: string | null
  ): Promise<CollegeReview> {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/student/reviews/${reviewId}/helpful`,
      {
        method: 'POST',
        headers: getHeaders(token, userId),
        body: JSON.stringify({ userId }),
      }
    );
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed.');
    return json.review;
  },

  async reportReview(
    reviewId: string,
    reason: string,
    details: string,
    token?: string | null,
    userId?: string | null
  ): Promise<void> {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/student/reviews/${reviewId}/report`,
      {
        method: 'POST',
        headers: getHeaders(token, userId),
        body: JSON.stringify({ userId, reason, details }),
      }
    );
    if (!res.ok) throw new Error('Could not submit report.');
  },

  async clearSearchHistory(
    token?: string | null,
    userId?: string | null
  ): Promise<void> {
    await fetchWithTimeout(
      `${API_BASE_URL}/api/student/search-history?userId=${encodeURIComponent(userId || '')}`,
      {
        method: 'DELETE',
        headers: getHeaders(token, userId),
      }
    );
  },

  async switchRoleSession(
    passkey: string | undefined,
    revert: boolean | undefined,
    token?: string | null,
    userId?: string | null
  ): Promise<{ role: ExplorerRole; label: string | null }> {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/explorer/auth/role-session`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, passkey, revert }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Role switch failed.');
    return json.roleInfo;
  },

  async adminAddCollege(
    payload: Partial<CollegeRecord> & {
      tuitionRangeLabel?: string;
      minAnnualTuitionINR?: number | null;
      hostelAvailable?: boolean;
    },
    token?: string | null,
    userId?: string | null
  ): Promise<CollegeRecord> {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/explorer/admin/colleges`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...payload }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Could not add college.');
    return json.college;
  },

  async adminUpdateCollege(
    id: string,
    patch: Partial<CollegeRecord>,
    token?: string | null,
    userId?: string | null
  ): Promise<CollegeRecord> {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/explorer/admin/colleges/${id}`, {
      method: 'PATCH',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...patch }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Could not update college.');
    return json.college;
  },
};
