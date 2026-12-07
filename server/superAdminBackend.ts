import crypto from 'crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { ModuleStorage, getRegisteredModule } from '../database/moduleStorage.ts';
import { query, isDatabaseConnected } from '../database/db.ts';
import { registerAdminSessionValidator } from './middleware/auth.ts';
import {
  ALL_AI_PROVIDERS,
  getGroqApiKey,
  getOpenAiApiKey,
  type AiProviderId,
} from './aiProviderRouter.ts';
import {
  getKampusAiAdminSnapshot,
  resetKampusAiCircuits,
  testKampusAiAdminProvider,
  updateKampusAiAdminSettings,
} from './kampusAiBackend.ts';
import type {
  AcademicCourseRecord,
  AcademicResourceRecord,
  AcademicSubjectRecord,
  AdCampaignRecord,
  AdminLoginEvent,
  AdminPermission,
  AdminRoleDefinition,
  AdminRoleId,
  AdminSessionRecord,
  AdminSupportTicket,
  AdminTeamMember,
  AdminUserRecord,
  AuditLogEntry,
  BackupRecord,
  CmsPage,
  HomepageSectionConfig,
  HomepageVersion,
  IntegrationStatusItem,
  ManagedFeatureConfig,
  MediaAssetRecord,
  NavigationConfig,
  PublicPlatformConfig,
  SystemHealthSnapshot,
  UnifiedContentItem,
  WebsiteConfig,
  WebsiteConfigVersion,
  AppReleaseAdoption,
  AppReleaseRecord,
} from '../src/types/superAdmin.ts';
import { verifyBearerToken } from './middleware/auth.ts';

interface StoredAdminCredential {
  adminId: string;
  passwordSalt: string;
  passwordHash: string;
}

interface SuperAdminDatabase {
  tokenSecret: string;
  roles: AdminRoleDefinition[];
  teamMembers: AdminTeamMember[];
  credentials: StoredAdminCredential[];
  sessions: AdminSessionRecord[];
  loginEvents: AdminLoginEvent[];
  websiteConfig: WebsiteConfig;
  websiteVersions: WebsiteConfigVersion[];
  homepageDraft: HomepageSectionConfig[];
  homepagePublished: HomepageSectionConfig[];
  homepageVersions: HomepageVersion[];
  pages: CmsPage[];
  navigation: NavigationConfig;
  features: ManagedFeatureConfig[];
  suspendedUserIds: string[];
  userNotes: Record<string, Array<{ id: string; author: string; note: string; createdAt: string }>>;
  academicSubjects: AcademicSubjectRecord[];
  academicCourses: AcademicCourseRecord[];
  academicResources: AcademicResourceRecord[];
  academicStreams: string[];
  communityRules: {
    requireVerifiedForLinks: boolean;
    autoFlagThreshold: number;
    allowAnonymousVoice: boolean;
    blockedKeywords: string[];
    pinnedNotice: string;
  };
  contentStatusOverrides: Record<string, { status: UnifiedContentItem['status']; featured: boolean }>;
  marketRules: {
    maxActiveListingsPerStudent: number;
    requireCollegeVerification: boolean;
    prohibitedKeywords: string[];
    escrowGuidance: string;
  };
  notificationPolicies: {
    enableBroadcasts: boolean;
    dailyDigestHour: string;
    retentionDays: number;
    templates: Array<{ id: string; name: string; category: string; titleTemplate: string; bodyTemplate: string }>;
  };
  ads: AdCampaignRecord[];
  mediaAssets: MediaAssetRecord[];
  supportTickets: AdminSupportTicket[];
  auditLogs: AuditLogEntry[];
  backups: BackupRecord[];
  appReleases: AppReleaseRecord[];
  appReleaseAdoptions: AppReleaseAdoption[];
  configVersion?: number;
  contentVersion?: number;
  retentionConfig: {
    auditLogDays: number;
    resolvedTicketDays: number;
    backupRetentionCount: number;
  };
}

const DB_PATH = path.join(process.cwd(), '.kampus_super_admin_db.json');
const MEDIA_DIR = path.join(process.cwd(), '.kampus_admin_media');
const BACKUP_DIR = path.join(process.cwd(), '.kampus_backups');

const STORE_PATHS: Record<string, string> = {
  account: path.join(process.cwd(), '.kampus_account_db.json'),
  campusLife: path.join(process.cwd(), '.kampus_campus_life_db.json'),
  campusPulse: path.join(process.cwd(), '.kampus_campus_pulse_db.json'),
  career: path.join(process.cwd(), '.kampus_career_db.json'),
  chat: path.join(process.cwd(), '.kampus_chat_db.json'),
  collegeExplorer: path.join(process.cwd(), '.kampus_college_explorer_db.json'),
  community: path.join(process.cwd(), '.kampus_community_db.json'),
  eventsClubs: path.join(process.cwd(), '.kampus_events_clubs_db.json'),
  kampusId: path.join(process.cwd(), '.kampus_kampus_id_db.json'),
  locker: path.join(process.cwd(), '.kampus_locker_db.json'),
  market: path.join(process.cwd(), '.kampus_market_db.json'),
  notifications: path.join(process.cwd(), '.kampus_notifications_db.json'),
  planner: path.join(process.cwd(), '.kampus_planner_db.json'),
  rewards: path.join(process.cwd(), '.kampus_rewards_db.json'),
  skillswap: path.join(process.cwd(), '.kampus_skillswap_db.json'),
  studentVoice: path.join(process.cwd(), '.kampus_student_voice_db.json'),
  studyhub: path.join(process.cwd(), '.kampus_studyhub_db.json'),
  studyRooms: path.join(process.cwd(), '.kampus_study_rooms_db.json'),
};

const ALL_PERMISSIONS: AdminPermission[] = [
  'view',
  'create',
  'edit',
  'delete',
  'approve',
  'publish',
  'export',
  'configure',
  'manage_users',
  'manage_permissions',
  'events.create',
  'events.update',
  'events.delete',
  'events.publish',
  'events.unpublish',
  'modules.create',
  'modules.update',
  'modules.delete',
  'modules.configure',
  'homepage.update',
  'homepage.publish',
  'users.read',
  'users.update',
  'users.suspend',
  'settings.read',
  'settings.update',
  'releases.create',
  'releases.publish',
  'releases.manage',
];

function readModuleStore<T = any>(moduleKey: string, fallbackPath: string, defaultObj: T): T {
  const mod = getRegisteredModule(moduleKey);
  if (mod) return mod.get() as T;
  return safeReadJson<T>(fallbackPath) || defaultObj;
}

function saveModuleStore(moduleKey: string, fallbackPath: string, data: any): void {
  const mod = getRegisteredModule(moduleKey);
  if (mod) {
    mod.saveSync(data);
  } else {
    writeJsonSafe(fallbackPath, data);
  }
}

function bumpPlatformVersion(db: SuperAdminDatabase, kind: 'config' | 'content' | 'both' = 'content'): void {
  if (kind === 'config' || kind === 'both') {
    db.configVersion = (db.configVersion || 1) + 1;
  }
  if (kind === 'content' || kind === 'both') {
    db.contentVersion = (db.contentVersion || 1) + 1;
  }
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function safeReadJson<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return null;
  }
}

function writeJsonSafe(filePath: string, data: unknown): void {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function ensureDir(dirPath: string): boolean {
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
    return true;
  } catch {
    return false;
  }
}

function defaultWebsiteConfig(): WebsiteConfig {
  const now = new Date().toISOString();
  return {
    siteName: 'KAMPUS',
    tagline: 'Your Student Life, Connected.',
    logoUrl: '/src/assets/images/rewards_campus_pass_1794643813947.jpg',
    faviconUrl: '',
    contactEmail: 'support@kampus.edu.in',
    supportPhone: '+91 22 4001 8800',
    footerDescription:
      'India’s unified academic operating system connecting coursework, AI tutoring, peer communities, campus passes, career drives, and verified student tools.',
    footerCopyright: 'KAMPUS Technologies. Student-First Architecture.',
    siteActive: true,
    maintenanceMode: false,
    maintenanceMessage:
      'KAMPUS is undergoing scheduled platform maintenance. Core academic records remain safe and will return shortly.',
    scheduledMaintenanceWindow: '',
    allowRegistration: true,
    allowLogin: true,
    publicAccess: true,
    primaryColor: '#A78332',
    navyColor: '#092653',
    accentColor: '#C9A44C',
    fontFamily: 'Plus Jakarta Sans',
    buttonStyle: 'rounded',
    borderRadiusScale: 'standard',
    layoutWidth: 'standard',
    navigationStyle: 'sidebar',
    defaultTheme: 'light',
    defaultLanguage: 'en',
    supportedLanguages: ['en', 'hi'],
    timezone: 'Asia/Kolkata',
    dateFormat: 'DD MMM YYYY',
    seoTitle: 'KAMPUS - Your Student Life, Connected',
    seoDescription:
      'All-in-One Student Super App with 21 connected modules for study notes, KAMPUS AI, planner, digital locker, career placements, and campus life.',
    ogImage: '/src/assets/images/hero_students_campus_1794449577723.jpg',
    updatedAt: now,
    updatedBy: 'System Seed',
  };
}

function defaultHomepageSections(): HomepageSectionConfig[] {
  return [
    {
      id: 'sec-hero',
      type: 'hero',
      label: 'Hero Section',
      visible: true,
      order: 1,
      heading: 'Your Student Life, Connected.',
      subheading: 'India’s All-in-One Collegiate Ecosystem',
      description:
        'Unifying study materials, KAMPUS AI tutoring, live campus circulars, career drives, digital vault, and student communities in one workspace.',
      imageUrl: '/src/assets/images/hero_students_campus_1794449577723.jpg',
      iconName: 'Compass',
      primaryCtaLabel: 'Explore KAMPUS',
      primaryCtaLink: '#explore-features',
      secondaryCtaLabel: 'Quick Search',
      secondaryCtaLink: 'action:search',
      backgroundTone: 'navy',
    },
    {
      id: 'sec-features',
      type: 'features',
      label: 'Feature Categories (21 Modules)',
      visible: true,
      order: 2,
      heading: 'Every Essential Student Tool, Unified',
      subheading: '21 Purpose-Built Modules',
      description:
        'Navigate seamlessly across Learn, Connect, Campus, Career, Market, Student Tools, and Account spaces.',
      imageUrl: '/src/assets/images/studyhub_desk_hero_1794549223041.jpg',
      iconName: 'Layers',
      primaryCtaLabel: 'Open Module',
      primaryCtaLink: '/learn/study-hub',
      secondaryCtaLabel: '',
      secondaryCtaLink: '',
      backgroundTone: 'default',
    },
    {
      id: 'sec-dashboard',
      type: 'dashboard',
      label: 'Student Dashboard Preview',
      visible: true,
      order: 3,
      heading: 'Your Academic Cockpit',
      subheading: 'Personalized Semester Snapshot',
      description:
        'Live syllabus pace, today’s lecture schedule, attendance safe-zone, and pending deadlines.',
      imageUrl: '/src/assets/images/study_algorithms_1794407583101.jpg',
      iconName: 'TrendingUp',
      primaryCtaLabel: 'Resume Lesson',
      primaryCtaLink: 'action:lesson',
      secondaryCtaLabel: 'Open Full Planner',
      secondaryCtaLink: '/tools/planner',
      backgroundTone: 'default',
    },
    {
      id: 'sec-ai-showcase',
      type: 'ai-showcase',
      label: 'KAMPUS AI Showcase',
      visible: true,
      order: 4,
      heading: 'Meet KAMPUS AI, Your 24/7 Academic Copilot',
      subheading: 'AI Study Companion',
      description:
        'Step-by-step proofs, note summarization, practice quizzes, and document intelligence tailored to your semester.',
      imageUrl: '/src/assets/images/ai_study_copilot_1794449593187.jpg',
      iconName: 'Sparkles',
      primaryCtaLabel: 'Open KAMPUS AI',
      primaryCtaLink: '/learn/kampus-ai',
      secondaryCtaLabel: '',
      secondaryCtaLink: '',
      backgroundTone: 'navy',
    },
    {
      id: 'sec-campus-life',
      type: 'campus-life',
      label: 'Campus Life Showcase',
      visible: true,
      order: 5,
      heading: 'Stay Synchronized With Campus Pulse',
      subheading: 'Vibrant Campus Community',
      description:
        'Official dean circulars, cultural fests, hackathons, student clubs, and hostel community channels.',
      imageUrl: '/src/assets/images/campus_life_activities_1794488255584.jpg',
      iconName: 'Calendar',
      primaryCtaLabel: 'Browse Events & Clubs',
      primaryCtaLink: '/campus/events-clubs',
      secondaryCtaLabel: 'Join Community',
      secondaryCtaLink: '/connect/community',
      backgroundTone: 'default',
    },
    {
      id: 'sec-career',
      type: 'career',
      label: 'Career & Placements Showcase',
      visible: true,
      order: 6,
      heading: 'Launch Your Engineering & Research Career',
      subheading: 'Career & Placements',
      description:
        'Verified summer internships, merit scholarships, mentorship workshops, and campus placement drives.',
      imageUrl: '/src/assets/images/career_students_workshop_1794488271245.jpg',
      iconName: 'Briefcase',
      primaryCtaLabel: 'Explore Career Portal',
      primaryCtaLink: '/career',
      secondaryCtaLabel: '',
      secondaryCtaLink: '',
      backgroundTone: 'default',
    },
    {
      id: 'sec-announcements',
      type: 'announcements',
      label: 'Official Announcements Strip',
      visible: false,
      order: 7,
      heading: 'Campus Announcements & Deadlines',
      subheading: 'Verified Notices',
      description: 'Official institution announcements published directly from KAMPUS Super Admin & Notification Center.',
      imageUrl: '/src/assets/images/notes_exchange_hero_1794550950819.jpg',
      iconName: 'Bell',
      primaryCtaLabel: 'View Notification Center',
      primaryCtaLink: '/account/notifications',
      secondaryCtaLabel: '',
      secondaryCtaLink: '',
      backgroundTone: 'blue',
    },
    {
      id: 'sec-featured-events',
      type: 'featured-events',
      label: 'Featured Events Spotlight',
      visible: false,
      order: 8,
      heading: 'Featured Campus Events & Symposia',
      subheading: 'Events & Clubs',
      description: 'Discover upcoming workshops, hackathons, and student club showcases across campus.',
      imageUrl: '/src/assets/images/events_cultural_fest_1794564537193.jpg',
      iconName: 'Calendar',
      primaryCtaLabel: 'All Events',
      primaryCtaLink: '/campus/events-clubs',
      secondaryCtaLabel: '',
      secondaryCtaLink: '',
      backgroundTone: 'default',
    },
    {
      id: 'sec-featured-colleges',
      type: 'featured-colleges',
      label: 'Featured Colleges Spotlight',
      visible: false,
      order: 9,
      heading: 'Explore Top Campuses & Departments',
      subheading: 'College Explorer',
      description: 'Compare verified campus directories, degree tracks, and academic facilities.',
      imageUrl: '/src/assets/images/college_iit_tech_campus_1794572775766.jpg',
      iconName: 'Building2',
      primaryCtaLabel: 'Open College Explorer',
      primaryCtaLink: '/campus/college-explorer',
      secondaryCtaLabel: '',
      secondaryCtaLink: '',
      backgroundTone: 'slate',
    },
    {
      id: 'sec-featured-market',
      type: 'featured-market',
      label: 'Featured Marketplace Items',
      visible: false,
      order: 10,
      heading: 'Peer-to-Peer Campus Marketplace',
      subheading: 'Zero Brokerage Student Exchange',
      description: 'Verified textbooks, calculators, cycles, and lab instruments shared safely within college.',
      imageUrl: '/src/assets/images/market_hero_student_desk_1794573425705.jpg',
      iconName: 'ShoppingBag',
      primaryCtaLabel: 'Browse Market',
      primaryCtaLink: '/market',
      secondaryCtaLabel: '',
      secondaryCtaLink: '',
      backgroundTone: 'default',
    },
    {
      id: 'sec-promo-banner',
      type: 'promo-banner',
      label: 'Promotional Highlight Banner',
      visible: false,
      order: 11,
      heading: 'Campus Academic Semester Drive',
      subheading: 'Platform Highlight',
      description: 'Complete your student profile and upload semester notes to unlock academic community recognition.',
      imageUrl: '/src/assets/images/rewards_study_pack_1794643814692.jpg',
      iconName: 'Award',
      primaryCtaLabel: 'Explore Rewards',
      primaryCtaLink: '/tools/rewards',
      secondaryCtaLabel: '',
      secondaryCtaLink: '',
      backgroundTone: 'amber',
    },
    {
      id: 'sec-footer',
      type: 'footer',
      label: 'Website Footer',
      visible: true,
      order: 12,
      heading: 'KAMPUS',
      subheading: 'Your Student Life, Connected.',
      description: 'Built for modern Indian universities with secure local-first data controls.',
      imageUrl: '',
      iconName: 'GraduationCap',
      primaryCtaLabel: '',
      primaryCtaLink: '',
      secondaryCtaLabel: '',
      secondaryCtaLink: '',
      backgroundTone: 'default',
    },
  ];
}

function defaultPages(): CmsPage[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'page-about',
      title: 'About KAMPUS',
      slug: 'about',
      pageType: 'about',
      status: 'Published',
      visibility: 'Public',
      seoTitle: 'About KAMPUS — Student Super App',
      seoDescription: 'Learn how KAMPUS unifies 21 student workflows into one connected academic platform.',
      coverImageUrl: '/src/assets/images/college_management_quad_1794572777420.jpg',
      updatedAt: now,
      updatedBy: 'Super Admin',
      publishedAt: now,
      blocks: [
        {
          id: 'blk-about-1',
          type: 'heading',
          title: 'Built Around the Real Student Journey',
        },
        {
          id: 'blk-about-2',
          type: 'paragraph',
          body: 'KAMPUS brings together coursework materials, AI academic guidance, peer study rooms, official campus circulars, career opportunities, and verified student identity passes inside a single cohesive workspace.',
        },
        {
          id: 'blk-about-3',
          type: 'card-grid',
          title: 'Platform Pillars',
          items: [
            { title: 'Academic Mastery', detail: 'Study Hub, KAMPUS AI, Notes Exchange, and Smart Planner.' },
            { title: 'Connected Campuses', detail: 'Campus Pulse, Events & Clubs, KAMPUS ID, and Student Voice.' },
            { title: 'Verified Trust', detail: 'Encrypted Digital Locker and role-governed data privacy.' },
          ],
        },
      ],
    },
    {
      id: 'page-privacy',
      title: 'Privacy Policy',
      slug: 'privacy',
      pageType: 'privacy',
      status: 'Published',
      visibility: 'Public',
      seoTitle: 'KAMPUS Privacy Policy',
      seoDescription: 'How KAMPUS protects student identity records, private Digital Locker files, and academic telemetry.',
      updatedAt: now,
      updatedBy: 'Super Admin',
      publishedAt: now,
      blocks: [
        { id: 'blk-priv-1', type: 'heading', title: 'Student Data & Digital Locker Protection' },
        {
          id: 'blk-priv-2',
          type: 'paragraph',
          body: 'Private files stored inside Digital Locker remain strictly isolated to your authenticated student account and are never exposed in administrative bulk exports.',
        },
      ],
    },
    {
      id: 'page-terms',
      title: 'Terms of Service',
      slug: 'terms',
      pageType: 'terms',
      status: 'Published',
      visibility: 'Public',
      seoTitle: 'KAMPUS Terms of Service',
      seoDescription: 'Community guidelines, academic integrity standards, and campus marketplace rules on KAMPUS.',
      updatedAt: now,
      updatedBy: 'Super Admin',
      publishedAt: now,
      blocks: [
        { id: 'blk-terms-1', type: 'heading', title: 'Academic Integrity & Community Conduct' },
        {
          id: 'blk-terms-2',
          type: 'paragraph',
          body: 'Students must uphold university honour codes when uploading notes, participating in SkillSwap, or listing items on KAMPUS Market.',
        },
      ],
    },
    {
      id: 'page-help',
      title: 'Help & Student Support',
      slug: 'help',
      pageType: 'help',
      status: 'Published',
      visibility: 'Public',
      seoTitle: 'KAMPUS Help Center',
      seoDescription: 'Frequently asked questions and support resources for KAMPUS modules.',
      updatedAt: now,
      updatedBy: 'Super Admin',
      publishedAt: now,
      blocks: [
        { id: 'blk-help-1', type: 'heading', title: 'Frequently Asked Questions' },
        {
          id: 'blk-help-2',
          type: 'faq',
          items: [
            { title: 'How do I verify my student account?', detail: 'Open KAMPUS ID or Onboarding to submit your enrollment ID for institutional verification.' },
            { title: 'Are my Digital Locker files private?', detail: 'Yes. Only files for which you explicitly generate a timed share link can be viewed externally.' },
          ],
        },
      ],
    },
    {
      id: 'page-contact',
      title: 'Contact KAMPUS',
      slug: 'contact',
      pageType: 'contact',
      status: 'Published',
      visibility: 'Public',
      seoTitle: 'Contact KAMPUS Administration',
      seoDescription: 'Reach KAMPUS campus coordinators and platform support.',
      updatedAt: now,
      updatedBy: 'Super Admin',
      publishedAt: now,
      blocks: [
        { id: 'blk-cnt-1', type: 'heading', title: 'Institutional & Student Support' },
        {
          id: 'blk-cnt-2',
          type: 'paragraph',
          body: 'Reach our support team via support@kampus.edu.in or submit an issue ticket from Account > Settings > Help & Support.',
        },
      ],
    },
  ];
}

function defaultNavigation(): NavigationConfig {
  return {
    headerMenu: [
      { id: 'hdr-home', label: 'Home', destination: '/', visible: true, order: 1, protected: true },
      { id: 'hdr-study', label: 'Study Hub', destination: '/learn/study-hub', visible: true, order: 2 },
      { id: 'hdr-ai', label: 'KAMPUS AI', destination: '/learn/kampus-ai', visible: true, order: 3 },
      { id: 'hdr-campus', label: 'Campus Pulse', destination: '/campus/campus-pulse', visible: true, order: 4 },
      { id: 'hdr-career', label: 'Career', destination: '/career', visible: true, order: 5 },
    ],
    sidebarCategories: [
      { id: 'sb-learn', label: 'LEARN', destination: '/learn/study-hub', visible: true, order: 1 },
      { id: 'sb-connect', label: 'CONNECT', destination: '/connect/community', visible: true, order: 2 },
      { id: 'sb-campus', label: 'CAMPUS', destination: '/campus/campus-pulse', visible: true, order: 3 },
      { id: 'sb-career', label: 'Career', destination: '/career', visible: true, order: 4 },
      { id: 'sb-market', label: 'KAMPUS Market', destination: '/market', visible: true, order: 5 },
      { id: 'sb-tools', label: 'STUDENT TOOLS', destination: '/tools/planner', visible: true, order: 6 },
      { id: 'sb-account', label: 'ACCOUNT', destination: '/account/settings', visible: true, order: 7, protected: true },
    ],
    dashboardQuickLinks: [
      { id: 'ql-planner', label: 'Open Planner', destination: '/tools/planner', visible: true, order: 1 },
      { id: 'ql-locker', label: 'Digital Locker', destination: '/tools/digital-locker', visible: true, order: 2 },
      { id: 'ql-rewards', label: 'KAMPUS Rewards', destination: '/tools/rewards', visible: true, order: 3 },
    ],
    footerAcademic: [
      { id: 'fa-study', label: 'Study Hub', destination: '/learn/study-hub', visible: true, order: 1 },
      { id: 'fa-ai', label: 'KAMPUS AI Assistant', destination: '/learn/kampus-ai', visible: true, order: 2 },
      { id: 'fa-notes', label: 'Notes Exchange', destination: '/learn/notes-exchange', visible: true, order: 3 },
      { id: 'fa-planner', label: 'Academic Planner', destination: '/tools/planner', visible: true, order: 4 },
      { id: 'fa-rooms', label: 'Live Study Rooms', destination: '/connect/study-rooms', visible: true, order: 5 },
    ],
    footerSupport: [
      { id: 'fs-about', label: 'About Us', destination: '/page/about', visible: true, order: 1 },
      { id: 'fs-help', label: 'Help & Support', destination: '/page/help', visible: true, order: 2 },
      { id: 'fs-privacy', label: 'Privacy Policy', destination: '/page/privacy', visible: true, order: 3, protected: true },
      { id: 'fs-terms', label: 'Terms of Service', destination: '/page/terms', visible: true, order: 4, protected: true },
      { id: 'fs-contact', label: 'Contact', destination: '/page/contact', visible: true, order: 5 },
    ],
    updatedAt: new Date().toISOString(),
  };
}

function defaultFeatures(): ManagedFeatureConfig[] {
  const specs: Array<{
    num: number;
    id: string;
    name: string;
    desc: string;
    icon: string;
    cat: ManagedFeatureConfig['category'];
    route: string;
    limits: Record<string, number | string>;
    settings: Record<string, string | number | boolean>;
  }> = [
    {
      num: 1,
      id: 'study-hub',
      name: 'Study Hub',
      desc: 'Course notes, previous year question papers, lecture summaries, and formula sheets.',
      icon: 'BookOpen',
      cat: 'learn',
      route: '/learn/study-hub',
      limits: { maxUploadSizeMb: 25, maxResourcesPerSubject: 100 },
      settings: { requireApprovalForPublicNotes: true, enableFormulaSheets: true, defaultView: 'subjects' },
    },
    {
      num: 2,
      id: 'kampus-ai',
      name: 'KAMPUS AI',
      desc: '24/7 personal academic copilot for problem solving, proofs, and document analysis.',
      icon: 'Sparkles',
      cat: 'learn',
      route: '/learn/kampus-ai',
      limits: { maxRequestsPerHour: 40, maxDocumentUploadMb: 10 },
      settings: { defaultModel: 'gemini-4-hydrogen', enforceAcademicIntegrityDisclaimer: true, allowDocumentUpload: true },
    },
    {
      num: 3,
      id: 'notes-exchange',
      name: 'Notes Exchange',
      desc: 'Peer-to-peer network to upload, review, and exchange verified handwritten notes.',
      icon: 'Share2',
      cat: 'learn',
      route: '/learn/notes-exchange',
      limits: { maxPdfMb: 20, maxBountyRequestsOpen: 5 },
      settings: { autoModerationEnabled: true, allowPeerVerification: true, requireCourseTag: true },
    },
    {
      num: 4,
      id: 'study-partner',
      name: 'Study Partner',
      desc: 'Peer matching based on courses, exam targets, and overlapping study schedules.',
      icon: 'UserCheck',
      cat: 'connect',
      route: '/connect/study-partner',
      limits: { maxDailyMatchRequests: 15 },
      settings: { sameCampusPriority: true, requireVerifiedForDirectPing: true, safetyFilterStrict: true },
    },
    {
      num: 5,
      id: 'community',
      name: 'Student Community',
      desc: 'Branch-wise and interest-based campus discussion forums and polls.',
      icon: 'Users',
      cat: 'connect',
      route: '/connect/community',
      limits: { maxPostLength: 3000, maxImagesPerPost: 4 },
      settings: { holdFlaggedPostsForReview: true, allowCommunityPolls: true, minAccountAgeHours: 0 },
    },
    {
      num: 6,
      id: 'chat',
      name: 'KAMPUS Chat',
      desc: 'Real-time direct messaging and study group channels for students.',
      icon: 'MessageSquare',
      cat: 'connect',
      route: '/connect/chat',
      limits: { maxAttachmentMb: 10, maxGroupMembers: 150 },
      settings: { requireRequestForNonConnections: true, allowVoiceNotes: true, messageReportingEnabled: true },
    },
    {
      num: 7,
      id: 'study-rooms',
      name: 'Study Rooms',
      desc: 'Synchronized Pomodoro focus rooms and silent accountability tables.',
      icon: 'Radio',
      cat: 'connect',
      route: '/connect/study-rooms',
      limits: { maxParticipantsPerRoom: 30, maxConcurrentOwnedRooms: 3 },
      settings: { defaultPomodoroMinutes: 25, allowPublicRooms: true, enableSafetyReportButton: true },
    },
    {
      num: 8,
      id: 'skillswap',
      name: 'SkillSwap',
      desc: 'Peer micro-mentorship: exchange skills through structured learning tracks.',
      icon: 'Repeat',
      cat: 'connect',
      route: '/connect/skillswap',
      limits: { maxActiveListingsPerUser: 6 },
      settings: { enableTimeBanking: true, requireSessionConfirmation: true, moderationAutoHoldReports: 3 },
    },
    {
      num: 9,
      id: 'campus-pulse',
      name: 'Campus Pulse',
      desc: 'Live administrative circulars, mess menus, facility status, and campus polls.',
      icon: 'Activity',
      cat: 'campus',
      route: '/campus/campus-pulse',
      limits: { pollDurationMaxDays: 14 },
      settings: { allowStudentSubmissions: true, verifyPublisherBadge: true, showFacilityStatus: true },
    },
    {
      num: 10,
      id: 'events-clubs',
      name: 'Events & Clubs',
      desc: 'Discover hackathons, cultural festivals, student clubs, and manage RSVPs.',
      icon: 'Calendar',
      cat: 'campus',
      route: '/campus/events-clubs',
      limits: { maxTeamSizeDefault: 5 },
      settings: { requireAdminApprovalForNewClubs: true, issueQrTickets: true, enableParticipationCertificates: true },
    },
    {
      num: 11,
      id: 'kampus-id',
      name: 'KAMPUS ID',
      desc: 'Digital QR & NFC student identification card and institutional verification pass.',
      icon: 'CreditCard',
      cat: 'campus',
      route: '/campus/kampus-id',
      limits: { qrRefreshSeconds: 60 },
      settings: { requireEnrollmentMatch: true, allowPublicVerificationUrl: true, biometricLockPrompt: true },
    },
    {
      num: 12,
      id: 'student-voice',
      name: 'Student Voice',
      desc: 'Structured student grievances, petitions, council polls, and idea board.',
      icon: 'Megaphone',
      cat: 'campus',
      route: '/campus/student-voice',
      limits: { maxMonthlyPetitionsPerUser: 5 },
      settings: { allowConfidentialSubmission: true, requireAdminEscalationReview: true, showPublicTrackingId: true },
    },
    {
      num: 13,
      id: 'career',
      name: 'Career',
      desc: 'Internships, scholarships, campus placement drives, and resume builder.',
      icon: 'Briefcase',
      cat: 'career',
      route: '/career',
      limits: { maxSavedJobs: 100 },
      settings: { showUnverifiedOpportunityWarning: true, enableAtsResumePdf: true, enablePortfolioSharing: true },
    },
    {
      num: 14,
      id: 'college-explorer',
      name: 'College Explorer',
      desc: 'Search, compare, and inspect universities, courses, fees, and admissions.',
      icon: 'Compass',
      cat: 'campus',
      route: '/campus/college-explorer',
      limits: { maxCompareColleges: 4 },
      settings: { markUnverifiedRecordsClearly: true, allowStudentReviews: true, allowSharedComparisons: true },
    },
    {
      num: 15,
      id: 'market',
      name: 'KAMPUS Market',
      desc: 'Intra-college marketplace for textbooks, calculators, cycles, and room gear.',
      icon: 'ShoppingBag',
      cat: 'market',
      route: '/market',
      limits: { maxListingsPerStudent: 10, maxPhotosPerListing: 4 },
      settings: { zeroBrokeragePolicy: true, requireVerifiedCampusUser: true, autoHideReportedItems: 3 },
    },
    {
      num: 16,
      id: 'digital-locker',
      name: 'Digital Locker',
      desc: 'Encrypted cloud vault for grade sheets, certificates, IDs, and documents.',
      icon: 'ShieldCheck',
      cat: 'tools',
      route: '/tools/digital-locker',
      limits: { storageQuotaMb: 250, maxSingleFileMb: 25 },
      settings: { allowedFileTypes: 'pdf,png,jpg,jpeg,docx,txt', enableTimedShareLinks: true, strictPrivateIsolation: true },
    },
    {
      num: 17,
      id: 'rewards',
      name: 'KAMPUS Rewards',
      desc: 'Transparent student participation points, badges, challenges, and redemptions.',
      icon: 'Gift',
      cat: 'tools',
      route: '/tools/rewards',
      limits: { dailyEarnCapPoints: 300 },
      settings: { enableLeaderboardOptOut: true, requireAuditLogForAdjustments: true, pointsExpiryDays: 365 },
    },
    {
      num: 18,
      id: 'planner',
      name: 'KAMPUS Planner',
      desc: 'Daily task planning, study schedules, attendance tracker, and exam countdowns.',
      icon: 'Clock',
      cat: 'tools',
      route: '/tools/planner',
      limits: { maxActiveGoals: 25 },
      settings: { defaultAttendanceThresholdPct: 75, enableStudyTimer: true, syncPlannerReminders: true },
    },
    {
      num: 19,
      id: 'notifications',
      name: 'Notification Center',
      desc: 'Centralized real-time academic alerts, campus circulars, and reminders.',
      icon: 'Bell',
      cat: 'account',
      route: '/account/notifications',
      limits: { retentionDays: 90 },
      settings: { enableWebSocketLiveFeed: true, allowOfficialBroadcasts: true, respectQuietHours: true },
    },
    {
      num: 20,
      id: 'profile',
      name: 'Student Profile',
      desc: 'Student identity, academic credentials, activity ledger, and verified certificates.',
      icon: 'User',
      cat: 'account',
      route: '/account/profile',
      limits: { maxSkillTags: 20 },
      settings: { allowPublicProfileSlug: true, allowCustomHeadline: true, showVerifiedLockerCertificates: true },
    },
    {
      num: 21,
      id: 'settings',
      name: 'Settings',
      desc: 'Theme appearance, language preferences, privacy controls, and account security.',
      icon: 'Settings',
      cat: 'account',
      route: '/account/settings',
      limits: { sessionTimeoutDays: 30 },
      settings: { allowSelfAccountExport: true, allowThemeCustomization: true, allowLanguageSwitch: true },
    },
  ];

  return specs.map((s) => ({
    id: s.id,
    number: s.num,
    name: s.name,
    description: s.desc,
    iconName: s.icon,
    category: s.cat,
    route: s.route,
    enabled: true,
    visible: true,
    maintenanceMode: false,
    maintenanceMessage: `${s.name} is temporarily undergoing administrative maintenance.`,
    accessPermission: 'all',
    limits: s.limits,
    featureSettings: s.settings,
    usageCount: 0,
    history: [],
  }));
}

function createInitialDb(): SuperAdminDatabase {
  const now = new Date().toISOString();
  const roles: AdminRoleDefinition[] = [
    {
      id: 'super_admin',
      name: 'Super Admin',
      description: 'Full platform ownership including availability, global settings, RBAC, security, and backups.',
      permissions: [...ALL_PERMISSIONS],
      isSystem: true,
    },
    {
      id: 'admin',
      name: 'Admin',
      description: 'Operational platform management across features, colleges, events, marketplace, and users.',
      permissions: ['view', 'create', 'edit', 'delete', 'approve', 'publish', 'export', 'configure', 'manage_users'],
      isSystem: true,
    },
    {
      id: 'content_manager',
      name: 'Content Manager',
      description: 'Homepage Builder, Page Management CMS, Navigation, Media Library, and Academic Resources.',
      permissions: ['view', 'create', 'edit', 'publish', 'homepage.update', 'homepage.publish'],
      isSystem: true,
    },
    {
      id: 'event_manager',
      name: 'Event Manager',
      description: 'Campus Life and Events creation, editing, publishing, unpublishing, and archival.',
      permissions: ['view', 'events.create', 'events.update', 'events.delete', 'events.publish', 'events.unpublish', 'create', 'edit', 'publish'],
      isSystem: true,
    },
    {
      id: 'career_manager',
      name: 'Career Manager',
      description: 'Jobs, internships, scholarships, and campus placement drive management.',
      permissions: ['view', 'create', 'edit', 'delete', 'publish'],
      isSystem: true,
    },
    {
      id: 'college_manager',
      name: 'College Manager',
      description: 'College Explorer directory, courses, verification, and publication management.',
      permissions: ['view', 'create', 'edit', 'delete', 'publish', 'approve'],
      isSystem: true,
    },
    {
      id: 'community_moderator',
      name: 'Community Moderator',
      description: 'Community guidelines, post/comment moderation, and safety report resolution.',
      permissions: ['view', 'edit', 'approve', 'delete'],
      isSystem: true,
    },
    {
      id: 'moderator',
      name: 'Moderator',
      description: 'Community moderation, Notes/Market report handling, and student safety enforcement.',
      permissions: ['view', 'edit', 'approve', 'delete'],
      isSystem: true,
    },
    {
      id: 'support_staff',
      name: 'Support Staff',
      description: 'Student support triage, ticket responses, and read-only user assistance.',
      permissions: ['view', 'users.read', 'settings.read'],
      isSystem: true,
    },
    {
      id: 'support_admin',
      name: 'Support Admin',
      description: 'Support Center ticket triage, student assistance replies, and issue status tracking.',
      permissions: ['view', 'create', 'edit', 'users.read'],
      isSystem: true,
    },
    {
      id: 'custom',
      name: 'Custom Role',
      description: 'Configurable role permissions assigned directly by a Super Admin.',
      permissions: ['view', 'edit'],
      isSystem: false,
    },
  ];

  const teamMembers: AdminTeamMember[] = [];
  const credentials: StoredAdminCredential[] = [];

  const websiteConfig = defaultWebsiteConfig();
  const homepageSections = defaultHomepageSections();

  const mediaAssets: MediaAssetRecord[] = [
    {
      id: 'med-hero-1',
      name: 'Hero Campus Collaboration',
      folder: 'Homepage',
      mimeType: 'image/jpeg',
      sizeBytes: 248000,
      url: '/src/assets/images/hero_students_campus_1794449577723.jpg',
      uploadedBy: 'System Seed',
      uploadedAt: now,
      usageRefs: [],
    },
    {
      id: 'med-ai-1',
      name: 'KAMPUS AI Copilot Cover',
      folder: 'Homepage',
      mimeType: 'image/jpeg',
      sizeBytes: 214000,
      url: '/src/assets/images/ai_study_copilot_1794449593187.jpg',
      uploadedBy: 'System Seed',
      uploadedAt: now,
      usageRefs: [],
    },
    {
      id: 'med-campus-1',
      name: 'Campus Life Cultural Fest',
      folder: 'Banners',
      mimeType: 'image/jpeg',
      sizeBytes: 230000,
      url: '/src/assets/images/campus_life_activities_1794488255584.jpg',
      uploadedBy: 'System Seed',
      uploadedAt: now,
      usageRefs: [],
    },
    {
      id: 'med-career-1',
      name: 'Career Mentorship Workshop',
      folder: 'Banners',
      mimeType: 'image/jpeg',
      sizeBytes: 221000,
      url: '/src/assets/images/career_students_workshop_1794488271245.jpg',
      uploadedBy: 'System Seed',
      uploadedAt: now,
      usageRefs: [],
    },
    {
      id: 'med-brand-1',
      name: 'KAMPUS Pass Identity Mark',
      folder: 'Logos & Brand',
      mimeType: 'image/jpeg',
      sizeBytes: 185000,
      url: '/src/assets/images/rewards_campus_pass_1794643813947.jpg',
      uploadedBy: 'System Seed',
      uploadedAt: now,
      usageRefs: [],
    },
  ];

  return {
    tokenSecret: crypto.randomBytes(32).toString('hex'),
    roles,
    teamMembers,
    credentials,
    sessions: [],
    loginEvents: [],
    websiteConfig,
    websiteVersions: [
      {
        id: 'wver-init',
        createdAt: now,
        createdBy: 'System Seed',
        note: 'Initial platform baseline configuration',
        snapshot: websiteConfig,
      },
    ],
    homepageDraft: homepageSections,
    homepagePublished: homepageSections,
    homepageVersions: [
      {
        id: 'hver-init',
        publishedAt: now,
        publishedBy: 'System Seed',
        note: 'Initial production homepage layout',
        sections: homepageSections,
      },
    ],
    pages: defaultPages(),
    navigation: defaultNavigation(),
    features: defaultFeatures(),
    suspendedUserIds: [],
    userNotes: {},
    academicSubjects: [
      { id: 'subj-1', code: 'CS-301', name: 'Distributed Systems', stream: 'Computer Science', semester: 'Semester 6', credits: 4, status: 'Active' },
      { id: 'subj-2', code: 'CS-302', name: 'Advanced Algorithms & Graph Theory', stream: 'Computer Science', semester: 'Semester 6', credits: 4, status: 'Active' },
      { id: 'subj-3', code: 'CS-303', name: 'Artificial Intelligence & Neural Networks', stream: 'Computer Science', semester: 'Semester 6', credits: 4, status: 'Active' },
      { id: 'subj-4', code: 'CS-304', name: 'Database Management Systems', stream: 'Computer Science', semester: 'Semester 6', credits: 4, status: 'Active' },
      { id: 'subj-5', code: 'MA-201', name: 'Probability & Linear Algebra', stream: 'Mathematics & Data Science', semester: 'Semester 4', credits: 3, status: 'Active' },
    ],
    academicCourses: [
      { id: 'crs-1', name: 'B.Tech in Computer Science & AI', degreeLevel: 'UG', stream: 'Computer Science', durationYears: 4, status: 'Active' },
      { id: 'crs-2', name: 'B.Tech in Electronics & Communication', degreeLevel: 'UG', stream: 'Electronics', durationYears: 4, status: 'Active' },
      { id: 'crs-3', name: 'M.Tech in Machine Intelligence', degreeLevel: 'PG', stream: 'Computer Science', durationYears: 2, status: 'Active' },
    ],
    academicResources: [
      { id: 'res-1', title: 'Raft & Paxos Consensus Complete Notes', subjectCode: 'CS-301', category: 'Notes', status: 'Approved', uploadedBy: 'Aditya Sharma', createdAt: now },
      { id: 'res-2', title: 'Tree DP & Centroid Decomposition Formula Sheet', subjectCode: 'CS-302', category: 'Formula Sheet', status: 'Approved', uploadedBy: 'Priya Sharma', createdAt: now },
      { id: 'res-3', title: 'DBMS Indexing & B+ Tree Past Paper Solutions', subjectCode: 'CS-304', category: 'PYQ', status: 'Pending Approval', uploadedBy: 'Karan Patel', createdAt: now },
    ],
    academicStreams: ['Computer Science', 'Electronics', 'Mechanical Engineering', 'Mathematics & Data Science', 'Management'],
    communityRules: {
      requireVerifiedForLinks: true,
      autoFlagThreshold: 3,
      allowAnonymousVoice: true,
      blockedKeywords: ['spam-link', 'phishing', 'exam-leak'],
      pinnedNotice: 'Keep peer discussions respectful, cite academic sources, and never share private credentials.',
    },
    contentStatusOverrides: {},
    marketRules: {
      maxActiveListingsPerStudent: 10,
      requireCollegeVerification: true,
      prohibitedKeywords: ['weapon', 'alcohol', 'tobacco', 'question-paper-leak'],
      escrowGuidance: 'Meet in verified campus common zones (Library Plaza / Student Activity Center) before confirming handover.',
    },
    notificationPolicies: {
      enableBroadcasts: true,
      dailyDigestHour: '08:00',
      retentionDays: 90,
      templates: [
        {
          id: 'tpl-exam',
          name: 'Examination Schedule Circular',
          category: 'Academic',
          titleTemplate: 'Exam Schedule Update: {{examName}}',
          bodyTemplate: 'Official examination timetable details have been updated. Verify your hall and reporting time in KAMPUS Planner.',
        },
        {
          id: 'tpl-maint',
          name: 'Platform Maintenance Advisory',
          category: 'System',
          titleTemplate: 'Scheduled KAMPUS Maintenance Window',
          bodyTemplate: 'Platform maintenance is scheduled for {{window}}. Save active drafts beforehand.',
        },
      ],
    },
    ads: [
      {
        id: 'ad-campus-techfest',
        title: 'Inter-College GenAI Buildathon 2026',
        subtitle: 'Open for student teams across Computer Science, Design, and Systems tracks.',
        placement: 'Homepage Banner',
        imageUrl: '/src/assets/images/campus_hackathon_1794407584703.jpg',
        targetUrl: '/campus/events-clubs',
        ctaLabel: 'View Event Details',
        status: 'Active',
        startDate: now.slice(0, 10),
        endDate: '2026-12-31',
        impressions: 0,
        clicks: 0,
        updatedAt: now,
      },
    ],
    mediaAssets,
    supportTickets: [],
    auditLogs: [
      {
        id: 'aud-init',
        actor: 'System Seed',
        actorRole: 'super_admin',
        action: 'INITIALIZE_SUPER_ADMIN_CONTROL_CENTER',
        target: 'Platform Core',
        timestamp: now,
        result: 'Success',
      },
    ],
    appReleases: [],
    appReleaseAdoptions: [],
    configVersion: 1,
    contentVersion: 1,
    backups: [],
    retentionConfig: {
      auditLogDays: 365,
      resolvedTicketDays: 180,
      backupRetentionCount: 15,
    },
  };
}

const superAdminStorage = new ModuleStorage<SuperAdminDatabase>(
  'super_admin',
  DB_PATH,
  () => createInitialDb()
);

function bootstrapInitialSuperAdmin(db: SuperAdminDatabase): boolean {
  const email = (process.env.SUPER_ADMIN_EMAIL || 'kumark04906@gmail.com').trim().toLowerCase();
  const initialPassword = (process.env.SUPER_ADMIN_INITIAL_PASSWORD || '').trim();
  if (!email || !initialPassword || initialPassword.length < 8) {
    return false;
  }
  const existing = db.teamMembers.find((m) => m.email.toLowerCase() === email);
  if (existing) {
    return false;
  }

  const now = new Date().toISOString();
  const id = `adm-owner-${crypto.randomBytes(4).toString('hex')}`;
  const hashed = hashPassword(initialPassword);
  const member: AdminTeamMember = {
    id,
    name: 'KAMPUS Super Admin',
    email,
    roleId: 'super_admin',
    status: 'Active',
    lastLoginAt: null,
    createdAt: now,
    mustChangePassword: true,
  };
  db.teamMembers.unshift(member);
  db.credentials.unshift({ adminId: id, passwordSalt: hashed.salt, passwordHash: hashed.hash });
  appendAudit(db, 'System Bootstrap', 'super_admin', 'INITIAL_SUPER_ADMIN_PROVISIONED', email, 'Success');

  if (isDatabaseConnected()) {
    void query(
      `INSERT INTO admin_users (id, email, name, password_hash, password_salt, role_id, status, must_change_password)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (email) DO NOTHING`,
      [id, email, member.name, hashed.hash, hashed.salt, 'super_admin', 'Active', true]
    ).catch(() => {});
  }
  return true;
}

function loadDb(): SuperAdminDatabase {
  const db = superAdminStorage.get();
  let dirty = false;
  if (!Array.isArray(db.appReleases)) {
    db.appReleases = [];
    dirty = true;
  }
  if (!Array.isArray(db.appReleaseAdoptions)) {
    db.appReleaseAdoptions = [];
    dirty = true;
  }
  if (!db.configVersion) {
    db.configVersion = 1;
    dirty = true;
  }
  if (!db.contentVersion) {
    db.contentVersion = 1;
    dirty = true;
  }

  // Ensure extended RBAC roles exist cleanly on pre-existing stores
  const defaultRoleIds: Array<{ id: AdminRoleId; name: string; description: string; permissions: AdminPermission[]; isSystem: boolean }> = [
    {
      id: 'event_manager',
      name: 'Event Manager',
      description: 'Campus Life and Events creation, editing, publishing, unpublishing, and archival.',
      permissions: ['view', 'events.create', 'events.update', 'events.delete', 'events.publish', 'events.unpublish', 'create', 'edit', 'publish'],
      isSystem: true,
    },
    {
      id: 'career_manager',
      name: 'Career Manager',
      description: 'Jobs, internships, scholarships, and campus placement drive management.',
      permissions: ['view', 'create', 'edit', 'delete', 'publish'],
      isSystem: true,
    },
    {
      id: 'college_manager',
      name: 'College Manager',
      description: 'College Explorer directory, courses, verification, and publication management.',
      permissions: ['view', 'create', 'edit', 'delete', 'publish', 'approve'],
      isSystem: true,
    },
    {
      id: 'community_moderator',
      name: 'Community Moderator',
      description: 'Community guidelines, post/comment moderation, and safety report resolution.',
      permissions: ['view', 'edit', 'approve', 'delete'],
      isSystem: true,
    },
    {
      id: 'support_staff',
      name: 'Support Staff',
      description: 'Student support triage, ticket responses, and read-only user assistance.',
      permissions: ['view', 'users.read', 'settings.read'],
      isSystem: true,
    },
  ];
  for (const r of defaultRoleIds) {
    if (!db.roles.some((ex) => ex.id === r.id)) {
      db.roles.push(r);
      dirty = true;
    }
  }
  const superRole = db.roles.find((r) => r.id === 'super_admin');
  if (superRole && superRole.permissions.length < ALL_PERMISSIONS.length) {
    superRole.permissions = [...ALL_PERMISSIONS];
    dirty = true;
  }

  if (bootstrapInitialSuperAdmin(db)) {
    dirty = true;
  }

  const seededWebsiteConfig = db.websiteConfig?.updatedBy === 'System Seed';
  const hasLegacySeedPalette =
    db.websiteConfig?.primaryColor === '#2563EB' &&
    db.websiteConfig?.navyColor === '#172554' &&
    db.websiteConfig?.accentColor === '#F97316';

  // Update only the untouched seeded palette; preserve any colors chosen by an admin.
  if (seededWebsiteConfig && hasLegacySeedPalette) {
    db.websiteConfig.primaryColor = '#A78332';
    db.websiteConfig.navyColor = '#092653';
    db.websiteConfig.accentColor = '#C9A44C';
    db.websiteConfig.updatedAt = new Date().toISOString();
    dirty = true;
  }

  if (dirty) {
    saveDb(db);
  }

  return db;
}

function saveDb(db: SuperAdminDatabase): void {
  superAdminStorage.saveSync(db);
}

function appendAudit(
  db: SuperAdminDatabase,
  actor: string,
  actorRole: string,
  action: string,
  target: string,
  result: AuditLogEntry['result'] = 'Success',
  metadata?: Record<string, unknown>
): void {
  db.auditLogs.unshift({
    id: `aud-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    actor,
    actorRole,
    action,
    target,
    timestamp: new Date().toISOString(),
    result,
    metadata,
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
}

function signSessionToken(secret: string, sessionId: string, adminId: string): string {
  const payload = `${sessionId}.${adminId}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function verifySessionToken(db: SuperAdminDatabase, token: string): { session: AdminSessionRecord; member: AdminTeamMember } | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [sessionId, adminId, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', db.tokenSecret).update(`${sessionId}.${adminId}`).digest('hex');
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expectedSig, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  const session = db.sessions.find((s) => s.id === sessionId && s.adminId === adminId && s.active);
  if (!session) return null;

  const member = db.teamMembers.find((m) => m.id === adminId && m.status === 'Active');
  if (!member) return null;

  return { session, member };
}

function getEffectivePermissions(db: SuperAdminDatabase, member: AdminTeamMember): AdminPermission[] {
  if (member.roleId === 'super_admin') {
    return [...ALL_PERMISSIONS];
  }
  if (member.roleId === 'custom' && Array.isArray(member.customPermissions)) {
    return member.customPermissions;
  }
  const role = db.roles.find((r) => r.id === member.roleId);
  return role ? role.permissions : ['view'];
}

function computeFeatureUsageMap(db: SuperAdminDatabase): Record<string, number> {
  const pulse = safeReadJson<any>(STORE_PATHS.campusPulse);
  const career = safeReadJson<any>(STORE_PATHS.career);
  const chat = safeReadJson<any>(STORE_PATHS.chat);
  const explorer = safeReadJson<any>(STORE_PATHS.collegeExplorer);
  const events = safeReadJson<any>(STORE_PATHS.eventsClubs);
  const kampusId = safeReadJson<any>(STORE_PATHS.kampusId);
  const locker = safeReadJson<any>(STORE_PATHS.locker);
  const market = safeReadJson<any>(STORE_PATHS.market);
  const notifs = safeReadJson<any>(STORE_PATHS.notifications);
  const planner = safeReadJson<any>(STORE_PATHS.planner);
  const rewards = safeReadJson<any>(STORE_PATHS.rewards);
  const skillswap = safeReadJson<any>(STORE_PATHS.skillswap);
  const voice = safeReadJson<any>(STORE_PATHS.studentVoice);
  const rooms = safeReadJson<any>(STORE_PATHS.studyRooms);
  const account = safeReadJson<any>(STORE_PATHS.account);

  return {
    'study-hub': db.academicResources.length + db.academicSubjects.length,
    'kampus-ai': (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') ? 1 : 0,
    'notes-exchange': db.academicResources.filter((r) => r.category === 'Notes').length,
    'study-partner': Object.keys(account?.profiles || {}).length,
    'community': (pulse?.submissions || []).length + (voice?.ideas || []).length,
    'chat': (chat?.messages || []).length,
    'study-rooms': (rooms?.rooms || []).length,
    'skillswap': (skillswap?.listings || []).length + (skillswap?.exchanges || []).length,
    'campus-pulse': (pulse?.announcements || []).length + (pulse?.polls || []).length,
    'events-clubs': (events?.events || []).length + (events?.clubs || []).length,
    'kampus-id': Object.keys(kampusId?.identitiesByUser || {}).length,
    'student-voice': (voice?.submissions || []).length + (voice?.polls || []).length,
    'career': (career?.opportunities || []).length + (career?.scholarships || []).length + (career?.applications || []).length,
    'college-explorer': (explorer?.colleges || []).length,
    'market': (market?.listings || []).length,
    'digital-locker': (locker?.documents || []).length,
    'rewards': (rewards?.transactions || []).length + (rewards?.challenges || []).length,
    'planner': (planner?.tasks || []).length + (planner?.events || []).length + (planner?.exams || []).length,
    'notifications': (notifs?.notifications || []).length + (notifs?.announcements || []).length,
    'profile': Object.keys(account?.profiles || {}).length,
    'settings': Object.keys(account?.settings || {}).length,
  };
}

function aggregateUnifiedUsers(db: SuperAdminDatabase): AdminUserRecord[] {
  const account = safeReadJson<any>(STORE_PATHS.account) || {};
  const chat = safeReadJson<any>(STORE_PATHS.chat) || {};
  const kampusId = safeReadJson<any>(STORE_PATHS.kampusId) || {};
  const skillswap = safeReadJson<any>(STORE_PATHS.skillswap) || {};
  const events = safeReadJson<any>(STORE_PATHS.eventsClubs) || {};
  const market = safeReadJson<any>(STORE_PATHS.market) || {};
  const locker = safeReadJson<any>(STORE_PATHS.locker) || {};
  const rewards = safeReadJson<any>(STORE_PATHS.rewards) || {};

  const map = new Map<string, AdminUserRecord>();

  const upsert = (uid: string, patch: Partial<AdminUserRecord>) => {
    const existing = map.get(uid) || {
      userId: uid,
      name: 'KAMPUS Student',
      email: '',
      phone: '',
      college: '',
      course: '',
      semester: '',
      enrollmentNo: uid,
      role: 'Student',
      accountStatus: db.suspendedUserIds.includes(uid) ? 'Suspended' : 'Active',
      isVerified: false,
      reportedCount: 0,
      registeredAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
      activitySummary: { posts: 0, events: 0, listings: 0, lockerDocs: 0, supportTickets: 0, rewardPoints: 0 },
      internalNotes: db.userNotes[uid] || [],
    };
    map.set(uid, {
      ...existing,
      ...patch,
      accountStatus: db.suspendedUserIds.includes(uid) ? 'Suspended' : 'Active',
      internalNotes: db.userNotes[uid] || [],
    });
  };

  for (const [uid, p] of Object.entries<any>(account.profiles || {})) {
    upsert(uid, {
      name: p.fullName || p.name || 'KAMPUS Student',
      email: p.email || '',
      phone: p.phone || '',
      college: p.college || '',
      course: p.course || '',
      semester: p.semester || '',
      enrollmentNo: p.enrollmentNo || uid,
      role: account.modRoleOverrides?.[uid]?.role || 'Student',
      isVerified: Boolean(p.isVerified || p.badgeVerified),
      registeredAt: p.createdAt || new Date().toISOString(),
      lastActiveAt: p.updatedAt || p.createdAt || new Date().toISOString(),
    });
  }

  for (const st of chat.students || []) {
    const uid = st.id || st.userId;
    if (uid && !map.has(uid)) {
      upsert(uid, {
        name: st.name || 'Student',
        college: st.college || '',
        course: st.course || '',
        semester: st.semester || '',
        isVerified: true,
      });
    }
  }

  for (const [uid, idRec] of Object.entries<any>(kampusId.identitiesByUser || {})) {
    upsert(uid, {
      name: idRec.fullName || map.get(uid)?.name || 'Student',
      enrollmentNo: idRec.enrollmentNo || uid,
      college: idRec.institution || map.get(uid)?.college || '',
      isVerified: idRec.verificationStatus === 'Verified' || Boolean(map.get(uid)?.isVerified),
    });
  }

  for (const sp of skillswap.profiles || []) {
    const uid = sp.userId || sp.id;
    if (uid && !map.has(uid)) {
      upsert(uid, {
        name: sp.name || 'Student',
        course: sp.course || '',
        college: sp.college || '',
        isVerified: true,
      });
    }
  }

  // Enrich with real counts across modules
  const registrations = events.registrations || [];
  const listings = market.listings || [];
  const lockerDocs = locker.documents || [];
  const wallets = rewards.wallets || {};
  const tickets = account.supportTickets || [];
  const allReports = [
    ...(account.reports || []),
    ...(market.reports || []),
    ...(skillswap.reports || []),
  ];

  for (const [uid, rec] of map.entries()) {
    rec.activitySummary = {
      posts: (skillswap.listings || []).filter((l: any) => l.userId === uid).length,
      events: registrations.filter((r: any) => r.userId === uid).length,
      listings: listings.filter((l: any) => l.sellerId === uid || l.userId === uid).length,
      lockerDocs: lockerDocs.filter((d: any) => d.userId === uid).length,
      supportTickets: tickets.filter((t: any) => t.userId === uid).length,
      rewardPoints: wallets[uid]?.availablePoints || 0,
    };
    rec.reportedCount = allReports.filter(
      (r: any) => r.targetUserId === uid || r.reportedUserId === uid
    ).length;
  }

  return Array.from(map.values());
}

function aggregateUnifiedContent(db: SuperAdminDatabase): UnifiedContentItem[] {
  const items: UnifiedContentItem[] = [];
  const pulse = safeReadJson<any>(STORE_PATHS.campusPulse) || {};
  const career = safeReadJson<any>(STORE_PATHS.career) || {};
  const explorer = safeReadJson<any>(STORE_PATHS.collegeExplorer) || {};
  const events = safeReadJson<any>(STORE_PATHS.eventsClubs) || {};
  const market = safeReadJson<any>(STORE_PATHS.market) || {};

  const applyOverride = (id: string, fallbackStatus: UnifiedContentItem['status'], fallbackFeatured = false) => {
    const ov = db.contentStatusOverrides[id];
    return {
      status: ov?.status || fallbackStatus,
      featured: ov?.featured ?? fallbackFeatured,
    };
  };

  for (const r of db.academicResources) {
    const ov = applyOverride(r.id, r.status === 'Approved' ? 'Published' : r.status === 'Rejected' ? 'Rejected' : 'Pending Review');
    items.push({
      id: r.id,
      module: r.category === 'Notes' ? 'Notes Exchange' : 'Study Hub',
      title: `${r.subjectCode}: ${r.title}`,
      author: r.uploadedBy,
      category: r.category,
      ...ov,
      createdAt: r.createdAt,
      summary: `Subject resource (${r.category})`,
    });
  }

  for (const a of pulse.announcements || []) {
    const ov = applyOverride(a.id, 'Published');
    items.push({
      id: a.id,
      module: 'Community',
      title: a.title,
      author: a.publisherName || 'Campus Office',
      category: a.category || 'Circular',
      ...ov,
      createdAt: a.publishedAt || a.createdAt || new Date().toISOString(),
      summary: (a.summary || a.body || '').slice(0, 140),
    });
  }

  for (const opp of career.opportunities || []) {
    const ov = applyOverride(opp.id, opp.status === 'Closed' ? 'Archived' : 'Published');
    items.push({
      id: opp.id,
      module: 'Career',
      title: `${opp.title} — ${opp.companyName || opp.organization || 'Partner'}`,
      author: opp.postedBy || 'T&P Cell',
      category: opp.type || 'Opportunity',
      ...ov,
      createdAt: opp.createdAt || new Date().toISOString(),
      summary: opp.location || 'Campus Placement / Internship',
    });
  }

  for (const col of explorer.colleges || []) {
    const ov = applyOverride(col.id, col.verificationStatus === 'Verified' ? 'Published' : 'Pending Review');
    items.push({
      id: col.id,
      module: 'College Explorer',
      title: col.name,
      author: col.city ? `${col.city}, ${col.state || ''}` : 'Directory',
      category: col.type || 'Institution',
      ...ov,
      createdAt: col.updatedAt || new Date().toISOString(),
      summary: col.website || 'Higher education record',
    });
  }

  for (const ev of events.events || []) {
    const ov = applyOverride(ev.id, ev.status === 'Cancelled' ? 'Archived' : 'Published');
    items.push({
      id: ev.id,
      module: 'Events',
      title: ev.title,
      author: ev.organizerName || 'Campus Club',
      category: ev.category || 'Event',
      ...ov,
      createdAt: ev.dateISO || new Date().toISOString(),
      summary: ev.venue || 'Campus Venue',
    });
  }

  for (const lst of market.listings || []) {
    const ov = applyOverride(lst.id, lst.status === 'Removed' ? 'Rejected' : 'Published');
    items.push({
      id: lst.id,
      module: 'Marketplace',
      title: lst.title,
      author: lst.sellerName || 'Student Seller',
      category: lst.category || 'Item',
      ...ov,
      createdAt: lst.createdAt || new Date().toISOString(),
      summary: lst.price !== undefined ? `₹${lst.price} · ${lst.condition || 'Used'}` : 'Marketplace listing',
    });
  }

  return items;
}

function aggregateSupportTickets(db: SuperAdminDatabase): AdminSupportTicket[] {
  const account = safeReadJson<any>(STORE_PATHS.account) || {};
  const pulse = safeReadJson<any>(STORE_PATHS.campusPulse) || {};
  const market = safeReadJson<any>(STORE_PATHS.market) || {};
  const skillswap = safeReadJson<any>(STORE_PATHS.skillswap) || {};
  const voice = safeReadJson<any>(STORE_PATHS.studentVoice) || {};

  const existingById = new Map(db.supportTickets.map((t) => [t.id, t]));
  const combined: AdminSupportTicket[] = [...db.supportTickets];

  const pushIfNew = (item: AdminSupportTicket) => {
    if (!existingById.has(item.id)) {
      combined.push(item);
      existingById.set(item.id, item);
    }
  };

  for (const t of account.supportTickets || []) {
    pushIfNew({
      id: t.id,
      sourceModule: 'Account Settings',
      type: t.category === 'Bug' ? 'Bug Report' : 'Account Problem',
      subject: t.subject || 'Support Request',
      description: t.description || '',
      requesterName: t.userName || t.userId || 'Student',
      requesterId: t.userId || 'unknown',
      priority: 'Medium',
      status: t.status === 'Resolved' ? 'Resolved' : 'Open',
      assignedTo: null,
      createdAt: t.createdAt || new Date().toISOString(),
      updatedAt: t.updatedAt || t.createdAt || new Date().toISOString(),
      internalNotes: [],
      replies: [],
    });
  }

  for (const r of [...(account.reports || []), ...(market.reports || []), ...(skillswap.reports || []), ...(pulse.reports || [])]) {
    const rid = r.id || `rep-${r.targetId || Date.now()}`;
    pushIfNew({
      id: rid,
      sourceModule: r.targetType ? 'Account/Market' : 'Moderation',
      type: r.reason?.toLowerCase().includes('safety') ? 'Safety Report' : 'Content Report',
      subject: r.reason || 'Content / Safety Report',
      description: r.details || r.targetSummary || `Target: ${r.targetId || 'record'}`,
      requesterName: r.reporterName || r.reporterId || 'Student',
      requesterId: r.reporterId || 'unknown',
      priority: 'High',
      status: r.status === 'Resolved' ? 'Resolved' : 'Open',
      assignedTo: null,
      createdAt: r.createdAt || new Date().toISOString(),
      updatedAt: r.createdAt || new Date().toISOString(),
      internalNotes: [],
      replies: [],
    });
  }

  for (const sub of voice.submissions || []) {
    pushIfNew({
      id: sub.id,
      sourceModule: 'Student Voice',
      type: 'Complaint',
      subject: sub.title || 'Student Voice Grievance',
      description: sub.description || '',
      requesterName: sub.isAnonymous ? 'Confidential Student' : sub.studentName || 'Student',
      requesterId: sub.userId || 'anonymous',
      priority: sub.urgency === 'Urgent' ? 'Urgent' : 'Medium',
      status: sub.status === 'Resolved' ? 'Resolved' : 'Open',
      assignedTo: null,
      createdAt: sub.createdAt || new Date().toISOString(),
      updatedAt: sub.updatedAt || sub.createdAt || new Date().toISOString(),
      internalNotes: [],
      replies: [],
    });
  }

  return combined.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function scanMediaReferences(db: SuperAdminDatabase, url: string): string[] {
  const refs: string[] = [];
  if (db.websiteConfig.logoUrl === url) refs.push('Website Identity: Logo');
  if (db.websiteConfig.faviconUrl === url) refs.push('Website Identity: Favicon');
  if (db.websiteConfig.ogImage === url) refs.push('Website SEO: OG Image');
  for (const s of db.homepageDraft) {
    if (s.imageUrl === url) refs.push(`Homepage Draft: ${s.label}`);
  }
  for (const s of db.homepagePublished) {
    if (s.imageUrl === url) refs.push(`Homepage Live: ${s.label}`);
  }
  for (const p of db.pages) {
    if (p.coverImageUrl === url) refs.push(`CMS Page Cover: ${p.title}`);
    for (const b of p.blocks) {
      if (b.imageUrl === url) refs.push(`CMS Page Block: ${p.title}`);
    }
  }
  for (const ad of db.ads) {
    if (ad.imageUrl === url) refs.push(`Ad Campaign: ${ad.title}`);
  }
  return refs;
}

function getIntegrationStatuses(): IntegrationStatusItem[] {
  const now = new Date().toISOString();
  const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY');
  const hasSmtp = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
  const hasVapid = Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
  const hasPayment = Boolean(process.env.STRIPE_SECRET_KEY || process.env.RAZORPAY_KEY_ID);
  const dbReady = Object.values(STORE_PATHS).some((p) => fs.existsSync(p));
  const storageWritable = ensureDir(MEDIA_DIR) && ensureDir(BACKUP_DIR);

  return [
    {
      id: 'int-auth',
      name: 'KAMPUS Session & Admin HMAC Auth',
      category: 'Authentication',
      connectionStatus: 'Connected',
      configurationStatus: 'Configured',
      lastCheckedAt: now,
      details: 'Scrypt credential hashing + signed HMAC-SHA256 admin session tokens active.',
      supportsTest: true,
    },
    {
      id: 'int-db',
      name: 'Domain JSON Persistence Stores',
      category: 'Database',
      connectionStatus: dbReady ? 'Connected' : 'Degraded',
      configurationStatus: 'Local Adapter',
      lastCheckedAt: now,
      details: `${Object.values(STORE_PATHS).filter((p) => fs.existsSync(p)).length} active domain stores detected in workspace.`,
      supportsTest: true,
    },
    {
      id: 'int-storage',
      name: 'Local Media & Backup File Storage',
      category: 'Storage',
      connectionStatus: storageWritable ? 'Connected' : 'Degraded',
      configurationStatus: storageWritable ? 'Configured' : 'Missing Secrets',
      lastCheckedAt: now,
      details: storageWritable ? 'Media library and backup snapshot directories are writable.' : 'Storage directories unavailable.',
      supportsTest: true,
    },
    {
      id: 'int-gemini',
      name: 'Google Gemini AI Provider',
      category: 'AI Provider',
      connectionStatus: hasGemini ? 'Connected' : 'Not Configured',
      configurationStatus: hasGemini ? 'Configured' : 'Missing Secrets',
      lastCheckedAt: now,
      details: hasGemini ? 'GEMINI_API_KEY configured for server-side KAMPUS AI proxy.' : 'GEMINI_API_KEY environment secret is not configured.',
      supportsTest: true,
    },
    {
      id: 'int-deepseek',
      name: 'DeepSeek AI Fallback Provider',
      category: 'AI Provider',
      connectionStatus: (process.env.DEEPSEEK_API_KEY?.trim() && !process.env.DEEPSEEK_API_KEY.includes('your_')) ? 'Connected' : 'Not Configured',
      configurationStatus: (process.env.DEEPSEEK_API_KEY?.trim() && !process.env.DEEPSEEK_API_KEY.includes('your_')) ? 'Configured' : 'Missing Secrets',
      lastCheckedAt: now,
      details: (process.env.DEEPSEEK_API_KEY?.trim() && !process.env.DEEPSEEK_API_KEY.includes('your_'))
        ? 'DEEPSEEK_API_KEY configured for automated AI fallback.'
        : 'DEEPSEEK_API_KEY environment secret is not configured.',
      supportsTest: true,
    },
    {
      id: 'int-groq',
      name: 'Groq LPU Inference Provider',
      category: 'AI Provider',
      connectionStatus: getGroqApiKey() ? 'Connected' : 'Not Configured',
      configurationStatus: getGroqApiKey() ? 'Configured' : 'Missing Secrets',
      lastCheckedAt: now,
      details: getGroqApiKey()
        ? 'GROQ_API_KEY configured for high-speed Llama/Mixtral inference fallback.'
        : 'GROQ_API_KEY environment secret is not configured.',
      supportsTest: true,
    },
    {
      id: 'int-openai',
      name: 'OpenAI Provider',
      category: 'AI Provider',
      connectionStatus: getOpenAiApiKey() ? 'Connected' : 'Not Configured',
      configurationStatus: getOpenAiApiKey() ? 'Configured' : 'Missing Secrets',
      lastCheckedAt: now,
      details: getOpenAiApiKey()
        ? 'OPENAI_API_KEY configured as optional AI provider.'
        : 'OPENAI_API_KEY environment secret is not configured.',
      supportsTest: true,
    },
    {
      id: 'int-email',
      name: 'SMTP Email Delivery',
      category: 'Email',
      connectionStatus: hasSmtp ? 'Connected' : 'Not Configured',
      configurationStatus: hasSmtp ? 'Configured' : 'Missing Secrets',
      lastCheckedAt: now,
      details: hasSmtp ? 'SMTP relay credentials detected.' : 'SMTP_HOST / SMTP_USER not configured; in-app notifications active.',
      supportsTest: false,
    },
    {
      id: 'int-push',
      name: 'Web Push VAPID Service',
      category: 'Push',
      connectionStatus: hasVapid ? 'Connected' : 'Not Configured',
      configurationStatus: hasVapid ? 'Configured' : 'Missing Secrets',
      lastCheckedAt: now,
      details: hasVapid ? 'VAPID keys configured for push delivery.' : 'WebSocket real-time alerts active; external VAPID keys unset.',
      supportsTest: false,
    },
    {
      id: 'int-payment',
      name: 'Payment Gateway',
      category: 'Payment',
      connectionStatus: hasPayment ? 'Connected' : 'Not Configured',
      configurationStatus: hasPayment ? 'Configured' : 'Missing Secrets',
      lastCheckedAt: now,
      details: hasPayment ? 'Payment provider key configured.' : 'Not configured (KAMPUS Market operates on zero-brokerage peer handshake).',
      supportsTest: false,
    },
  ];
}

function getSystemHealth(db: SuperAdminDatabase): SystemHealthSnapshot {
  const mem = process.memoryUsage();
  const existingDbFiles = Object.values(STORE_PATHS).filter((p) => fs.existsSync(p));
  if (fs.existsSync(DB_PATH)) existingDbFiles.push(DB_PATH);
  const totalBytes = existingDbFiles.reduce((acc, p) => {
    try {
      return acc + fs.statSync(p).size;
    } catch {
      return acc;
    }
  }, 0);

  const recentErrors = db.loginEvents
    .filter((e) => !e.success)
    .slice(0, 8)
    .map((e) => ({
      timestamp: e.timestamp,
      source: 'Admin Auth',
      message: `${e.email}: ${e.reason}`,
    }));

  const pgConnected = isDatabaseConnected();
  const storageWritable = ensureDir(MEDIA_DIR) && ensureDir(BACKUP_DIR);
  const webDistReady = fs.existsSync(path.join(process.cwd(), 'dist', 'index.html'));
  const geminiReady = Boolean(
    process.env.GEMINI_API_KEY?.trim() &&
    !process.env.GEMINI_API_KEY.includes('your_') &&
    process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
  );
  const openAiReady = Boolean(
    process.env.OPENAI_API_KEY?.trim() &&
    !process.env.OPENAI_API_KEY.includes('your_')
  );
  const deepseekReady = Boolean(
    process.env.DEEPSEEK_API_KEY?.trim() &&
    !process.env.DEEPSEEK_API_KEY.includes('your_') &&
    process.env.DEEPSEEK_API_KEY !== 'MY_DEEPSEEK_API_KEY'
  );
  const groqReady = Boolean(getGroqApiKey());
  const clerkReady = Boolean(process.env.CLERK_SECRET_KEY);
  const publishedReleasesCount = (db.appReleases || []).filter((r) => r.status === 'Published').length;

  return {
    appStatus: (pgConnected || existingDbFiles.length > 0) && storageWritable ? 'Healthy' : 'Degraded',
    backendUptimeSeconds: Math.round(process.uptime()),
    memoryRssMb: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
    memoryHeapUsedMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
    nodeVersion: process.version,
    buildMode: process.env.NODE_ENV === 'production' ? 'Production' : 'Development',
    databaseFilesCount: existingDbFiles.length,
    databaseTotalBytes: totalBytes,
    storageWritable,
    mediaCount: db.mediaAssets.length,
    recentErrors,
    checkedAt: new Date().toISOString(),
    services: {
      database: {
        status: pgConnected ? 'Healthy' : existingDbFiles.length > 0 ? 'Degraded' : 'Unconfigured',
        detail: pgConnected ? 'PostgreSQL connected and active' : `${existingDbFiles.length} local persistent JSON stores`,
      },
      api: {
        status: 'Healthy',
        detail: `Express API online (${Math.round(process.uptime())}s uptime)`,
      },
      webApplication: {
        status: webDistReady || process.env.NODE_ENV !== 'production' ? 'Healthy' : 'Degraded',
        detail: webDistReady ? 'Production Vite bundle present' : 'Vite dev middleware mode',
      },
      androidApp: {
        status: 'Healthy',
        detail: `${publishedReleasesCount} published Android release(s); API sync ready`,
      },
      authentication: {
        status: clerkReady ? 'Healthy' : 'Degraded',
        detail: clerkReady ? 'Clerk + Admin HMAC session verification active' : 'Local JWT/Admin session verification active',
      },
      fileStorage: {
        status: storageWritable ? 'Healthy' : 'Degraded',
        detail: storageWritable ? 'Uploads, media & backup directories writable' : 'Storage path unavailable',
      },
      notifications: {
        status: 'Healthy',
        detail: 'In-app WebSocket + Expo Push dispatcher ready',
      },
      aiServices: {
        status: geminiReady || deepseekReady || groqReady || openAiReady ? 'Healthy' : 'Unconfigured',
        detail: [
          geminiReady ? 'Gemini' : null,
          deepseekReady ? 'DeepSeek' : null,
          groqReady ? 'Groq' : null,
          openAiReady ? 'OpenAI' : null,
        ].filter(Boolean).join(', ') || 'AI provider keys not configured',
      },
      releaseService: {
        status: 'Healthy',
        detail: `Version registry online (${(db.appReleases || []).length} total releases)`,
      },
    },
  };
}

export function registerSuperAdminBackend(app: Express): void {
  ensureDir(MEDIA_DIR);
  ensureDir(BACKUP_DIR);
  // Seed file on boot if absent
  loadDb();

  // Wire shared Admin Session validator for cross-module admin route protection
  registerAdminSessionValidator((req: Request) => {
    const db = loadDb();
    const rawAuth = req.header('X-Admin-Token') || req.header('Authorization')?.replace(/^Bearer\s+/i, '') || '';
    const verified = verifySessionToken(db, rawAuth.trim());
    if (!verified) return { valid: false };
    return {
      valid: true,
      adminId: verified.member.id,
      email: verified.member.email,
      roleName: verified.member.roleId,
    };
  });

  const PERMISSION_ALIASES: Record<string, string[]> = {
    'events.create': ['create'],
    'events.update': ['edit'],
    'events.delete': ['delete'],
    'events.publish': ['publish', 'approve'],
    'events.unpublish': ['publish', 'edit'],
    'modules.create': ['create', 'configure'],
    'modules.update': ['configure', 'edit'],
    'modules.delete': ['delete', 'configure'],
    'modules.configure': ['configure'],
    'homepage.update': ['edit'],
    'homepage.publish': ['publish'],
    'users.read': ['view'],
    'users.update': ['manage_users', 'edit'],
    'users.suspend': ['manage_users'],
    'settings.read': ['view'],
    'settings.update': ['configure'],
    'releases.create': ['configure', 'create'],
    'releases.publish': ['configure', 'publish'],
    'releases.manage': ['configure'],
    create: ['events.create', 'modules.create', 'releases.create'],
    edit: ['events.update', 'homepage.update', 'users.update'],
    delete: ['events.delete', 'modules.delete'],
    publish: ['events.publish', 'homepage.publish', 'releases.publish'],
    configure: ['modules.update', 'modules.configure', 'settings.update', 'releases.manage'],
    manage_users: ['users.update', 'users.suspend'],
  };

  const hasPermission = (perms: AdminPermission[], required: AdminPermission, roleId: AdminRoleId): boolean => {
    if (roleId === 'super_admin') return true;
    if (perms.includes(required)) return true;
    const fallbacks = PERMISSION_ALIASES[required] || [];
    return fallbacks.some((alias) => perms.includes(alias as AdminPermission));
  };

  const requireAdminAuth =
    (requiredPermission?: AdminPermission, requireSuperAdminOnly = false) =>
    (req: Request, res: Response, next: NextFunction) => {
      const db = loadDb();
      const rawAuth = req.header('X-Admin-Token') || req.header('Authorization')?.replace(/^Bearer\s+/i, '') || '';
      const verified = verifySessionToken(db, rawAuth.trim());
      if (!verified) {
        return res.status(401).json({
          code: 'ADMIN_UNAUTHORIZED',
          message: 'Valid Super Admin authentication session is required.',
        });
      }

      if (requireSuperAdminOnly && verified.member.roleId !== 'super_admin') {
        appendAudit(db, verified.member.email, verified.member.roleId, `DENIED_SUPER_ADMIN_ONLY:${req.path}`, req.path, 'Denied');
        saveDb(db);
        return res.status(403).json({
          code: 'SUPER_ADMIN_REQUIRED',
          message: 'This critical action requires Super Admin privileges.',
        });
      }

      const perms = getEffectivePermissions(db, verified.member);
      if (requiredPermission && !hasPermission(perms, requiredPermission, verified.member.roleId)) {
        appendAudit(db, verified.member.email, verified.member.roleId, `DENIED_PERMISSION:${requiredPermission}`, req.path, 'Denied');
        saveDb(db);
        return res.status(403).json({
          code: 'PERMISSION_DENIED',
          message: `Your role (${verified.member.roleId}) lacks the "${requiredPermission}" permission.`,
        });
      }

      verified.session.lastActiveAt = new Date().toISOString();
      saveDb(db);
      (req as any).adminMember = verified.member;
      (req as any).adminSession = verified.session;
      (req as any).adminPermissions = perms;
      next();
    };

  const normalizeSha256 = (value: string): string => value.replace(/[^a-fA-F0-9]/g, '').toLowerCase();
  const DEFAULT_ANDROID_DEBUG_CERT_SHA256 =
    'fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c';
  const toPublicRelease = (release: AppReleaseRecord) => ({
    id: release.id,
    versionName: release.versionName,
    versionCode: release.versionCode,
    packageId: release.packageId,
    title: release.title,
    description: release.description,
    whatsNew: release.whatsNew,
    releaseNotes: release.releaseNotes,
    apkUrl: release.apkUrl,
    apkSha256: release.apkSha256,
    signingCertificateSha256: release.signingCertificateSha256,
    apkSizeBytes: release.apkSizeBytes,
    releaseDate: release.releaseDate,
    minSupportedVersionCode: release.minSupportedVersionCode,
    mandatory: release.mandatory,
  });
  const parseReleaseBody = (body: Record<string, unknown>, existing?: AppReleaseRecord): AppReleaseRecord | null => {
    const versionName = typeof body.versionName === 'string' ? body.versionName.trim() : existing?.versionName || '';
    const versionCode = Number(body.versionCode ?? existing?.versionCode);
    const apkUrl = typeof body.apkUrl === 'string' ? body.apkUrl.trim() : existing?.apkUrl || '';
    const apkSha256 = typeof body.apkSha256 === 'string'
      ? normalizeSha256(body.apkSha256)
      : existing?.apkSha256 || '';
    const signingCertificateSha256 = typeof body.signingCertificateSha256 === 'string'
      ? normalizeSha256(body.signingCertificateSha256)
      : existing?.signingCertificateSha256 || '';
    const releaseDate = typeof body.releaseDate === 'string' ? body.releaseDate : existing?.releaseDate || '';
    const minSupportedVersionCode = Number(body.minSupportedVersionCode ?? existing?.minSupportedVersionCode ?? 1);
    const apkSizeBytes = body.apkSizeBytes === null || body.apkSizeBytes === ''
      ? null
      : Number(body.apkSizeBytes ?? existing?.apkSizeBytes);
    const notes = (body.releaseNotes && typeof body.releaseNotes === 'object'
      ? body.releaseNotes
      : existing?.releaseNotes) as AppReleaseRecord['releaseNotes'] | undefined;
    let parsedUrl: URL | null = null;
    try {
      parsedUrl = new URL(apkUrl);
    } catch {
      return null;
    }

    if (
      (body.mandatory !== undefined && typeof body.mandatory !== 'boolean') ||
      !versionName || versionName.length > 40 ||
      !Number.isSafeInteger(versionCode) || versionCode < 1 ||
      !parsedUrl || parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password ||
      !/^[a-f0-9]{64}$/.test(apkSha256) ||
      !/^[a-f0-9]{64}$/.test(signingCertificateSha256) ||
      !Number.isFinite(Date.parse(releaseDate)) ||
      !Number.isSafeInteger(minSupportedVersionCode) || minSupportedVersionCode < 1 || minSupportedVersionCode > versionCode ||
      (apkSizeBytes !== null && (!Number.isSafeInteger(apkSizeBytes) || apkSizeBytes < 1 || apkSizeBytes > 1024 * 1024 * 1024)) ||
      !notes ||
      !['newFeatures', 'improvements', 'bugFixes', 'securityUpdates'].every((key) =>
        Array.isArray(notes[key as keyof typeof notes]) &&
        (notes[key as keyof typeof notes] as unknown[]).every((item) => typeof item === 'string' && item.trim().length <= 500)
      )
    ) return null;

    const title = typeof body.title === 'string' ? body.title.trim() : existing?.title || '';
    const description = typeof body.description === 'string' ? body.description.trim() : existing?.description || '';
    const whatsNew = typeof body.whatsNew === 'string' ? body.whatsNew.trim() : existing?.whatsNew || '';
    if (!title || title.length > 100 || !description || description.length > 1000 || !whatsNew || whatsNew.length > 1000) return null;

    return {
      id: existing?.id || crypto.randomBytes(12).toString('hex'),
      versionName,
      versionCode,
      packageId: 'com.kampus.studentlife',
      title,
      description,
      whatsNew,
      releaseNotes: {
        newFeatures: [...notes.newFeatures],
        improvements: [...notes.improvements],
        bugFixes: [...notes.bugFixes],
        securityUpdates: [...notes.securityUpdates],
      },
      apkUrl,
      apkSha256,
      signingCertificateSha256,
      apkSizeBytes,
      releaseDate: new Date(releaseDate).toISOString(),
      minSupportedVersionCode,
      mandatory: Boolean(body.mandatory ?? existing?.mandatory),
      status: existing?.status || 'Draft',
      createdAt: existing?.createdAt || new Date().toISOString(),
      createdBy: existing?.createdBy || '',
      publishedAt: existing?.publishedAt || null,
      publishedBy: existing?.publishedBy || null,
    };
  };

  app.get('/api/app-releases/latest', (req: Request, res: Response) => {
    const installedVersionCode = Number(req.query.installedVersionCode);
    const packageId = String(req.query.packageId || '');
    if (packageId !== 'com.kampus.studentlife' || !Number.isSafeInteger(installedVersionCode) || installedVersionCode < 1) {
      return res.status(400).json({ code: 'INVALID_APP_VERSION', message: 'A valid app package and version code are required.' });
    }
    const latest = loadDb().appReleases
      .filter((release) => release.status === 'Published')
      .sort((a, b) => b.versionCode - a.versionCode)[0] || null;
    return res.json({
      packageId,
      installedVersionCode,
      release: latest ? toPublicRelease(latest) : null,
      updateAvailable: Boolean(latest && latest.versionCode > installedVersionCode),
      mandatory: Boolean(latest?.mandatory && latest.versionCode > installedVersionCode),
    });
  });

  app.get('/api/app-releases/history', (_req: Request, res: Response) => {
    const releases = loadDb().appReleases
      .filter((release) => release.status === 'Published')
      .sort((a, b) => b.versionCode - a.versionCode)
      .map(toPublicRelease);
    return res.json({ releases });
  });

  app.post('/api/app-releases/adoptions', async (req: Request, res: Response) => {
    const identity = await verifyBearerToken(req.header('Authorization'));
    if (!identity) return res.status(401).json({ code: 'UNAUTHORIZED', message: 'Sign in to report an app update.' });
    const releaseId = typeof req.body?.releaseId === 'string' ? req.body.releaseId : '';
    const installedVersionCode = Number(req.body?.installedVersionCode);
    const hashSecret = process.env.JWT_SECRET || process.env.CLERK_SECRET_KEY;
    if (!hashSecret) return res.status(503).json({ code: 'ADOPTION_REPORTING_UNAVAILABLE', message: 'Update reporting is temporarily unavailable.' });
    if (!releaseId || !Number.isSafeInteger(installedVersionCode) || installedVersionCode < 1) {
      return res.status(400).json({ code: 'INVALID_ADOPTION', message: 'A release and installed version are required.' });
    }
    const db = loadDb();
    const release = db.appReleases.find((item) => item.id === releaseId && item.status === 'Published');
    if (!release || installedVersionCode !== release.versionCode) {
      return res.status(400).json({ code: 'INVALID_ADOPTION', message: 'The installed app version does not match the selected release.' });
    }
    const userHash = crypto.createHmac('sha256', hashSecret).update(identity.userId).digest('hex');
    const now = new Date().toISOString();
    const adoption = db.appReleaseAdoptions.find((item) => item.releaseId === releaseId && item.userHash === userHash);
    if (adoption) {
      adoption.installedVersionCode = installedVersionCode;
      adoption.lastSeenAt = now;
    } else {
      db.appReleaseAdoptions.push({ releaseId, userHash, installedVersionCode, firstSeenAt: now, lastSeenAt: now });
    }
    saveDb(db);
    return res.status(204).end();
  });

  app.get('/api/admin/app-releases', requireAdminAuth(undefined, true), (_req: Request, res: Response) => {
    const db = loadDb();
    const adoptionCounts = db.appReleases.reduce<Record<string, number>>((counts, release) => {
      counts[release.id] = db.appReleaseAdoptions.filter((item) => item.releaseId === release.id).length;
      return counts;
    }, {});
    return res.json({ releases: [...db.appReleases].sort((a, b) => b.versionCode - a.versionCode), adoptionCounts });
  });

  app.post('/api/admin/app-releases', requireAdminAuth(undefined, true), (req: Request, res: Response) => {
    const db = loadDb();
    const release = parseReleaseBody(req.body || {});
    if (!release) return res.status(400).json({ code: 'INVALID_RELEASE', message: 'Check the release details, HTTPS APK URL, SHA-256 values, and release notes.' });
    release.createdBy = String((req as any).adminMember.email);
    db.appReleases.push(release);
    appendAudit(db, release.createdBy, 'super_admin', 'CREATE_ANDROID_RELEASE_DRAFT', release.versionName, 'Success');
    saveDb(db);
    return res.status(201).json({ release });
  });

  app.put('/api/admin/app-releases/:releaseId', requireAdminAuth(undefined, true), (req: Request, res: Response) => {
    const db = loadDb();
    const existing = db.appReleases.find((item) => item.id === req.params.releaseId);
    if (!existing) return res.status(404).json({ code: 'RELEASE_NOT_FOUND', message: 'Release not found.' });
    if (existing.status !== 'Draft') return res.status(409).json({ code: 'RELEASE_NOT_EDITABLE', message: 'Only draft releases can be edited.' });
    const updated = parseReleaseBody(req.body || {}, existing);
    if (!updated) return res.status(400).json({ code: 'INVALID_RELEASE', message: 'Check the release details, HTTPS APK URL, SHA-256 values, and release notes.' });
    Object.assign(existing, updated);
    saveDb(db);
    return res.json({ release: existing });
  });

  app.post('/api/admin/app-releases/:releaseId/publish', requireAdminAuth(undefined, true), (req: Request, res: Response) => {
    const db = loadDb();
    const release = db.appReleases.find((item) => item.id === req.params.releaseId);
    if (!release) return res.status(404).json({ code: 'RELEASE_NOT_FOUND', message: 'Release not found.' });
    if (release.status !== 'Draft') return res.status(409).json({ code: 'RELEASE_NOT_DRAFT', message: 'Only draft releases can be published.' });
    const trustedFingerprint = normalizeSha256(process.env.ANDROID_RELEASE_CERT_SHA256 || '');
    if (!/^[a-f0-9]{64}$/.test(trustedFingerprint)) {
      return res.status(503).json({ code: 'ANDROID_SIGNING_CERT_NOT_CONFIGURED', message: 'Android release publishing is blocked until the production signing certificate fingerprint is configured.' });
    }
    if (trustedFingerprint === DEFAULT_ANDROID_DEBUG_CERT_SHA256) {
      return res.status(503).json({ code: 'ANDROID_DEBUG_SIGNING_CERT_REJECTED', message: 'Android release publishing cannot use the development debug signing certificate.' });
    }
    if (release.signingCertificateSha256 !== trustedFingerprint) {
      return res.status(400).json({ code: 'ANDROID_SIGNING_CERT_MISMATCH', message: 'The release signing certificate does not match the trusted production certificate.' });
    }
    const latestVersionCode = Math.max(0, ...db.appReleases.filter((item) => item.status === 'Published').map((item) => item.versionCode));
    if (release.versionCode <= latestVersionCode) {
      return res.status(409).json({ code: 'ANDROID_VERSION_CODE_NOT_INCREASING', message: 'Published Android version codes must increase.' });
    }
    release.status = 'Published';
    release.publishedAt = new Date().toISOString();
    release.publishedBy = String((req as any).adminMember.email);
    bumpPlatformVersion(db, 'config');
    appendAudit(db, release.publishedBy, 'super_admin', 'PUBLISH_ANDROID_RELEASE', release.versionName, 'Success');
    saveDb(db);
    return res.json({ release });
  });

  app.post('/api/admin/app-releases/:releaseId/unpublish', requireAdminAuth(undefined, true), (req: Request, res: Response) => {
    const db = loadDb();
    const release = db.appReleases.find((item) => item.id === req.params.releaseId);
    if (!release) return res.status(404).json({ code: 'RELEASE_NOT_FOUND', message: 'Release not found.' });
    if (release.status !== 'Published') return res.status(409).json({ code: 'RELEASE_NOT_PUBLISHED', message: 'Only published releases can be unpublished.' });
    release.status = 'Unpublished';
    bumpPlatformVersion(db, 'config');
    appendAudit(db, String((req as any).adminMember.email), 'super_admin', 'UNPUBLISH_ANDROID_RELEASE', release.versionName, 'Success');
    saveDb(db);
    return res.json({ release });
  });

  app.delete('/api/admin/app-releases/:releaseId', requireAdminAuth(undefined, true), (req: Request, res: Response) => {
    const db = loadDb();
    const release = db.appReleases.find((item) => item.id === req.params.releaseId);
    if (!release) return res.status(404).json({ code: 'RELEASE_NOT_FOUND', message: 'Release not found.' });
    if (release.status === 'Published') {
      return res.status(409).json({ code: 'CANNOT_DELETE_PUBLISHED_RELEASE', message: 'Unpublish an active release before deleting it.' });
    }
    db.appReleases = db.appReleases.filter((item) => item.id !== req.params.releaseId);
    appendAudit(db, String((req as any).adminMember.email), 'super_admin', 'DELETE_ANDROID_RELEASE', release.versionName, 'Success');
    saveDb(db);
    return res.json({ ok: true, deletedId: req.params.releaseId });
  });

  // =========================================================
  // PUBLIC CONFIG ENDPOINTS (Consumed live by Student App)
  // =========================================================
  app.get('/api/public/site-config', (_req: Request, res: Response) => {
    const db = loadDb();
    const nowIso = new Date().toISOString();
    const now = nowIso.slice(0, 10);

    // Promote any Scheduled CMS pages whose scheduledPublishAt timestamp has arrived
    let promoted = false;
    for (const p of db.pages) {
      if (p.status === 'Scheduled' && p.scheduledPublishAt && p.scheduledPublishAt <= nowIso) {
        p.status = 'Published';
        p.publishedAt = p.publishedAt || nowIso;
        promoted = true;
      }
    }
    if (promoted) {
      bumpPlatformVersion(db, 'content');
      saveDb(db);
    }

    const activeAds = db.ads.filter((ad) => ad.status === 'Active' && (!ad.endDate || ad.endDate >= now));
    const payload: PublicPlatformConfig = {
      website: db.websiteConfig,
      homepageSections: [...db.homepagePublished].sort((a, b) => a.order - b.order),
      navigation: db.navigation,
      features: db.features
        .filter((f) => !f.archived)
        .map((f) => ({
          id: f.id,
          name: f.name,
          description: f.description,
          iconName: f.iconName,
          category: f.category,
          route: f.route,
          enabled: f.enabled,
          visible: f.visible,
          maintenanceMode: f.maintenanceMode,
          maintenanceMessage: f.maintenanceMessage,
          accessPermission: f.accessPermission,
          archived: Boolean(f.archived),
        })),
      ads: activeAds,
      pages: db.pages
        .filter((p) => p.status === 'Published')
        .map((p) => ({
          id: p.id,
          title: p.title,
          slug: p.slug,
          pageType: p.pageType,
          status: p.status,
          visibility: p.visibility,
        })),
      version: {
        configVersion: db.configVersion || 1,
        contentVersion: db.contentVersion || 1,
        updatedAt: db.websiteConfig.updatedAt,
      },
    };
    res.json(payload);
  });

  app.get('/api/public/pages/:slug', (req: Request, res: Response) => {
    const db = loadDb();
    const slug = String(req.params.slug || '').toLowerCase().trim();
    const page = db.pages.find((p) => p.slug.toLowerCase() === slug && p.status === 'Published');
    if (!page) {
      return res.status(404).json({ code: 'PAGE_NOT_FOUND', message: 'Requested CMS page is unavailable or unpublished.' });
    }
    res.json({ page });
  });

  app.post('/api/public/ads/:id/track', (req: Request, res: Response) => {
    const db = loadDb();
    const ad = db.ads.find((a) => a.id === req.params.id);
    if (!ad) return res.status(404).json({ error: 'Not found' });
    const kind = req.body?.event === 'click' ? 'clicks' : 'impressions';
    ad[kind] += 1;
    saveDb(db);
    res.json({ ok: true, impressions: ad.impressions, clicks: ad.clicks });
  });

  app.post('/api/public/check-student-access', (req: Request, res: Response) => {
    const db = loadDb();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const users = aggregateUnifiedUsers(db);
    const matched = users.find((u) => u.email.toLowerCase() === email || u.enrollmentNo.toLowerCase() === email);
    const suspended = matched ? db.suspendedUserIds.includes(matched.userId) : false;
    res.json({
      allowLogin: db.websiteConfig.allowLogin,
      allowRegistration: db.websiteConfig.allowRegistration,
      maintenanceMode: db.websiteConfig.maintenanceMode,
      siteActive: db.websiteConfig.siteActive,
      suspended,
    });
  });

  app.get('/api/admin/media/file/:id', (req: Request, res: Response) => {
    const db = loadDb();
    const asset = db.mediaAssets.find((m) => m.id === req.params.id);
    if (!asset) return res.status(404).send('Media not found');
    if (asset.url.startsWith('/src/')) {
      return res.redirect(asset.url);
    }
    const diskPath = path.join(MEDIA_DIR, asset.id);
    if (!fs.existsSync(diskPath)) {
      return res.status(404).send('Media file missing from disk');
    }
    res.setHeader('Content-Type', asset.mimeType || 'application/octet-stream');
    fs.createReadStream(diskPath).pipe(res);
  });

  // =========================================================
  // ADMIN AUTHENTICATION, BOOTSTRAP & SESSIONS
  // =========================================================
  app.post('/api/admin/bootstrap', async (req: Request, res: Response) => {
    const expectedPasskey = (process.env.SUPER_ADMIN_BOOTSTRAP_PASSKEY || '').trim();
    const providedPasskey = String(req.header('X-Bootstrap-Passkey') || req.body?.passkey || '').trim();
    if (!expectedPasskey || !providedPasskey) {
      return res.status(403).json({ code: 'BOOTSTRAP_FORBIDDEN', message: 'Valid bootstrap authorization passkey is required.' });
    }
    const a = Buffer.from(providedPasskey);
    const b = Buffer.from(expectedPasskey);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(403).json({ code: 'BOOTSTRAP_FORBIDDEN', message: 'Invalid bootstrap authorization passkey.' });
    }

    const db = loadDb();
    const targetEmail = String(req.body?.email || process.env.SUPER_ADMIN_EMAIL || 'kumark04906@gmail.com')
      .trim()
      .toLowerCase();
    if (!targetEmail.includes('@')) {
      return res.status(400).json({ code: 'INVALID_EMAIL', message: 'Valid Super Admin email is required.' });
    }

    // One-time guard: fail closed with 409 if this Super Admin or any primary super_admin already exists
    const existingMember = db.teamMembers.find(
      (m) => m.email.toLowerCase() === targetEmail || (m.roleId === 'super_admin' && m.email.toLowerCase() === 'kumark04906@gmail.com')
    );
    if (existingMember) {
      return res.status(409).json({
        code: 'SUPER_ADMIN_ALREADY_PROVISIONED',
        message: 'Initial Super Admin account has already been provisioned.',
      });
    }

    const password = String(req.body?.password || process.env.SUPER_ADMIN_INITIAL_PASSWORD || '').trim();
    if (password.length < 8) {
      return res.status(400).json({ code: 'WEAK_PASSWORD', message: 'Super Admin password must be at least 8 characters.' });
    }

    const now = new Date().toISOString();
    const id = `adm-owner-${crypto.randomBytes(4).toString('hex')}`;
    const hashed = hashPassword(password);
    const mustChangePassword = Boolean(req.body?.forcePasswordChange ?? !req.body?.password);
    const member: AdminTeamMember = {
      id,
      name: String(req.body?.name || 'KAMPUS Super Admin').trim(),
      email: targetEmail,
      roleId: 'super_admin',
      status: 'Active',
      mustChangePassword,
      lastLoginAt: null,
      createdAt: now,
    };

    db.teamMembers.push(member);
    db.credentials.push({ adminId: id, passwordSalt: hashed.salt, passwordHash: hashed.hash });
    appendAudit(db, targetEmail, 'super_admin', 'BOOTSTRAP_SUPER_ADMIN', targetEmail, 'Success');
    saveDb(db);

    if (isDatabaseConnected()) {
      try {
        await query(
          `INSERT INTO admin_users (id, email, name, password_hash, password_salt, role_id, status, must_change_password)
           VALUES ($1, $2, $3, $4, $5, 'super_admin', 'Active', $6)
           ON CONFLICT (email) DO NOTHING`,
          [id, targetEmail, member.name, hashed.hash, hashed.salt, mustChangePassword]
        );
      } catch (err: any) {
        console.warn('[Bootstrap PG Admin Sync Notice]:', err.message);
      }
    }

    return res.status(201).json({
      ok: true,
      admin: { id: member.id, email: member.email, name: member.name, roleId: member.roleId, status: member.status, mustChangePassword },
    });
  });

  app.post('/api/admin/auth/login', async (req: Request, res: Response) => {
    const db = loadDb();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const ua = String(req.header('user-agent') || 'Unknown Browser');
    const ip = String(req.ip || req.socket.remoteAddress || '127.0.0.1');

    let member: AdminTeamMember | undefined = db.teamMembers.find((m) => m.email.toLowerCase() === email);
    let cred = member ? db.credentials.find((c) => c.adminId === member!.id) : null;

    // Verify against PostgreSQL admin_users table with real credentials
    if (isDatabaseConnected()) {
      try {
        const pgAdmin = await query(
          'SELECT id, email, name, password_hash, password_salt, role_id, status, COALESCE(must_change_password, false) AS must_change_password FROM admin_users WHERE email = $1',
          [email]
        );
        if (pgAdmin.rows.length > 0) {
          const row = pgAdmin.rows[0];
          if (!member) {
            member = {
              id: row.id,
              email: row.email,
              name: row.name,
              roleId: row.role_id,
              status: row.status,
              mustChangePassword: Boolean(row.must_change_password),
              createdAt: new Date().toISOString(),
              lastLoginAt: null,
            };
          } else if (row.must_change_password !== undefined) {
            member.mustChangePassword = Boolean(member.mustChangePassword || row.must_change_password);
          }
          if (row.password_hash && row.password_salt) {
            cred = {
              adminId: row.id,
              passwordHash: row.password_hash,
              passwordSalt: row.password_salt,
            };
          }
        }
      } catch (err: any) {
        console.warn('[Admin DB Check Notice]:', err.message);
      }
    }

    if (!member || !cred || !verifyPassword(password, cred.passwordSalt, cred.passwordHash)) {
      db.loginEvents.unshift({
        id: `log-${Date.now()}`,
        email: email || 'unknown',
        success: false,
        reason: 'Invalid administrator email or password',
        timestamp: new Date().toISOString(),
        ipAddress: ip,
        userAgent: ua,
      });
      db.loginEvents = db.loginEvents.slice(0, 200);
      saveDb(db);
      return res.status(401).json({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid administrator credentials.',
      });
    }

    if (member.status !== 'Active') {
      db.loginEvents.unshift({
        id: `log-${Date.now()}`,
        email: member.email,
        adminName: member.name,
        roleId: member.roleId,
        success: false,
        reason: 'Administrator account is suspended',
        timestamp: new Date().toISOString(),
        ipAddress: ip,
        userAgent: ua,
      });
      saveDb(db);
      return res.status(403).json({
        code: 'ACCOUNT_SUSPENDED',
        message: 'This administrator account is currently suspended.',
      });
    }

    if (!db.teamMembers.some((teamMember) => teamMember.id === member!.id)) {
      db.teamMembers.push(member);
    }
    if (!db.credentials.some((credential) => credential.adminId === member!.id)) {
      db.credentials.push(cred);
    }

    const sessionId = `adm-sess-${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const session: AdminSessionRecord = {
      id: sessionId,
      adminId: member.id,
      adminEmail: member.email,
      adminName: member.name,
      roleId: member.roleId,
      createdAt: now,
      lastActiveAt: now,
      userAgent: ua,
      ipAddress: ip,
      active: true,
    };
    db.sessions.unshift(session);
    member.lastLoginAt = now;
    db.loginEvents.unshift({
      id: `log-${Date.now()}`,
      email: member.email,
      adminName: member.name,
      roleId: member.roleId,
      success: true,
      reason: 'Authenticated via KAMPUS Admin Portal',
      timestamp: now,
      ipAddress: ip,
      userAgent: ua,
    });
    appendAudit(db, member.email, member.roleId, 'ADMIN_LOGIN', 'Admin Portal Session', 'Success');
    saveDb(db);

    const token = signSessionToken(db.tokenSecret, sessionId, member.id);
    const permissions = getEffectivePermissions(db, member);
    const roleDef = db.roles.find((r) => r.id === member.roleId);
    res.json({
      token,
      admin: member,
      roleName: roleDef?.name || member.roleId,
      permissions,
      session,
      mustChangePassword: Boolean(member.mustChangePassword),
    });
  });

  app.get('/api/admin/auth/session', requireAdminAuth('view'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const roleDef = db.roles.find((r) => r.id === member.roleId);
    res.json({
      admin: member,
      roleName: roleDef?.name || member.roleId,
      permissions: (req as any).adminPermissions,
      session: (req as any).adminSession,
      mustChangePassword: Boolean(member.mustChangePassword),
    });
  });

  app.post('/api/admin/auth/change-password', requireAdminAuth(), async (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (!currentPassword || newPassword.length < 8) {
      return res.status(400).json({ code: 'INVALID_PASSWORD_PAYLOAD', message: 'Current password and new password (min 8 chars) are required.' });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ code: 'PASSWORD_UNCHANGED', message: 'New password must be different from your current password.' });
    }

    const cred = db.credentials.find((c) => c.adminId === member.id);
    if (!cred || !verifyPassword(currentPassword, cred.passwordSalt, cred.passwordHash)) {
      return res.status(401).json({ code: 'INVALID_CURRENT_PASSWORD', message: 'Current password is incorrect.' });
    }

    const nextHashed = hashPassword(newPassword);
    cred.passwordSalt = nextHashed.salt;
    cred.passwordHash = nextHashed.hash;
    member.mustChangePassword = false;
    appendAudit(db, member.email, member.roleId, 'CHANGE_ADMIN_PASSWORD', member.email, 'Success');
    saveDb(db);

    if (isDatabaseConnected()) {
      try {
        await query(
          'UPDATE admin_users SET password_hash = $1, password_salt = $2, must_change_password = false WHERE id = $3 OR email = $4',
          [nextHashed.hash, nextHashed.salt, member.id, member.email]
        );
      } catch (err: any) {
        console.warn('[PG Password Change Sync Notice]:', err.message);
      }
    }

    return res.json({ ok: true, mustChangePassword: false });
  });

  app.post('/api/admin/auth/reset-with-passkey', async (req: Request, res: Response) => {
    const expectedPasskey = (process.env.SUPER_ADMIN_BOOTSTRAP_PASSKEY || '').trim();
    const providedPasskey = String(req.header('X-Bootstrap-Passkey') || req.body?.passkey || '').trim();
    if (!expectedPasskey || !providedPasskey) {
      return res.status(403).json({ code: 'PASSKEY_REQUIRED', message: 'Valid bootstrap authorization passkey is required.' });
    }
    const a = Buffer.from(providedPasskey);
    const b = Buffer.from(expectedPasskey);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(403).json({ code: 'INVALID_PASSKEY', message: 'Invalid bootstrap authorization passkey.' });
    }

    const email = String(req.body?.email || process.env.SUPER_ADMIN_EMAIL || 'kumark04906@gmail.com').trim().toLowerCase();
    const newPassword = String(req.body?.newPassword || '').trim();
    if (!email.includes('@') || newPassword.length < 8) {
      return res.status(400).json({ code: 'INVALID_RESET_PAYLOAD', message: 'Valid email and password (min 8 chars) are required.' });
    }

    const db = loadDb();
    let member = db.teamMembers.find((m) => m.email.toLowerCase() === email);
    const nextHashed = hashPassword(newPassword);
    if (!member) {
      const id = `adm-owner-${crypto.randomBytes(4).toString('hex')}`;
      member = {
        id,
        name: 'KAMPUS Super Admin',
        email,
        roleId: 'super_admin',
        status: 'Active',
        mustChangePassword: false,
        lastLoginAt: null,
        createdAt: new Date().toISOString(),
      };
      db.teamMembers.push(member);
    } else {
      member.roleId = 'super_admin';
      member.status = 'Active';
      member.mustChangePassword = false;
    }

    db.credentials = db.credentials.filter((c) => c.adminId !== member!.id);
    db.credentials.push({ adminId: member.id, passwordHash: nextHashed.hash, passwordSalt: nextHashed.salt });
    appendAudit(db, email, 'super_admin', 'PASSKEY_PASSWORD_RESET', email, 'Success');
    saveDb(db);

    if (isDatabaseConnected()) {
      try {
        await query(
          `INSERT INTO admin_users (id, email, name, password_hash, password_salt, role_id, status, must_change_password)
           VALUES ($1, $2, $3, $4, $5, 'super_admin', 'Active', false)
           ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, password_salt = EXCLUDED.password_salt, role_id = 'super_admin', status = 'Active', must_change_password = false`,
          [member.id, email, member.name, nextHashed.hash, nextHashed.salt]
        );
      } catch (err: any) {
        console.warn('[PG Passkey Reset Sync Notice]:', err.message);
      }
    }

    return res.json({ ok: true, email: member.email, roleId: member.roleId });
  });

  app.post('/api/admin/auth/logout', requireAdminAuth(), (req: Request, res: Response) => {
    const db = loadDb();
    const session = (req as any).adminSession as AdminSessionRecord;
    const member = (req as any).adminMember as AdminTeamMember;
    const target = db.sessions.find((s) => s.id === session.id);
    if (target) target.active = false;
    appendAudit(db, member.email, member.roleId, 'ADMIN_LOGOUT', 'Admin Portal Session', 'Success');
    saveDb(db);
    res.json({ ok: true });
  });

  // =========================================================
  // OVERVIEW, GLOBAL SEARCH & ANALYTICS
  // =========================================================
  const handleAdminOverview = (_req: Request, res: Response) => {
    const db = loadDb();
    const users = aggregateUnifiedUsers(db);
    const content = aggregateUnifiedContent(db);
    const tickets = aggregateSupportTickets(db);
    const eventsDb = readModuleStore<any>('events_clubs', STORE_PATHS.eventsClubs, {});
    const collegesDb = readModuleStore<any>('college_explorer', STORE_PATHS.collegeExplorer, {});
    const careerDb = readModuleStore<any>('career', STORE_PATHS.career, {});
    const marketDb = readModuleStore<any>('market', STORE_PATHS.market, {});
    const usageMap = computeFeatureUsageMap(db);

    const nowMs = Date.now();
    const sevenDaysMs = 7 * 86400000;
    const newRegistrations = users.filter((u) => nowMs - new Date(u.registeredAt).getTime() <= sevenDaysMs).length;
    const suspendedUsers = users.filter((u) => u.accountStatus === 'Suspended').length;
    const activeUsers = users.filter((u) => u.accountStatus === 'Active').length;
    const activeFeatures = db.features.filter((f) => f.enabled && !f.maintenanceMode && !f.archived).length;
    const pendingReports = tickets.filter((t) => (t.type === 'Content Report' || t.type === 'Safety Report') && t.status !== 'Resolved' && t.status !== 'Closed').length;
    const openSupportTickets = tickets.filter((t) => t.status !== 'Resolved' && t.status !== 'Closed').length;

    const opportunities = Array.isArray(careerDb.opportunities) ? careerDb.opportunities : [];
    const totalInternships = opportunities.filter((o: any) =>
      String(o.opportunityType || '').toLowerCase().includes('intern')
    ).length;
    const publishedEvents = (eventsDb.events || []).filter(
      (ev: any) => !['Draft', 'Pending Approval', 'Unpublished', 'Archived'].includes(ev.status)
    ).length;

    const featureBreakdown = db.features.map((f) => ({
      id: f.id,
      name: f.name,
      category: f.category,
      enabled: f.enabled,
      archived: Boolean(f.archived),
      recordsCount: usageMap[f.id] || 0,
    }));

    const health = getSystemHealth(db);
    const integrations = getIntegrationStatuses();

    return res.json({
      success: true,
      metrics: {
        totalUsers: users.length,
        activeUsers,
        newRegistrations,
        suspendedUsers,
        totalPublishedContent: content.filter((c) => c.status === 'Published' || c.status === 'Featured').length,
        totalActiveFeatures: activeFeatures,
        totalFeatures: db.features.filter((f) => !f.archived).length,
        totalEvents: (eventsDb.events || []).length,
        publishedEvents,
        totalColleges: (collegesDb.colleges || []).length,
        totalJobPostings: opportunities.length,
        totalInternships,
        totalListings: (marketDb.listings || []).length,
        pendingReports,
        pendingSupportTickets: openSupportTickets,
      },
      kpis: {
        totalUsers: users.length,
        activeUsers,
        suspendedUsers,
        newRegistrations,
        activeFeatures,
        totalFeatures: db.features.length,
        totalContentItems: content.length,
        pendingReports,
        openSupportTickets,
        eventsCount: (eventsDb.events || []).length,
      },
      featureBreakdown,
      recentUsers: users.slice(0, 6),
      recentContent: content.slice(0, 6),
      recentAuditLogs: db.auditLogs.slice(0, 12),
      recentAudits: db.auditLogs.slice(0, 15),
      recentTickets: tickets.slice(0, 6),
      systemHealth: health,
      health,
      integrationsSummary: {
        total: integrations.length,
        connected: integrations.filter((i) => i.connectionStatus === 'Connected').length,
        notConfigured: integrations.filter((i) => i.connectionStatus === 'Not Configured').length,
      },
    });
  };

  app.get('/api/admin/overview', requireAdminAuth('view'), handleAdminOverview);
  app.get('/api/admin/dashboard', requireAdminAuth('view'), handleAdminOverview);

  app.get('/api/admin/verifications', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const idDb = safeReadJson<any>(STORE_PATHS.kampusId) || { verificationRequests: [], cards: [] };
    res.json({
      success: true,
      verifications: idDb.verificationRequests || [],
      cards: idDb.cards || [],
    });
  });

  app.patch('/api/admin/verifications/:id', requireAdminAuth('approve'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const idDb = safeReadJson<any>(STORE_PATHS.kampusId) || { verificationRequests: [], cards: [] };
    const reqList = idDb.verificationRequests || [];
    const target = reqList.find((r: any) => r.id === req.params.id || r.cardId === req.params.id);
    if (!target) {
      return res.status(404).json({ success: false, message: 'Verification request not found.' });
    }
    const status = req.body?.status === 'Rejected' ? 'Rejected' : 'Approved';
    target.status = status;
    target.reviewedBy = member.email;
    target.reviewedAt = new Date().toISOString();
    const card = (idDb.cards || []).find((c: any) => c.id === target.cardId || c.userId === target.userId);
    if (card) {
      card.verificationStatus = status === 'Approved' ? 'Verified' : 'Rejected';
      card.updatedAt = target.reviewedAt;
    }
    writeJsonSafe(STORE_PATHS.kampusId, idDb);
    appendAudit(db, member.email, member.roleId, `VERIFICATION_${status.toUpperCase()}`, req.params.id, 'Success');
    saveDb(db);
    return res.json({ success: true, verification: target, card });
  });

  app.get('/api/admin/analytics', requireAdminAuth('view'), (req: Request, res: Response) => {
    const db = loadDb();
    const fromDate = String(req.query.from || '');
    const toDate = String(req.query.to || '');
    const inRange = (iso?: string) => {
      if (!iso) return true;
      const d = iso.slice(0, 10);
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    };

    const users = aggregateUnifiedUsers(db).filter((u) => inRange(u.registeredAt));
    const content = aggregateUnifiedContent(db).filter((c) => inRange(c.createdAt));
    const tickets = aggregateSupportTickets(db).filter((t) => inRange(t.createdAt));
    const eventsDb = safeReadJson<any>(STORE_PATHS.eventsClubs) || {};
    const marketDb = safeReadJson<any>(STORE_PATHS.market) || {};
    const rewardsDb = safeReadJson<any>(STORE_PATHS.rewards) || {};
    const usageMap = computeFeatureUsageMap(db);

    const contentByModule = ['Study Hub', 'Notes Exchange', 'Community', 'Career', 'College Explorer', 'Events', 'Marketplace'].map(
      (mod) => ({
        module: mod,
        count: content.filter((c) => c.module === mod).length,
      })
    );

    const featureRecords = db.features.map((f) => ({
      id: f.id,
      name: f.name,
      category: f.category,
      enabled: f.enabled,
      count: usageMap[f.id] || 0,
    }));

    const marketplaceByCategory: Record<string, number> = {};
    for (const lst of marketDb.listings || []) {
      const cat = lst.category || 'Other';
      marketplaceByCategory[cat] = (marketplaceByCategory[cat] || 0) + 1;
    }

    res.json({
      dateRange: { from: fromDate || null, to: toDate || null },
      usersSummary: {
        totalInRange: users.length,
        verifiedCount: users.filter((u) => u.isVerified).length,
        suspendedCount: users.filter((u) => u.accountStatus === 'Suspended').length,
      },
      contentByModule,
      featureRecords,
      eventsSummary: {
        totalEvents: (eventsDb.events || []).length,
        totalClubs: (eventsDb.clubs || []).length,
        totalRegistrations: (eventsDb.registrations || []).length,
      },
      marketplaceSummary: {
        totalListings: (marketDb.listings || []).length,
        activeCategories: Object.entries(marketplaceByCategory).map(([category, count]) => ({ category, count })),
      },
      rewardsSummary: {
        walletsCount: Object.keys(rewardsDb.wallets || {}).length,
        transactionsCount: (rewardsDb.transactions || []).length,
        redemptionsCount: (rewardsDb.redemptions || []).length,
        activeChallenges: (rewardsDb.challenges || []).length,
      },
      supportSummary: {
        totalTickets: tickets.length,
        openTickets: tickets.filter((t) => t.status === 'Open' || t.status === 'In Progress').length,
        resolvedTickets: tickets.filter((t) => t.status === 'Resolved' || t.status === 'Closed').length,
      },
      appReleaseSummary: {
        totalReleases: db.appReleases.length,
        publishedReleases: db.appReleases.filter((r) => r.status === 'Published').length,
        latestVersion: db.appReleases.filter((r) => r.status === 'Published').sort((a, b) => b.versionCode - a.versionCode)[0]?.versionName || null,
        adoptionsCount: db.appReleaseAdoptions.length,
      },
    });
  });

  app.get('/api/admin/search', requireAdminAuth('view'), (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const db = loadDb();
    if (!q) return res.json({ results: [] });

    const results: Array<{ kind: string; id: string; title: string; subtitle: string; section: string }> = [];

    for (const u of aggregateUnifiedUsers(db)) {
      if (u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.enrollmentNo.toLowerCase().includes(q)) {
        results.push({ kind: 'Student', id: u.userId, title: u.name, subtitle: `${u.enrollmentNo} · ${u.college}`, section: 'users' });
      }
    }
    for (const f of db.features) {
      if (f.name.toLowerCase().includes(q) || f.description.toLowerCase().includes(q) || f.category.toLowerCase().includes(q)) {
        results.push({ kind: 'Module', id: f.id, title: f.name, subtitle: `${f.archived ? 'Archived' : f.enabled ? 'Enabled' : 'Disabled'} · ${f.category}`, section: 'features' });
      }
    }
    for (const p of db.pages) {
      if (p.title.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q)) {
        results.push({ kind: 'CMS Page', id: p.id, title: p.title, subtitle: `/page/${p.slug} · ${p.status}`, section: 'pages' });
      }
    }
    for (const s of db.homepageDraft) {
      if (s.label.toLowerCase().includes(q) || s.heading.toLowerCase().includes(q)) {
        results.push({ kind: 'Homepage Section', id: s.id, title: s.label, subtitle: s.heading, section: 'homepage' });
      }
    }
    for (const r of db.academicResources) {
      if (r.title.toLowerCase().includes(q) || r.subjectCode.toLowerCase().includes(q) || r.category.toLowerCase().includes(q)) {
        results.push({ kind: 'Study Resource', id: r.id, title: r.title, subtitle: `${r.subjectCode} · ${r.status}`, section: 'academic' });
      }
    }
    for (const rel of db.appReleases) {
      if (rel.title.toLowerCase().includes(q) || rel.versionName.toLowerCase().includes(q)) {
        results.push({ kind: 'Android Release', id: rel.id, title: `${rel.title} (${rel.versionName})`, subtitle: `${rel.status} · Code ${rel.versionCode}`, section: 'app-releases' });
      }
    }
    for (const m of db.mediaAssets) {
      if (m.name.toLowerCase().includes(q) || m.folder.toLowerCase().includes(q)) {
        results.push({ kind: 'Media Asset', id: m.id, title: m.name, subtitle: `${m.folder} · ${m.mimeType}`, section: 'media' });
      }
    }
    for (const c of aggregateUnifiedContent(db)) {
      if (c.title.toLowerCase().includes(q) || c.module.toLowerCase().includes(q)) {
        results.push({
          kind: c.module,
          id: c.id,
          title: c.title,
          subtitle: `${c.status} · ${c.author}`,
          section: c.module === 'College Explorer' ? 'colleges' : c.module === 'Events' ? 'events' : c.module === 'Marketplace' ? 'marketplace' : c.module === 'Career' ? 'events' : 'content',
        });
      }
    }
    for (const t of aggregateSupportTickets(db)) {
      if (t.subject.toLowerCase().includes(q) || t.requesterName.toLowerCase().includes(q)) {
        results.push({ kind: 'Support Ticket', id: t.id, title: t.subject, subtitle: `${t.status} · ${t.type}`, section: 'support' });
      }
    }

    res.json({ results: results.slice(0, 30) });
  });

  // =========================================================
  // WEBSITE CONTROL CENTER & GLOBAL SETTINGS
  // =========================================================
  app.get('/api/admin/website', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ config: db.websiteConfig, versions: db.websiteVersions });
  });

  app.put('/api/admin/website', requireAdminAuth('configure', true), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const patch = (req.body?.config || req.body) as Partial<WebsiteConfig>;
    const note = String(req.body?.note || 'Updated website configuration');

    const prev = db.websiteConfig;
    const next: WebsiteConfig = {
      ...prev,
      ...patch,
      siteName: String(patch.siteName ?? prev.siteName).trim() || 'KAMPUS',
      updatedAt: new Date().toISOString(),
      updatedBy: member.email,
    };

    db.websiteConfig = next;
    db.websiteVersions.unshift({
      id: `wver-${Date.now()}`,
      createdAt: next.updatedAt,
      createdBy: member.email,
      note,
      snapshot: next,
    });
    db.websiteVersions = db.websiteVersions.slice(0, 30);
    bumpPlatformVersion(db, 'config');
    appendAudit(db, member.email, member.roleId, 'UPDATE_WEBSITE_CONFIG', 'Website Control Center', 'Success', {
      siteActive: next.siteActive,
      maintenanceMode: next.maintenanceMode,
      allowRegistration: next.allowRegistration,
    });
    saveDb(db);
    res.json({ config: next, versions: db.websiteVersions });
  });

  app.post('/api/admin/website/restore/:versionId', requireAdminAuth('configure', true), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const ver = db.websiteVersions.find((v) => v.id === req.params.versionId);
    if (!ver) return res.status(404).json({ message: 'Version not found.' });

    db.websiteConfig = {
      ...ver.snapshot,
      updatedAt: new Date().toISOString(),
      updatedBy: `${member.email} (restored)`,
    };
    bumpPlatformVersion(db, 'config');
    appendAudit(db, member.email, member.roleId, 'RESTORE_WEBSITE_VERSION', ver.id, 'Success');
    saveDb(db);
    res.json({ config: db.websiteConfig, versions: db.websiteVersions });
  });

  // =========================================================
  // HOMEPAGE VISUAL BUILDER
  // =========================================================
  app.get('/api/admin/homepage', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({
      draft: [...db.homepageDraft].sort((a, b) => a.order - b.order),
      published: [...db.homepagePublished].sort((a, b) => a.order - b.order),
      versions: db.homepageVersions,
    });
  });

  app.put('/api/admin/homepage/draft', requireAdminAuth('edit'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const sections = req.body?.sections as HomepageSectionConfig[];
    if (!Array.isArray(sections) || sections.length === 0) {
      return res.status(400).json({ message: 'Sections array is required.' });
    }
    db.homepageDraft = sections.map((s, idx) => ({ ...s, order: idx + 1 }));
    appendAudit(db, member.email, member.roleId, 'SAVE_HOMEPAGE_DRAFT', `${db.homepageDraft.length} sections`, 'Success');
    saveDb(db);
    res.json({ draft: db.homepageDraft });
  });

  app.post('/api/admin/homepage/publish', requireAdminAuth('publish'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const sections = Array.isArray(req.body?.sections)
      ? (req.body.sections as HomepageSectionConfig[]).map((s, idx) => ({ ...s, order: idx + 1 }))
      : db.homepageDraft;
    const note = String(req.body?.note || 'Published homepage layout');
    db.homepageDraft = sections;
    db.homepagePublished = JSON.parse(JSON.stringify(sections));
    db.homepageVersions.unshift({
      id: `hver-${Date.now()}`,
      publishedAt: new Date().toISOString(),
      publishedBy: member.email,
      note,
      sections: JSON.parse(JSON.stringify(sections)),
    });
    db.homepageVersions = db.homepageVersions.slice(0, 25);
    bumpPlatformVersion(db, 'both');
    appendAudit(db, member.email, member.roleId, 'PUBLISH_HOMEPAGE', 'Live Student Homepage', 'Success', { note });
    saveDb(db);
    res.json({ draft: db.homepageDraft, published: db.homepagePublished, versions: db.homepageVersions });
  });

  app.post('/api/admin/homepage/restore/:versionId', requireAdminAuth('publish'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const ver = db.homepageVersions.find((v) => v.id === req.params.versionId);
    if (!ver) return res.status(404).json({ message: 'Homepage version not found.' });
    db.homepageDraft = JSON.parse(JSON.stringify(ver.sections));
    db.homepagePublished = JSON.parse(JSON.stringify(ver.sections));
    bumpPlatformVersion(db, 'both');
    appendAudit(db, member.email, member.roleId, 'RESTORE_HOMEPAGE_VERSION', ver.id, 'Success');
    saveDb(db);
    res.json({ draft: db.homepageDraft, published: db.homepagePublished, versions: db.homepageVersions });
  });

  // =========================================================
  // PAGE MANAGEMENT CMS & NAVIGATION MANAGER
  // =========================================================
  app.get('/api/admin/pages', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ pages: db.pages });
  });

  app.post('/api/admin/pages', requireAdminAuth('create'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const p = req.body as Partial<CmsPage>;
    const rawSlug = String(p.slug || p.title || 'new-page')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!rawSlug) return res.status(400).json({ message: 'Valid page slug is required.' });

    let uniqueSlug = rawSlug;
    let i = 2;
    while (db.pages.some((ex) => ex.slug === uniqueSlug)) {
      uniqueSlug = `${rawSlug}-${i++}`;
    }

    const now = new Date().toISOString();
    const page: CmsPage = {
      id: `page-${Date.now()}`,
      title: String(p.title || 'Untitled Page').trim(),
      slug: uniqueSlug,
      pageType: p.pageType || 'standard',
      status: p.status === 'Published' && (req as any).adminPermissions.includes('publish') ? 'Published' : p.status || 'Draft',
      visibility: p.visibility || 'Public',
      scheduledPublishAt: p.scheduledPublishAt || '',
      seoTitle: p.seoTitle || p.title || 'KAMPUS Page',
      seoDescription: p.seoDescription || '',
      coverImageUrl: p.coverImageUrl || '',
      blocks: Array.isArray(p.blocks) ? p.blocks : [{ id: `blk-${Date.now()}`, type: 'heading', title: p.title || 'Untitled Page' }],
      updatedAt: now,
      updatedBy: member.email,
      publishedAt: p.status === 'Published' ? now : undefined,
    };
    db.pages.unshift(page);
    appendAudit(db, member.email, member.roleId, 'CREATE_CMS_PAGE', `/page/${page.slug}`, 'Success');
    saveDb(db);
    res.json({ page, pages: db.pages });
  });

  app.put('/api/admin/pages/:id', requireAdminAuth('edit'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const idx = db.pages.findIndex((p) => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ message: 'Page not found.' });

    const patch = req.body as Partial<CmsPage>;
    if (patch.status === 'Published' && !(req as any).adminPermissions.includes('publish')) {
      return res.status(403).json({ message: 'Publish permission is required to publish a page.' });
    }

    const cleanSlug = patch.slug
      ? patch.slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
      : db.pages[idx].slug;

    if (cleanSlug !== db.pages[idx].slug && db.pages.some((p) => p.slug === cleanSlug && p.id !== req.params.id)) {
      return res.status(409).json({ message: `Slug "${cleanSlug}" is already in use.` });
    }

    const now = new Date().toISOString();
    const updated: CmsPage = {
      ...db.pages[idx],
      ...patch,
      slug: cleanSlug,
      updatedAt: now,
      updatedBy: member.email,
      publishedAt: patch.status === 'Published' ? db.pages[idx].publishedAt || now : db.pages[idx].publishedAt,
    };
    db.pages[idx] = updated;
    appendAudit(db, member.email, member.roleId, 'UPDATE_CMS_PAGE', `/page/${updated.slug}`, 'Success', { status: updated.status });
    saveDb(db);
    res.json({ page: updated, pages: db.pages });
  });

  app.delete('/api/admin/pages/:id', requireAdminAuth('delete'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const target = db.pages.find((p) => p.id === req.params.id);
    if (!target) return res.status(404).json({ message: 'Page not found.' });
    db.pages = db.pages.filter((p) => p.id !== req.params.id);
    appendAudit(db, member.email, member.roleId, 'DELETE_CMS_PAGE', target.title, 'Success');
    saveDb(db);
    res.json({ pages: db.pages });
  });

  app.get('/api/admin/navigation', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ navigation: db.navigation });
  });

  app.put('/api/admin/navigation', requireAdminAuth('edit'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const incoming = req.body as NavigationConfig;

    const validateDest = (dest: string) =>
      dest.startsWith('/') || dest.startsWith('http://') || dest.startsWith('https://');

    const groups = [
      ...(incoming.headerMenu || []),
      ...(incoming.sidebarCategories || []),
      ...(incoming.dashboardQuickLinks || []),
      ...(incoming.footerAcademic || []),
      ...(incoming.footerSupport || []),
    ];
    for (const item of groups) {
      if (!item.label?.trim() || !validateDest(item.destination || '')) {
        return res.status(400).json({ message: `Invalid navigation destination for "${item.label || 'item'}".` });
      }
    }

    // Preserve essential account link
    const hasAccount = (incoming.sidebarCategories || []).some((s) => s.destination.startsWith('/account'));
    if (!hasAccount) {
      return res.status(400).json({ message: 'Account & Settings navigation must remain preserved.' });
    }

    db.navigation = {
      ...incoming,
      updatedAt: new Date().toISOString(),
    };
    bumpPlatformVersion(db, 'config');
    appendAudit(db, member.email, member.roleId, 'UPDATE_NAVIGATION', 'Global Site Navigation', 'Success');
    saveDb(db);
    res.json({ navigation: db.navigation });
  });

  // =========================================================
  // DYNAMIC MODULE REGISTRY & FEATURE MANAGEMENT CENTER
  // =========================================================
  const handleGetFeatures = (_req: Request, res: Response) => {
    const db = loadDb();
    const usage = computeFeatureUsageMap(db);
    const enriched = db.features.map((f) => ({ ...f, usageCount: usage[f.id] || 0 }));
    res.json({ features: enriched, modules: enriched });
  };
  app.get('/api/admin/features', requireAdminAuth('view'), handleGetFeatures);
  app.get('/api/admin/modules', requireAdminAuth('view'), handleGetFeatures);

  const handleCreateFeature = (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const b = (req.body || {}) as Partial<ManagedFeatureConfig>;
    const rawId = String(b.id || b.name || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
    const name = String(b.name || '').trim();
    if (!name || !rawId) {
      return res.status(400).json({ message: 'Module name and valid identifier are required.' });
    }
    if (db.features.some((f) => f.id === rawId)) {
      return res.status(409).json({ message: `A module with id "${rawId}" already exists.` });
    }
    const nextNumber = Math.max(0, ...db.features.map((f) => f.number || 0)) + 1;
    const mod: ManagedFeatureConfig = {
      id: rawId,
      number: nextNumber,
      name,
      description: String(b.description || `${name} platform module`).trim(),
      iconName: String(b.iconName || 'Layers'),
      category: (b.category || 'Productivity') as ManagedFeatureConfig['category'],
      route: String(b.route || `/module/${rawId}`),
      imageUrl: b.imageUrl ? String(b.imageUrl) : undefined,
      enabled: b.enabled ?? true,
      visible: b.visible ?? true,
      maintenanceMode: Boolean(b.maintenanceMode),
      maintenanceMessage: String(b.maintenanceMessage || `${name} is undergoing scheduled maintenance.`),
      archived: false,
      isCustom: true,
      usageCount: 0,
      accessPermission: b.accessPermission || 'all',
      limits: {
        maxItemsPerDay: Number(b.limits?.maxItemsPerDay || 25),
        maxUploadSizeMb: Number(b.limits?.maxUploadSizeMb || 5),
      },
      featureSettings: b.featureSettings || {},
      history: [{
        id: `fhist-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: member.email,
        summary: 'Registered custom module',
      }],
    };
    db.features.push(mod);
    bumpPlatformVersion(db, 'config');
    appendAudit(db, member.email, member.roleId, 'CREATE_MODULE', mod.name, 'Success');
    saveDb(db);
    return res.status(201).json({ feature: { ...mod, usageCount: 0 }, module: { ...mod, usageCount: 0 } });
  };
  app.post('/api/admin/features', requireAdminAuth('modules.create'), handleCreateFeature);
  app.post('/api/admin/modules', requireAdminAuth('modules.create'), handleCreateFeature);

  const handleUpdateFeature = (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const idx = db.features.findIndex((f) => f.id === req.params.id);
    if (idx === -1) return res.status(404).json({ message: 'Feature not found.' });

    const prev = db.features[idx];
    const patch = req.body as Partial<ManagedFeatureConfig>;
    const summaryParts: string[] = [];
    if (patch.enabled !== undefined && patch.enabled !== prev.enabled) {
      summaryParts.push(patch.enabled ? 'Enabled feature' : 'Disabled feature');
    }
    if (patch.maintenanceMode !== undefined && patch.maintenanceMode !== prev.maintenanceMode) {
      summaryParts.push(patch.maintenanceMode ? 'Enabled maintenance mode' : 'Cleared maintenance mode');
    }
    if (patch.archived !== undefined && patch.archived !== prev.archived) {
      summaryParts.push(patch.archived ? 'Archived module' : 'Restored module');
    }
    if (patch.name && patch.name !== prev.name) summaryParts.push(`Renamed to ${patch.name}`);
    if (patch.accessPermission && patch.accessPermission !== prev.accessPermission) {
      summaryParts.push(`Access -> ${patch.accessPermission}`);
    }
    if (patch.limits || patch.featureSettings) summaryParts.push('Updated module configuration/limits');

    const updated: ManagedFeatureConfig = {
      ...prev,
      ...patch,
      id: prev.id,
      number: patch.number ?? prev.number,
      route: prev.isCustom && patch.route ? patch.route : prev.route,
      history: [
        {
          id: `fhist-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: member.email,
          summary: summaryParts.join(' · ') || 'Saved configuration',
        },
        ...prev.history,
      ].slice(0, 30),
    };
    db.features[idx] = updated;
    bumpPlatformVersion(db, 'config');
    appendAudit(db, member.email, member.roleId, 'UPDATE_FEATURE_CONFIG', updated.name, 'Success', {
      enabled: updated.enabled,
      maintenanceMode: updated.maintenanceMode,
      archived: Boolean(updated.archived),
    });
    saveDb(db);
    const usage = computeFeatureUsageMap(db);
    res.json({ feature: { ...updated, usageCount: usage[updated.id] || 0 } });
  };
  app.put('/api/admin/features/:id', requireAdminAuth('configure'), handleUpdateFeature);
  app.put('/api/admin/modules/:id', requireAdminAuth('modules.update'), handleUpdateFeature);

  const handleDeleteFeature = (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const idx = db.features.findIndex((f) => f.id === req.params.id);
    if (idx === -1) return res.status(404).json({ message: 'Module not found.' });
    const target = db.features[idx];
    const hardDelete = req.query.hard === 'true' && target.isCustom;

    if (hardDelete) {
      db.features = db.features.filter((f) => f.id !== req.params.id);
    } else {
      target.archived = true;
      target.enabled = false;
      target.visible = false;
      target.history.unshift({
        id: `fhist-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: member.email,
        summary: 'Archived module',
      });
    }
    bumpPlatformVersion(db, 'config');
    appendAudit(db, member.email, member.roleId, hardDelete ? 'DELETE_MODULE' : 'ARCHIVE_MODULE', target.name, 'Success');
    saveDb(db);
    return res.json({ ok: true, id: target.id, archived: !hardDelete });
  };
  app.delete('/api/admin/features/:id', requireAdminAuth('modules.delete'), handleDeleteFeature);
  app.delete('/api/admin/modules/:id', requireAdminAuth('modules.delete'), handleDeleteFeature);

  const handleRestoreFeature = (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const target = db.features.find((f) => f.id === req.params.id);
    if (!target) return res.status(404).json({ message: 'Module not found.' });
    target.archived = false;
    target.enabled = true;
    target.visible = true;
    target.history.unshift({
      id: `fhist-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: member.email,
      summary: 'Restored module from archive',
    });
    bumpPlatformVersion(db, 'config');
    appendAudit(db, member.email, member.roleId, 'RESTORE_MODULE', target.name, 'Success');
    saveDb(db);
    return res.json({ ok: true, feature: target, module: target });
  };
  app.post('/api/admin/features/:id/restore', requireAdminAuth('modules.update'), handleRestoreFeature);
  app.post('/api/admin/modules/:id/restore', requireAdminAuth('modules.update'), handleRestoreFeature);

  // =========================================================
  // USER & ACCOUNT MANAGEMENT
  // =========================================================
  app.get('/api/admin/users', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ users: aggregateUnifiedUsers(db) });
  });

  app.get('/api/admin/users/:id', requireAdminAuth('view'), (req: Request, res: Response) => {
    const db = loadDb();
    const found = aggregateUnifiedUsers(db).find((u) => u.userId === req.params.id);
    if (!found) return res.status(404).json({ success: false, message: 'User not found.' });
    return res.json({ success: true, user: found });
  });

  app.patch('/api/admin/users/:userId/status', requireAdminAuth('manage_users'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const uid = req.params.userId;
    const status = req.body?.status === 'Suspended' || req.body?.accountStatus === 'Suspended' ? 'Suspended' : 'Active';
    if (status === 'Suspended') {
      if (!db.suspendedUserIds.includes(uid)) db.suspendedUserIds.push(uid);
    } else {
      db.suspendedUserIds = db.suspendedUserIds.filter((x) => x !== uid);
    }
    appendAudit(db, member.email, member.roleId, `USER_STATUS_${status.toUpperCase()}`, uid, 'Success');
    saveDb(db);
    return res.json({ success: true, userId: uid, accountStatus: status });
  });

  app.patch('/api/admin/users/:userId', requireAdminAuth('manage_users'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const uid = req.params.userId;
    const { accountStatus, isVerified, college, course, semester, role } = req.body as {
      accountStatus?: 'Active' | 'Suspended';
      isVerified?: boolean;
      college?: string;
      course?: string;
      semester?: string;
      role?: string;
    };

    if (accountStatus === 'Suspended') {
      if (!db.suspendedUserIds.includes(uid)) db.suspendedUserIds.push(uid);
    } else if (accountStatus === 'Active') {
      db.suspendedUserIds = db.suspendedUserIds.filter((x) => x !== uid);
    }

    const accountDb = safeReadJson<any>(STORE_PATHS.account);
    if (accountDb?.profiles?.[uid]) {
      const p = accountDb.profiles[uid];
      if (typeof isVerified === 'boolean') p.badgeVerified = isVerified;
      if (college !== undefined) p.college = college;
      if (course !== undefined) p.course = course;
      if (semester !== undefined) p.semester = semester;
      p.updatedAt = new Date().toISOString();
      if (role && (role === 'Student' || role === 'Moderator Admin')) {
        accountDb.modRoleOverrides = accountDb.modRoleOverrides || {};
        accountDb.modRoleOverrides[uid] = { role, label: role === 'Moderator Admin' ? 'Admin Assigned' : null };
      }
      writeJsonSafe(STORE_PATHS.account, accountDb);
    }

    appendAudit(db, member.email, member.roleId, 'UPDATE_USER_ACCOUNT', uid, 'Success', { accountStatus, isVerified, role });
    saveDb(db);
    res.json({ users: aggregateUnifiedUsers(db) });
  });

  app.post('/api/admin/users/bulk', requireAdminAuth('manage_users'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const { userIds, action } = req.body as { userIds: string[]; action: 'suspend' | 'restore' | 'verify' };
    if (!Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({ message: 'Select at least one user.' });
    }
    const accountDb = safeReadJson<any>(STORE_PATHS.account);

    for (const uid of userIds) {
      if (action === 'suspend' && !db.suspendedUserIds.includes(uid)) db.suspendedUserIds.push(uid);
      if (action === 'restore') db.suspendedUserIds = db.suspendedUserIds.filter((x) => x !== uid);
      if (action === 'verify' && accountDb?.profiles?.[uid]) {
        accountDb.profiles[uid].badgeVerified = true;
      }
    }
    if (action === 'verify' && accountDb) writeJsonSafe(STORE_PATHS.account, accountDb);
    appendAudit(db, member.email, member.roleId, `BULK_USER_${action.toUpperCase()}`, `${userIds.length} user(s)`, 'Success');
    saveDb(db);
    res.json({ users: aggregateUnifiedUsers(db) });
  });

  app.post('/api/admin/users/:userId/notes', requireAdminAuth('manage_users'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const uid = req.params.userId;
    const note = String(req.body?.note || '').trim();
    if (!note) return res.status(400).json({ message: 'Note text is required.' });
    db.userNotes[uid] = [
      { id: `unote-${Date.now()}`, author: member.email, note, createdAt: new Date().toISOString() },
      ...(db.userNotes[uid] || []),
    ];
    appendAudit(db, member.email, member.roleId, 'ADD_USER_ADMIN_NOTE', uid, 'Success');
    saveDb(db);
    res.json({ users: aggregateUnifiedUsers(db) });
  });

  // =========================================================
  // CONTENT, ACADEMIC & COMMUNITY MANAGEMENT
  // =========================================================
  app.get('/api/admin/content', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ items: aggregateUnifiedContent(db) });
  });

  app.patch('/api/admin/content/:id', requireAdminAuth('edit'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const id = req.params.id;
    const prev = db.contentStatusOverrides[id] || { status: 'Published', featured: false };
    if (req.body?.status) prev.status = req.body.status;
    if (typeof req.body?.featured === 'boolean') prev.featured = req.body.featured;
    db.contentStatusOverrides[id] = prev;
    appendAudit(db, member.email, member.roleId, 'UPDATE_CONTENT_STATUS', id, 'Success', prev);
    saveDb(db);
    return res.json({ success: true, id, override: prev });
  });

  app.delete('/api/admin/content/:id', requireAdminAuth('delete'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const id = req.params.id;
    db.contentStatusOverrides[id] = { status: 'Archived', featured: false };
    appendAudit(db, member.email, member.roleId, 'ARCHIVE_CONTENT_ITEM', id, 'Success');
    saveDb(db);
    return res.json({ success: true, id, status: 'Archived' });
  });

  app.post('/api/admin/content/action', requireAdminAuth('approve'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const { id, action } = req.body as {
      id: string;
      action: 'publish' | 'unpublish' | 'approve' | 'reject' | 'archive' | 'feature' | 'unfeature';
    };
    const prev = db.contentStatusOverrides[id] || { status: 'Published', featured: false };
    if (action === 'publish' || action === 'approve') prev.status = 'Published';
    if (action === 'unpublish') prev.status = 'Pending Review';
    if (action === 'reject') prev.status = 'Rejected';
    if (action === 'archive') prev.status = 'Archived';
    if (action === 'feature') {
      prev.featured = true;
      prev.status = 'Featured';
    }
    if (action === 'unfeature') {
      prev.featured = false;
      prev.status = 'Published';
    }
    db.contentStatusOverrides[id] = prev;
    appendAudit(db, member.email, member.roleId, `CONTENT_${action.toUpperCase()}`, id, 'Success');
    saveDb(db);
    res.json({ items: aggregateUnifiedContent(db) });
  });

  app.get('/api/admin/academic', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({
      subjects: db.academicSubjects,
      courses: db.academicCourses,
      resources: db.academicResources,
      streams: db.academicStreams,
    });
  });

  app.post('/api/admin/academic/:kind', requireAdminAuth('create'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const kind = req.params.kind;
    const payload = req.body;

    if (kind === 'subjects') {
      const rec: AcademicSubjectRecord = {
        id: payload.id || `subj-${Date.now()}`,
        code: String(payload.code || 'NEW-101').trim(),
        name: String(payload.name || '').trim(),
        stream: String(payload.stream || 'Computer Science'),
        semester: String(payload.semester || 'Semester 1'),
        credits: Number(payload.credits || 4),
        status: payload.status || 'Active',
      };
      const idx = db.academicSubjects.findIndex((s) => s.id === rec.id);
      if (idx >= 0) db.academicSubjects[idx] = rec;
      else db.academicSubjects.unshift(rec);
      appendAudit(db, member.email, member.roleId, 'UPSERT_ACADEMIC_SUBJECT', rec.code, 'Success');
    } else if (kind === 'courses') {
      const rec: AcademicCourseRecord = {
        id: payload.id || `crs-${Date.now()}`,
        name: String(payload.name || '').trim(),
        degreeLevel: payload.degreeLevel || 'UG',
        stream: String(payload.stream || 'Computer Science'),
        durationYears: Number(payload.durationYears || 4),
        status: payload.status || 'Active',
      };
      const idx = db.academicCourses.findIndex((c) => c.id === rec.id);
      if (idx >= 0) db.academicCourses[idx] = rec;
      else db.academicCourses.unshift(rec);
      appendAudit(db, member.email, member.roleId, 'UPSERT_ACADEMIC_COURSE', rec.name, 'Success');
    } else if (kind === 'resources') {
      const rec: AcademicResourceRecord = {
        id: payload.id || `res-${Date.now()}`,
        title: String(payload.title || '').trim(),
        subjectCode: String(payload.subjectCode || 'CS-301'),
        category: payload.category || 'Notes',
        status: payload.status || 'Approved',
        uploadedBy: payload.uploadedBy || member.name,
        createdAt: payload.createdAt || new Date().toISOString(),
      };
      const idx = db.academicResources.findIndex((r) => r.id === rec.id);
      if (idx >= 0) db.academicResources[idx] = rec;
      else db.academicResources.unshift(rec);

      // Sync published resources into Study Hub ModuleStorage
      const studyDb = readModuleStore<any>('studyhub', STORE_PATHS.studyhub, { notes: [], materials: [], assignments: [], plannerSessions: [], questions: [], quizAttempts: [] });
      studyDb.materials = Array.isArray(studyDb.materials) ? studyDb.materials : [];
      const matIdx = studyDb.materials.findIndex((m: any) => m.id === rec.id);
      const isPublished = rec.status === 'Approved';
      const syncedMaterial = {
        id: rec.id,
        userId: isPublished ? 'global_sample' : 'admin_draft',
        title: rec.title,
        subject: payload.subject || rec.subjectCode,
        fileName: payload.fileName || `${rec.title.replace(/[^a-zA-Z0-9._-]+/g, '_')}.pdf`,
        fileType: payload.fileType || 'PDF',
        fileSize: payload.fileSize || '1.2 MB',
        fileUri: payload.fileUri || payload.url || '',
        description: payload.description || `${rec.category} · ${rec.subjectCode}`,
        isPublic: isPublished,
        downloads: matIdx >= 0 ? (studyDb.materials[matIdx].downloads || 0) : 0,
        createdAt: rec.createdAt,
        updatedAt: new Date().toISOString(),
      };
      if (matIdx >= 0) studyDb.materials[matIdx] = { ...studyDb.materials[matIdx], ...syncedMaterial };
      else studyDb.materials.unshift(syncedMaterial);
      saveModuleStore('studyhub', STORE_PATHS.studyhub, studyDb);
      bumpPlatformVersion(db, 'content');
      appendAudit(db, member.email, member.roleId, 'UPSERT_STUDY_RESOURCE', rec.title, 'Success');
    } else if (kind === 'streams') {
      const name = String(payload.name || '').trim();
      if (name && !db.academicStreams.includes(name)) db.academicStreams.push(name);
    } else {
      return res.status(400).json({ message: 'Unknown academic entity kind.' });
    }

    saveDb(db);
    res.json({
      subjects: db.academicSubjects,
      courses: db.academicCourses,
      resources: db.academicResources,
      streams: db.academicStreams,
    });
  });

  app.delete('/api/admin/academic/:kind/:id', requireAdminAuth('delete'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const { kind, id } = req.params;
    if (kind === 'subjects') db.academicSubjects = db.academicSubjects.filter((s) => s.id !== id);
    if (kind === 'courses') db.academicCourses = db.academicCourses.filter((c) => c.id !== id);
    if (kind === 'resources') {
      db.academicResources = db.academicResources.filter((r) => r.id !== id);
      const studyDb = readModuleStore<any>('studyhub', STORE_PATHS.studyhub, { materials: [] });
      if (Array.isArray(studyDb.materials)) {
        studyDb.materials = studyDb.materials.filter((m: any) => m.id !== id);
        saveModuleStore('studyhub', STORE_PATHS.studyhub, studyDb);
      }
      bumpPlatformVersion(db, 'content');
    }
    appendAudit(db, member.email, member.roleId, `DELETE_ACADEMIC_${kind.toUpperCase()}`, id, 'Success');
    saveDb(db);
    res.json({
      subjects: db.academicSubjects,
      courses: db.academicCourses,
      resources: db.academicResources,
      streams: db.academicStreams,
    });
  });

  app.get('/api/admin/study-resources', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    const studyDb = readModuleStore<any>('studyhub', STORE_PATHS.studyhub, { materials: [] });
    res.json({
      resources: db.academicResources,
      materials: studyDb.materials || [],
      subjects: db.academicSubjects,
    });
  });

  app.post('/api/admin/study-resources', requireAdminAuth('create'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const p = req.body || {};
    const title = String(p.title || '').trim();
    if (!title) return res.status(400).json({ message: 'Resource title is required.' });
    const now = new Date().toISOString();
    const id = String(p.id || `res-${Date.now()}`);
    const status = p.status || 'Approved';
    const rec: AcademicResourceRecord = {
      id,
      title,
      subjectCode: String(p.subjectCode || p.subject || 'CS-301'),
      category: p.category || 'Notes',
      status,
      uploadedBy: p.uploadedBy || member.name,
      createdAt: now,
    };
    const idx = db.academicResources.findIndex((r) => r.id === id);
    if (idx >= 0) db.academicResources[idx] = rec;
    else db.academicResources.unshift(rec);

    const studyDb = readModuleStore<any>('studyhub', STORE_PATHS.studyhub, { notes: [], materials: [], assignments: [], plannerSessions: [], questions: [], quizAttempts: [] });
    studyDb.materials = Array.isArray(studyDb.materials) ? studyDb.materials : [];
    const isPublished = status === 'Approved';
    const mat = {
      id,
      userId: isPublished ? 'global_sample' : 'admin_draft',
      title,
      subject: String(p.subject || rec.subjectCode),
      fileName: String(p.fileName || `${title.replace(/[^a-zA-Z0-9._-]+/g, '_')}.pdf`),
      fileType: String(p.fileType || 'PDF'),
      fileSize: String(p.fileSize || '1.4 MB'),
      fileUri: String(p.fileUri || p.url || ''),
      description: String(p.description || `${rec.category} · ${rec.subjectCode}`),
      isPublic: isPublished,
      downloads: 0,
      createdAt: now,
      updatedAt: now,
    };
    const mIdx = studyDb.materials.findIndex((m: any) => m.id === id);
    if (mIdx >= 0) studyDb.materials[mIdx] = { ...studyDb.materials[mIdx], ...mat };
    else studyDb.materials.unshift(mat);

    saveModuleStore('studyhub', STORE_PATHS.studyhub, studyDb);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'CREATE_STUDY_RESOURCE', title, 'Success');
    saveDb(db);
    return res.status(201).json({ resource: rec, material: mat });
  });

  app.post('/api/admin/study-resources/:id/publish', requireAdminAuth('publish'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const rec = db.academicResources.find((r) => r.id === req.params.id);
    if (!rec) return res.status(404).json({ message: 'Study resource not found.' });
    rec.status = 'Approved';
    const studyDb = readModuleStore<any>('studyhub', STORE_PATHS.studyhub, { materials: [] });
    const mat = (studyDb.materials || []).find((m: any) => m.id === rec.id);
    if (mat) {
      mat.isPublic = true;
      mat.userId = 'global_sample';
      mat.updatedAt = new Date().toISOString();
      saveModuleStore('studyhub', STORE_PATHS.studyhub, studyDb);
    }
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'PUBLISH_STUDY_RESOURCE', rec.title, 'Success');
    saveDb(db);
    return res.json({ resource: rec });
  });

  app.post('/api/admin/study-resources/:id/unpublish', requireAdminAuth('publish'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const rec = db.academicResources.find((r) => r.id === req.params.id);
    if (!rec) return res.status(404).json({ message: 'Study resource not found.' });
    rec.status = 'Pending Approval';
    const studyDb = readModuleStore<any>('studyhub', STORE_PATHS.studyhub, { materials: [] });
    const mat = (studyDb.materials || []).find((m: any) => m.id === rec.id);
    if (mat) {
      mat.isPublic = false;
      mat.userId = 'admin_draft';
      mat.updatedAt = new Date().toISOString();
      saveModuleStore('studyhub', STORE_PATHS.studyhub, studyDb);
    }
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'UNPUBLISH_STUDY_RESOURCE', rec.title, 'Success');
    saveDb(db);
    return res.json({ resource: rec });
  });

  app.get('/api/admin/community', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    const pulse = safeReadJson<any>(STORE_PATHS.campusPulse) || {};
    const voice = safeReadJson<any>(STORE_PATHS.studentVoice) || {};
    res.json({
      rules: db.communityRules,
      polls: [...(pulse.polls || []), ...(voice.polls || [])],
      communitySubmissions: [...(pulse.submissions || []), ...(voice.ideas || [])],
      reports: aggregateSupportTickets(db).filter((t) => t.type === 'Content Report' || t.type === 'Safety Report'),
    });
  });

  app.put('/api/admin/community/rules', requireAdminAuth('configure'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    db.communityRules = { ...db.communityRules, ...req.body };
    appendAudit(db, member.email, member.roleId, 'UPDATE_COMMUNITY_RULES', 'Community Moderation Rules', 'Success');
    saveDb(db);
    res.json({ rules: db.communityRules });
  });

  // =========================================================
  // COLLEGE EXPLORER, EVENTS & CLUBS, CAREER, MARKETPLACE
  // =========================================================
  app.get('/api/admin/colleges', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const explorer = readModuleStore<any>('college_explorer', STORE_PATHS.collegeExplorer, {});
    res.json({
      colleges: explorer.colleges || [],
      courses: explorer.courses || [],
      scholarships: explorer.scholarships || [],
      admissionUpdates: explorer.admissionUpdates || [],
    });
  });

  app.post('/api/admin/colleges', requireAdminAuth('create'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const explorer = readModuleStore<any>('college_explorer', STORE_PATHS.collegeExplorer, { colleges: [], courses: [], scholarships: [], admissionUpdates: [] });
    const col = req.body || {};
    const name = String(col.name || '').trim();
    if (!name) return res.status(400).json({ message: 'College name is required.' });
    const now = new Date().toISOString();
    const record = {
      id: `col-${Date.now()}`,
      name,
      shortName: String(col.shortName || name).slice(0, 18),
      city: String(col.city || 'Campus City'),
      state: String(col.state || 'India'),
      address: String(col.address || `${col.city || 'Main Campus'}, ${col.state || 'India'}`),
      nearbyTransport: String(col.nearbyTransport || 'Main Transit Hub'),
      collegeTypes: Array.isArray(col.collegeTypes) && col.collegeTypes.length > 0 ? col.collegeTypes : [col.type || 'Engineering College'],
      primaryCategory: col.primaryCategory || col.type || 'Engineering College',
      establishmentYear: Number(col.establishmentYear || 2005),
      officialWebsite: String(col.officialWebsite || col.website || 'https://kampus.edu.in'),
      website: String(col.website || col.officialWebsite || 'https://kampus.edu.in'),
      affiliatedUniversity: String(col.affiliatedUniversity || 'Autonomous / State University'),
      accreditation: String(col.accreditation || 'UGC / AICTE'),
      contactEmail: String(col.contactEmail || 'admissions@kampus.edu.in'),
      contactPhone: String(col.contactPhone || '+91 11 4000 1000'),
      overview: String(col.overview || col.admissionSummary || `${name} academic programs and admissions directory record.`),
      photoKey: String(col.photoKey || 'campus'),
      galleryPhotoKeys: Array.isArray(col.galleryPhotoKeys) ? col.galleryPhotoKeys : ['campus'],
      logoUrl: col.logoUrl || undefined,
      featured: Boolean(col.featured),
      admissionStatus: col.admissionStatus || 'Open',
      admissionProcess: Array.isArray(col.admissionProcess) ? col.admissionProcess : ['Apply via official college portal'],
      applicationProcedure: String(col.applicationProcedure || 'Complete online admission form and document verification.'),
      importantDates: Array.isArray(col.importantDates) ? col.importantDates : [],
      requiredDocuments: Array.isArray(col.requiredDocuments) ? col.requiredDocuments : ['Marksheets', 'Government ID'],
      entranceExams: Array.isArray(col.entranceExams) ? col.entranceExams : ['University Entrance'],
      officialApplicationUrl: String(col.officialApplicationUrl || col.officialWebsite || col.website || 'https://kampus.edu.in'),
      courses: Array.isArray(col.courses) ? col.courses : [],
      feeInfo: col.feeInfo || {
        tuitionRangeLabel: col.feeNote || 'Refer to official website',
        minAnnualTuitionINR: null,
        maxAnnualTuitionINR: null,
        admissionFeeLabel: 'Refer to official portal',
        hostelFeeLabel: 'Optional campus hostel',
        otherChargesLabel: 'Standard academic fees',
        scholarshipsSummary: 'Merit & institutional scholarships listed on portal.',
        sourceName: 'KAMPUS Admin Directory',
        lastUpdatedISO: now,
      },
      facilities: col.facilities || {
        library: true,
        laboratories: true,
        hostel: true,
        sports: true,
        cafeteria: true,
        wifi: true,
        transportation: true,
        medical: true,
        accessibility: true,
        highlights: ['Central Library', 'Computing Labs'],
      },
      placementInfo: col.placementInfo || {
        hasPlacementSupport: true,
        supportDescription: 'Dedicated campus Training & Placement Cell.',
        recruiterExamples: [],
        placementReportSummary: 'Refer to official placement disclosures.',
        internshipOpportunities: 'Summer internships and industry projects supported.',
        averagePackageLabel: null,
        highestPackageLabel: null,
        reportingYear: null,
        sourceCitation: null,
      },
      scholarshipAvailable: Boolean(col.scholarshipAvailable ?? true),
      publishStatus: col.publishStatus || 'Published',
      verificationStatus: col.verified ? 'Verified' : (col.verificationStatus || 'Source Available'),
      verifiedSourceUrl: col.verifiedSourceUrl || '',
      feeNote: col.feeNote || 'Unverified / Refer to official website',
      feeYear: col.feeYear || '',
      admissionSummary: col.admissionSummary || 'Verify official admission portal.',
      updatedAt: now,
    };
    explorer.colleges = [record, ...(explorer.colleges || [])];
    saveModuleStore('college_explorer', STORE_PATHS.collegeExplorer, explorer);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'CREATE_COLLEGE_RECORD', record.name, 'Success');
    saveDb(db);
    res.status(201).json({ college: record, colleges: explorer.colleges });
  });

  app.put('/api/admin/colleges/:id', requireAdminAuth('edit'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const explorer = readModuleStore<any>('college_explorer', STORE_PATHS.collegeExplorer, { colleges: [] });
    const idx = (explorer.colleges || []).findIndex((c: any) => c.id === req.params.id);
    if (idx === -1) return res.status(404).json({ message: 'College record not found.' });
    explorer.colleges[idx] = {
      ...explorer.colleges[idx],
      ...req.body,
      updatedAt: new Date().toISOString(),
    };
    saveModuleStore('college_explorer', STORE_PATHS.collegeExplorer, explorer);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'UPDATE_COLLEGE_RECORD', explorer.colleges[idx].name, 'Success');
    saveDb(db);
    res.json({ college: explorer.colleges[idx], colleges: explorer.colleges });
  });

  app.post('/api/admin/colleges/:id/publish', requireAdminAuth('publish'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const explorer = readModuleStore<any>('college_explorer', STORE_PATHS.collegeExplorer, { colleges: [] });
    const col = (explorer.colleges || []).find((c: any) => c.id === req.params.id);
    if (!col) return res.status(404).json({ message: 'College record not found.' });
    col.publishStatus = 'Published';
    col.updatedAt = new Date().toISOString();
    saveModuleStore('college_explorer', STORE_PATHS.collegeExplorer, explorer);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'PUBLISH_COLLEGE', col.name, 'Success');
    saveDb(db);
    return res.json({ college: col });
  });

  app.post('/api/admin/colleges/:id/unpublish', requireAdminAuth('publish'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const explorer = readModuleStore<any>('college_explorer', STORE_PATHS.collegeExplorer, { colleges: [] });
    const col = (explorer.colleges || []).find((c: any) => c.id === req.params.id);
    if (!col) return res.status(404).json({ message: 'College record not found.' });
    col.publishStatus = 'Unpublished';
    col.updatedAt = new Date().toISOString();
    saveModuleStore('college_explorer', STORE_PATHS.collegeExplorer, explorer);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'UNPUBLISH_COLLEGE', col.name, 'Success');
    saveDb(db);
    return res.json({ college: col });
  });

  app.post('/api/admin/colleges/:id/verify', requireAdminAuth('approve'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const explorer = readModuleStore<any>('college_explorer', STORE_PATHS.collegeExplorer, { colleges: [] });
    const col = (explorer.colleges || []).find((c: any) => c.id === req.params.id);
    if (!col) return res.status(404).json({ message: 'College record not found.' });
    col.verificationStatus = 'Verified';
    col.updatedAt = new Date().toISOString();
    saveModuleStore('college_explorer', STORE_PATHS.collegeExplorer, explorer);
    appendAudit(db, member.email, member.roleId, 'VERIFY_COLLEGE', col.name, 'Success');
    saveDb(db);
    return res.json({ college: col });
  });

  app.delete('/api/admin/colleges/:id', requireAdminAuth('delete'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const explorer = readModuleStore<any>('college_explorer', STORE_PATHS.collegeExplorer, { colleges: [] });
    explorer.colleges = (explorer.colleges || []).filter((c: any) => c.id !== req.params.id);
    saveModuleStore('college_explorer', STORE_PATHS.collegeExplorer, explorer);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'DELETE_COLLEGE_RECORD', req.params.id, 'Success');
    saveDb(db);
    res.json({ colleges: explorer.colleges });
  });

  const syncEventToCampusLife = (ev: any) => {
    const cl = readModuleStore<any>('campus_life', STORE_PATHS.campusLife, { events: [], clubs: [], announcements: [], lostAndFound: [], registrations: [], memberships: [] });
    if (!Array.isArray(cl.events)) cl.events = [];
    const mappedStatus: 'Published' | 'Draft' | 'Unpublished' | 'Archived' =
      ev.status === 'Draft' || ev.status === 'Pending Approval'
        ? 'Draft'
        : ev.status === 'Unpublished'
          ? 'Unpublished'
          : ev.status === 'Archived' || ev.status === 'Cancelled'
            ? 'Archived'
            : 'Published';
    const idx = cl.events.findIndex((item: any) => item.id === ev.id);
    const synced = {
      id: ev.id,
      title: ev.title,
      description: ev.description || '',
      category: ev.category || 'Technology',
      dateISO: ev.startDateISO || ev.dateISO || new Date().toISOString().slice(0, 10),
      time: ev.startTime || ev.time || '10:00 AM',
      venue: ev.venue || 'Main Auditorium',
      organizer: ev.organizerName || 'KAMPUS Events Council',
      capacity: Number(ev.maxSeats || ev.capacity || 200),
      registeredCount: Number(ev.registeredCount || 0),
      bannerUrl: ev.coverImageUrl || undefined,
      status: mappedStatus,
    };
    if (idx >= 0) cl.events[idx] = { ...cl.events[idx], ...synced };
    else cl.events.unshift(synced);
    saveModuleStore('campus_life', STORE_PATHS.campusLife, cl);
  };

  const buildFullEventRecord = (p: any, member: AdminTeamMember, existing?: any) => {
    const now = new Date().toISOString();
    const startDate = String(p.startDateISO || p.dateISO || existing?.startDateISO || now.slice(0, 10));
    return {
      ...(existing || {}),
      id: existing?.id || p.id || `ev-adm-${Date.now()}`,
      title: String(p.title ?? existing?.title ?? 'Campus Event').trim(),
      description: String(p.description ?? existing?.description ?? 'Official KAMPUS campus event.'),
      objectives: Array.isArray(p.objectives) ? p.objectives : (existing?.objectives || []),
      highlights: Array.isArray(p.highlights) ? p.highlights : (existing?.highlights || []),
      category: p.category ?? existing?.category ?? 'Technology',
      subType: p.subType ?? existing?.subType ?? 'Workshops',
      coverKey: existing?.coverKey || (p.category === 'Cultural' ? 'cultural' : p.category === 'Career' || p.category === 'Academic' ? 'workshop' : 'tech'),
      coverImageUrl: p.coverImageUrl ?? existing?.coverImageUrl,
      college: String(p.college ?? existing?.college ?? 'KAMPUS Partner Campus'),
      department: String(p.department ?? existing?.department ?? 'Student Affairs'),
      organizerId: existing?.organizerId || member.id,
      organizerName: String(p.organizerName ?? existing?.organizerName ?? 'KAMPUS Events Council'),
      originType: p.originType ?? existing?.originType ?? 'Official Institutional Event',
      format: p.format ?? existing?.format ?? 'Offline',
      dateISO: startDate,
      startDateISO: startDate,
      endDateISO: String(p.endDateISO ?? existing?.endDateISO ?? startDate),
      time: String(p.startTime ?? p.time ?? existing?.startTime ?? '10:00 AM'),
      startTime: String(p.startTime ?? p.time ?? existing?.startTime ?? '10:00 AM'),
      endTime: String(p.endTime ?? existing?.endTime ?? '05:00 PM'),
      venue: String(p.venue ?? existing?.venue ?? 'Main Auditorium'),
      registrationDeadlineISO: String(p.registrationDeadlineISO ?? existing?.registrationDeadlineISO ?? `${startDate}T23:59:00.000Z`),
      eligibility: String(p.eligibility ?? existing?.eligibility ?? 'Open to all enrolled KAMPUS students.'),
      participationMode: existing?.participationMode || 'Individual',
      minTeamSize: Number(p.minTeamSize ?? existing?.minTeamSize ?? 1),
      maxTeamSize: Number(p.maxTeamSize ?? existing?.maxTeamSize ?? 4),
      maxSeats: Number(p.maxSeats ?? p.capacity ?? existing?.maxSeats ?? 200),
      capacity: Number(p.capacity ?? p.maxSeats ?? existing?.capacity ?? 200),
      entryFeeInr: Number(p.entryFeeInr ?? existing?.entryFeeInr ?? 0),
      requiresApproval: Boolean(p.requiresApproval ?? existing?.requiresApproval),
      requiredQuestions: existing?.requiredQuestions || [],
      schedule: Array.isArray(p.schedule) ? p.schedule : (existing?.schedule || []),
      speakers: Array.isArray(p.speakers) ? p.speakers : (existing?.speakers || []),
      organizingTeam: Array.isArray(p.organizingTeam) ? p.organizingTeam : (existing?.organizingTeam || [{ name: member.name, role: 'Admin Coordinator' }]),
      rules: Array.isArray(p.rules) ? p.rules : (existing?.rules || []),
      requiredMaterials: Array.isArray(p.requiredMaterials) ? p.requiredMaterials : (existing?.requiredMaterials || []),
      faqs: Array.isArray(p.faqs) ? p.faqs : (existing?.faqs || []),
      status: p.status ?? existing?.status ?? 'Upcoming',
      isFeatured: Boolean(p.isFeatured ?? existing?.isFeatured),
      announcements: existing?.announcements || [],
      createdById: existing?.createdById || member.id,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
  };

  app.get('/api/admin/events-clubs', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const ec = readModuleStore<any>('events_clubs', STORE_PATHS.eventsClubs, {});
    res.json({
      events: ec.events || [],
      clubs: ec.clubs || [],
      registrations: ec.registrations || [],
      reports: ec.reports || [],
    });
  });

  app.get('/api/admin/events', requireAdminAuth('view'), (req: Request, res: Response) => {
    const ec = readModuleStore<any>('events_clubs', STORE_PATHS.eventsClubs, {});
    let events = [...(ec.events || [])];
    const search = String(req.query.search || '').trim().toLowerCase();
    const status = String(req.query.status || '').trim();
    const category = String(req.query.category || '').trim();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));

    if (search) {
      events = events.filter((e: any) =>
        String(e.title || '').toLowerCase().includes(search) ||
        String(e.venue || '').toLowerCase().includes(search) ||
        String(e.organizerName || '').toLowerCase().includes(search)
      );
    }
    if (status && status !== 'All') {
      events = events.filter((e: any) => String(e.status || '') === status);
    }
    if (category && category !== 'All') {
      events = events.filter((e: any) => String(e.category || '') === category);
    }

    const total = events.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const paged = events.slice((page - 1) * limit, page * limit);
    return res.json({
      events: paged,
      total,
      page,
      totalPages,
      clubs: ec.clubs || [],
      registrations: ec.registrations || [],
    });
  });

  app.post('/api/admin/events', requireAdminAuth('events.create'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const ec = readModuleStore<any>('events_clubs', STORE_PATHS.eventsClubs, { events: [], clubs: [], registrations: [] });
    if (!String(req.body?.title || '').trim()) {
      return res.status(400).json({ message: 'Event title is required.' });
    }
    const ev = buildFullEventRecord(req.body, member);
    ec.events = [ev, ...(ec.events || [])];
    saveModuleStore('events_clubs', STORE_PATHS.eventsClubs, ec);
    syncEventToCampusLife(ev);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'CREATE_EVENT', ev.title, 'Success');
    saveDb(db);
    return res.status(201).json({ event: ev, events: ec.events });
  });

  app.put('/api/admin/events/:id', requireAdminAuth('events.update'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const ec = readModuleStore<any>('events_clubs', STORE_PATHS.eventsClubs, { events: [] });
    const idx = (ec.events || []).findIndex((e: any) => e.id === req.params.id);
    if (idx === -1) return res.status(404).json({ message: 'Event not found.' });
    const updated = buildFullEventRecord(req.body || {}, member, ec.events[idx]);
    ec.events[idx] = updated;
    saveModuleStore('events_clubs', STORE_PATHS.eventsClubs, ec);
    syncEventToCampusLife(updated);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'UPDATE_EVENT', updated.title, 'Success');
    saveDb(db);
    return res.json({ event: updated, events: ec.events });
  });

  app.post('/api/admin/events/:id/publish', requireAdminAuth('events.publish'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const ec = readModuleStore<any>('events_clubs', STORE_PATHS.eventsClubs, { events: [] });
    const ev = (ec.events || []).find((e: any) => e.id === req.params.id);
    if (!ev) return res.status(404).json({ message: 'Event not found.' });
    ev.status = 'Upcoming';
    ev.updatedAt = new Date().toISOString();
    saveModuleStore('events_clubs', STORE_PATHS.eventsClubs, ec);
    syncEventToCampusLife(ev);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'PUBLISH_EVENT', ev.title, 'Success');
    saveDb(db);
    return res.json({ event: ev });
  });

  app.post('/api/admin/events/:id/unpublish', requireAdminAuth('events.unpublish'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const ec = readModuleStore<any>('events_clubs', STORE_PATHS.eventsClubs, { events: [] });
    const ev = (ec.events || []).find((e: any) => e.id === req.params.id);
    if (!ev) return res.status(404).json({ message: 'Event not found.' });
    ev.status = 'Unpublished';
    ev.updatedAt = new Date().toISOString();
    saveModuleStore('events_clubs', STORE_PATHS.eventsClubs, ec);
    syncEventToCampusLife(ev);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'UNPUBLISH_EVENT', ev.title, 'Success');
    saveDb(db);
    return res.json({ event: ev });
  });

  app.post('/api/admin/events/:id/archive', requireAdminAuth('events.update'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const ec = readModuleStore<any>('events_clubs', STORE_PATHS.eventsClubs, { events: [] });
    const ev = (ec.events || []).find((e: any) => e.id === req.params.id);
    if (!ev) return res.status(404).json({ message: 'Event not found.' });
    ev.status = 'Archived';
    ev.updatedAt = new Date().toISOString();
    saveModuleStore('events_clubs', STORE_PATHS.eventsClubs, ec);
    syncEventToCampusLife(ev);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'ARCHIVE_EVENT', ev.title, 'Success');
    saveDb(db);
    return res.json({ event: ev });
  });

  app.post('/api/admin/events/:id/restore', requireAdminAuth('events.publish'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const ec = readModuleStore<any>('events_clubs', STORE_PATHS.eventsClubs, { events: [] });
    const ev = (ec.events || []).find((e: any) => e.id === req.params.id);
    if (!ev) return res.status(404).json({ message: 'Event not found.' });
    ev.status = 'Upcoming';
    ev.updatedAt = new Date().toISOString();
    saveModuleStore('events_clubs', STORE_PATHS.eventsClubs, ec);
    syncEventToCampusLife(ev);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'RESTORE_EVENT', ev.title, 'Success');
    saveDb(db);
    return res.json({ event: ev });
  });

  app.delete('/api/admin/events/:id', requireAdminAuth('events.delete'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const ec = readModuleStore<any>('events_clubs', STORE_PATHS.eventsClubs, { events: [], registrations: [] });
    const ev = (ec.events || []).find((e: any) => e.id === req.params.id);
    if (!ev) return res.status(404).json({ message: 'Event not found.' });

    const regs = (ec.registrations || []).filter((r: any) => r.eventId === req.params.id);
    const force = req.query.force === 'true';
    if (regs.length > 0 && !force) {
      // Preserve historical registrations by archiving cleanly instead of losing registrant trail
      ev.status = 'Archived';
      ev.updatedAt = new Date().toISOString();
      saveModuleStore('events_clubs', STORE_PATHS.eventsClubs, ec);
      syncEventToCampusLife(ev);
      bumpPlatformVersion(db, 'content');
      appendAudit(db, member.email, member.roleId, 'ARCHIVE_EVENT_PRESERVING_REGS', ev.title, 'Success', { registrationsCount: regs.length });
      saveDb(db);
      return res.json({ ok: true, archived: true, preservedRegistrations: regs.length, event: ev });
    }

    ec.events = (ec.events || []).filter((e: any) => e.id !== req.params.id);
    saveModuleStore('events_clubs', STORE_PATHS.eventsClubs, ec);
    const cl = readModuleStore<any>('campus_life', STORE_PATHS.campusLife, { events: [] });
    if (Array.isArray(cl.events)) {
      cl.events = cl.events.filter((e: any) => e.id !== req.params.id);
      saveModuleStore('campus_life', STORE_PATHS.campusLife, cl);
    }
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'DELETE_EVENT', ev.title, 'Success');
    saveDb(db);
    return res.json({ ok: true, deletedId: req.params.id });
  });

  app.post('/api/admin/events-clubs/:action', requireAdminAuth('approve'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const ec = readModuleStore<any>('events_clubs', STORE_PATHS.eventsClubs, { events: [], clubs: [], registrations: [] });
    const { action } = req.params;
    const p = req.body || {};

    if (action === 'create-event') {
      const ev = buildFullEventRecord(p, member);
      ec.events = [ev, ...(ec.events || [])];
      syncEventToCampusLife(ev);
    } else if (action === 'update-event-status') {
      const ev = (ec.events || []).find((e: any) => e.id === p.id);
      if (ev) {
        ev.status = p.status || 'Upcoming';
        syncEventToCampusLife(ev);
      }
    } else if (action === 'update-club-status') {
      const cl = (ec.clubs || []).find((c: any) => c.id === p.id);
      if (cl) cl.status = p.status || 'Active';
    }
    saveModuleStore('events_clubs', STORE_PATHS.eventsClubs, ec);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, `EVENTS_CLUBS_${action.toUpperCase()}`, String(p.id || p.title || 'event'), 'Success');
    saveDb(db);
    res.json({ events: ec.events || [], clubs: ec.clubs || [], registrations: ec.registrations || [] });
  });

  // Career & Placements Admin CRUD
  app.get('/api/admin/career', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const career = readModuleStore<any>('career', STORE_PATHS.career, { opportunities: [], scholarships: [], organizations: [], applications: [] });
    res.json({
      opportunities: career.opportunities || [],
      scholarships: career.scholarships || [],
      organizations: career.organizations || [],
      applications: career.applications || [],
    });
  });

  app.post('/api/admin/career', requireAdminAuth('create'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const career = readModuleStore<any>('career', STORE_PATHS.career, { organizations: [], opportunities: [], scholarships: [], applications: [] });
    const p = req.body || {};
    const title = String(p.title || '').trim();
    if (!title) return res.status(400).json({ message: 'Opportunity title is required.' });
    const now = new Date().toISOString();
    const opp = {
      id: `opp-adm-${Date.now()}`,
      title,
      organizationId: p.organizationId || 'org_kampus_cell',
      organizationName: String(p.organizationName || p.companyName || 'Campus Placement & Career Cell'),
      organizationVerified: Boolean(p.organizationVerified ?? true),
      location: String(p.location || 'Bengaluru / Hybrid'),
      workFormat: p.workFormat || 'Hybrid',
      opportunityType: p.opportunityType || 'Internship',
      category: String(p.category || 'Software Development'),
      experienceLevel: String(p.experienceLevel || 'Fresher / Student'),
      educationRequirement: String(p.educationRequirement || 'Enrolled KAMPUS student'),
      requiredSkills: Array.isArray(p.requiredSkills) ? p.requiredSkills : ['Problem Solving'],
      preferredSkills: Array.isArray(p.preferredSkills) ? p.preferredSkills : [],
      isPaid: Boolean(p.isPaid ?? true),
      compensationLabel: String(p.compensationLabel || 'Competitive Stipend / CTC'),
      deadlineISO: String(p.deadlineISO || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)),
      publishedAtISO: now.slice(0, 10),
      listingSource: 'KAMPUS Super Admin Control Center',
      applicationMode: p.applicationMode || 'KAMPUS-Hosted',
      externalApplicationUrl: p.externalApplicationUrl || undefined,
      aboutOrganization: String(p.aboutOrganization || 'Verified recruiting opportunity curated by KAMPUS Career Cell.'),
      roleDescription: String(p.roleDescription || p.description || `${title} opportunity published via Super Admin.`),
      responsibilities: Array.isArray(p.responsibilities) ? p.responsibilities : ['Deliver assigned engineering/project milestones.'],
      qualifications: Array.isArray(p.qualifications) ? p.qualifications : ['Currently enrolled student.'],
      benefits: Array.isArray(p.benefits) ? p.benefits : ['Mentorship & certificate'],
      applicationProcess: Array.isArray(p.applicationProcess) ? p.applicationProcess : ['Apply directly inside KAMPUS Career Portal.'],
      importantDates: [`Application Deadline: ${p.deadlineISO || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)}`],
      status: p.status || 'Open',
      featured: Boolean(p.featured),
      createdById: member.id,
      createdAt: now,
    };
    career.opportunities = [opp, ...(career.opportunities || [])];
    saveModuleStore('career', STORE_PATHS.career, career);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'CREATE_CAREER_OPPORTUNITY', opp.title, 'Success');
    saveDb(db);
    return res.status(201).json({ opportunity: opp, opportunities: career.opportunities });
  });

  app.put('/api/admin/career/:id', requireAdminAuth('edit'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const career = readModuleStore<any>('career', STORE_PATHS.career, { opportunities: [] });
    const idx = (career.opportunities || []).findIndex((o: any) => o.id === req.params.id);
    if (idx === -1) return res.status(404).json({ message: 'Opportunity not found.' });
    career.opportunities[idx] = { ...career.opportunities[idx], ...req.body, updatedAt: new Date().toISOString() };
    saveModuleStore('career', STORE_PATHS.career, career);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'UPDATE_CAREER_OPPORTUNITY', career.opportunities[idx].title, 'Success');
    saveDb(db);
    return res.json({ opportunity: career.opportunities[idx], opportunities: career.opportunities });
  });

  app.post('/api/admin/career/:id/:action', requireAdminAuth('publish'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const career = readModuleStore<any>('career', STORE_PATHS.career, { opportunities: [] });
    const opp = (career.opportunities || []).find((o: any) => o.id === req.params.id);
    if (!opp) return res.status(404).json({ message: 'Opportunity not found.' });
    const act = req.params.action;
    if (act === 'publish' || act === 'restore') opp.status = 'Open';
    else if (act === 'unpublish') opp.status = 'Unpublished';
    else if (act === 'archive') opp.status = 'Archived';
    else return res.status(400).json({ message: 'Unknown career action.' });
    saveModuleStore('career', STORE_PATHS.career, career);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, `CAREER_${act.toUpperCase()}`, opp.title, 'Success');
    saveDb(db);
    return res.json({ opportunity: opp });
  });

  app.delete('/api/admin/career/:id', requireAdminAuth('delete'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const career = readModuleStore<any>('career', STORE_PATHS.career, { opportunities: [] });
    career.opportunities = (career.opportunities || []).filter((o: any) => o.id !== req.params.id);
    saveModuleStore('career', STORE_PATHS.career, career);
    bumpPlatformVersion(db, 'content');
    appendAudit(db, member.email, member.roleId, 'DELETE_CAREER_OPPORTUNITY', req.params.id, 'Success');
    saveDb(db);
    return res.json({ ok: true, opportunities: career.opportunities });
  });

  app.get('/api/admin/market', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    const market = safeReadJson<any>(STORE_PATHS.market) || {};
    res.json({
      listings: market.listings || [],
      categories: market.categories || [],
      reports: market.reports || [],
      offers: market.offers || [],
      rules: db.marketRules,
    });
  });

  app.post('/api/admin/market/action', requireAdminAuth('approve'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const market = safeReadJson<any>(STORE_PATHS.market) || { listings: [], categories: [] };
    const { id, action } = req.body as { id: string; action: 'approve' | 'remove' | 'flag' };
    const lst = (market.listings || []).find((l: any) => l.id === id);
    if (lst) {
      lst.status = action === 'remove' ? 'Removed' : action === 'flag' ? 'Under Review' : 'Available';
      writeJsonSafe(STORE_PATHS.market, market);
    }
    appendAudit(db, member.email, member.roleId, `MARKET_${action.toUpperCase()}`, id, 'Success');
    saveDb(db);
    res.json({ listings: market.listings || [], rules: db.marketRules });
  });

  app.put('/api/admin/market/rules', requireAdminAuth('configure'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    db.marketRules = { ...db.marketRules, ...req.body };
    appendAudit(db, member.email, member.roleId, 'UPDATE_MARKET_RULES', 'KAMPUS Market Rules', 'Success');
    saveDb(db);
    res.json({ rules: db.marketRules });
  });

  // =========================================================
  // REWARDS, NOTIFICATIONS, ADS & MEDIA LIBRARY
  // =========================================================
  app.get('/api/admin/rewards', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const rewards = safeReadJson<any>(STORE_PATHS.rewards) || {};
    res.json({
      rules: rewards.rules || [],
      levels: rewards.levels || [],
      challenges: rewards.challenges || [],
      catalog: rewards.catalog || [],
      redemptions: rewards.redemptions || [],
      transactions: rewards.transactions || [],
      auditLogs: rewards.auditLogs || [],
      wallets: rewards.wallets || {},
    });
  });

  app.put('/api/admin/rewards/config', requireAdminAuth('configure'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const rewards = safeReadJson<any>(STORE_PATHS.rewards) || {};
    const { rules, levels, challenges, catalog } = req.body || {};
    if (Array.isArray(rules)) rewards.rules = rules;
    if (Array.isArray(levels)) rewards.levels = levels;
    if (Array.isArray(challenges)) rewards.challenges = challenges;
    if (Array.isArray(catalog)) rewards.catalog = catalog;
    writeJsonSafe(STORE_PATHS.rewards, rewards);
    appendAudit(db, member.email, member.roleId, 'UPDATE_REWARDS_POLICY', 'KAMPUS Rewards Config', 'Success');
    saveDb(db);
    res.json({
      rules: rewards.rules || [],
      levels: rewards.levels || [],
      challenges: rewards.challenges || [],
      catalog: rewards.catalog || [],
    });
  });

  app.post('/api/admin/rewards/adjust-points', requireAdminAuth('configure'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const rewards = safeReadJson<any>(STORE_PATHS.rewards) || { wallets: {}, transactions: [], auditLogs: [] };
    const { userId, deltaPoints, reason } = req.body as { userId: string; deltaPoints: number; reason: string };
    if (!userId || !deltaPoints || !reason?.trim()) {
      return res.status(400).json({ message: 'userId, non-zero deltaPoints, and audit reason are required.' });
    }
    rewards.wallets = rewards.wallets || {};
    const wallet = rewards.wallets[userId] || { userId, availablePoints: 0, totalEarned: 0, totalRedeemed: 0 };
    wallet.availablePoints = Math.max(0, Number(wallet.availablePoints || 0) + Number(deltaPoints));
    if (deltaPoints > 0) wallet.totalEarned = Number(wallet.totalEarned || 0) + Number(deltaPoints);
    rewards.wallets[userId] = wallet;

    const now = new Date().toISOString();
    rewards.transactions = [
      {
        id: `rtx-${Date.now()}`,
        userId,
        type: deltaPoints > 0 ? 'Admin Credit' : 'Admin Adjustment',
        points: deltaPoints,
        reason: reason.trim(),
        createdAt: now,
      },
      ...(rewards.transactions || []),
    ];
    rewards.auditLogs = [
      { id: `raud-${Date.now()}`, actor: member.email, targetUserId: userId, deltaPoints, reason: reason.trim(), createdAt: now },
      ...(rewards.auditLogs || []),
    ];
    writeJsonSafe(STORE_PATHS.rewards, rewards);
    appendAudit(db, member.email, member.roleId, 'REWARDS_POINTS_ADJUSTMENT', userId, 'Success', { deltaPoints, reason });
    saveDb(db);
    res.json({ wallet, transactions: rewards.transactions, auditLogs: rewards.auditLogs });
  });

  app.get('/api/admin/notifications', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    const notifs = safeReadJson<any>(STORE_PATHS.notifications) || {};
    res.json({
      announcements: notifs.announcements || [],
      recentDeliveries: (notifs.notifications || []).slice(0, 30),
      policies: db.notificationPolicies,
    });
  });

  app.post('/api/admin/notifications/broadcast', requireAdminAuth('publish'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const notifs = safeReadJson<any>(STORE_PATHS.notifications) || { notifications: [], announcements: [] };
    const { title, message, category, priority, targetAudience } = req.body as {
      title: string;
      message: string;
      category?: string;
      priority?: string;
      targetAudience?: string;
    };
    if (!title?.trim() || !message?.trim()) {
      return res.status(400).json({ message: 'Title and message are required.' });
    }
    const now = new Date().toISOString();
    const ann = {
      id: `ann-adm-${Date.now()}`,
      title: title.trim(),
      message: message.trim(),
      category: category || 'Official Notice',
      priority: priority || 'High',
      audience: targetAudience || 'All Students',
      publisherName: member.name,
      publisherRole: 'Super Admin Control Center',
      publishedAt: now,
      status: 'Published',
    };
    notifs.announcements = [ann, ...(notifs.announcements || [])];

    const users = aggregateUnifiedUsers(db);
    const createdNotifs = users.slice(0, 50).map((u) => ({
      id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      userId: u.userId,
      title: ann.title,
      description: ann.message,
      category: 'Campus',
      priority: priority || 'High',
      sourceModule: 'Admin Broadcast',
      linkRoute: '/account/notifications',
      read: false,
      createdAt: now,
    }));
    notifs.notifications = [...createdNotifs, ...(notifs.notifications || [])];
    writeJsonSafe(STORE_PATHS.notifications, notifs);
    appendAudit(db, member.email, member.roleId, 'PUBLISH_ANNOUNCEMENT', ann.title, 'Success', { deliveredCount: createdNotifs.length });
    saveDb(db);
    res.json({ announcement: ann, announcements: notifs.announcements, deliveredCount: createdNotifs.length });
  });

  app.put('/api/admin/notifications/policies', requireAdminAuth('configure'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    db.notificationPolicies = { ...db.notificationPolicies, ...req.body };
    appendAudit(db, member.email, member.roleId, 'UPDATE_NOTIFICATION_POLICIES', 'Notification Policies', 'Success');
    saveDb(db);
    res.json({ policies: db.notificationPolicies });
  });

  app.get('/api/admin/ads', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ ads: db.ads });
  });

  app.post('/api/admin/ads', requireAdminAuth('create'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const p = req.body as Partial<AdCampaignRecord>;
    const ad: AdCampaignRecord = {
      id: `ad-${Date.now()}`,
      title: String(p.title || 'New Campus Campaign').trim(),
      subtitle: String(p.subtitle || ''),
      placement: p.placement || 'Homepage Banner',
      imageUrl: String(p.imageUrl || '/src/assets/images/rewards_campus_pass_1794643813947.jpg'),
      targetUrl: String(p.targetUrl || '/campus/events-clubs'),
      ctaLabel: String(p.ctaLabel || 'Learn More'),
      status: p.status || 'Active',
      startDate: p.startDate || new Date().toISOString().slice(0, 10),
      endDate: p.endDate || '2026-12-31',
      impressions: 0,
      clicks: 0,
      updatedAt: new Date().toISOString(),
    };
    db.ads.unshift(ad);
    appendAudit(db, member.email, member.roleId, 'CREATE_AD_CAMPAIGN', ad.title, 'Success');
    saveDb(db);
    res.json({ ad, ads: db.ads });
  });

  app.put('/api/admin/ads/:id', requireAdminAuth('edit'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const idx = db.ads.findIndex((a) => a.id === req.params.id);
    if (idx === -1) return res.status(404).json({ message: 'Campaign not found.' });
    db.ads[idx] = { ...db.ads[idx], ...req.body, updatedAt: new Date().toISOString() };
    appendAudit(db, member.email, member.roleId, 'UPDATE_AD_CAMPAIGN', db.ads[idx].title, 'Success');
    saveDb(db);
    res.json({ ad: db.ads[idx], ads: db.ads });
  });

  app.delete('/api/admin/ads/:id', requireAdminAuth('delete'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    db.ads = db.ads.filter((a) => a.id !== req.params.id);
    appendAudit(db, member.email, member.roleId, 'DELETE_AD_CAMPAIGN', req.params.id, 'Success');
    saveDb(db);
    res.json({ ads: db.ads });
  });

  app.get('/api/admin/media', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    const enriched = db.mediaAssets.map((m) => ({
      ...m,
      usageRefs: scanMediaReferences(db, m.url),
    }));
    res.json({ assets: enriched });
  });

  app.post('/api/admin/media', requireAdminAuth('create'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const { name, folder, mimeType, base64Data } = req.body as {
      name: string;
      folder?: MediaAssetRecord['folder'];
      mimeType: string;
      base64Data: string;
    };
    if (!name || !base64Data) return res.status(400).json({ message: 'Asset name and file payload required.' });
    const allowedMimes = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'application/pdf'];
    if (!allowedMimes.includes(mimeType)) {
      return res.status(400).json({ message: `Unsupported media format: ${mimeType}` });
    }
    const clean = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const buf = Buffer.from(clean, 'base64');
    if (buf.length === 0 || buf.length > 5 * 1024 * 1024) {
      return res.status(400).json({ message: 'File must be between 1 byte and 5 MB.' });
    }
    const id = `med-${Date.now()}`;
    ensureDir(MEDIA_DIR);
    fs.writeFileSync(path.join(MEDIA_DIR, id), buf);

    const asset: MediaAssetRecord = {
      id,
      name: name.trim(),
      folder: folder || 'General',
      mimeType,
      sizeBytes: buf.length,
      url: `/api/admin/media/file/${id}`,
      uploadedBy: member.email,
      uploadedAt: new Date().toISOString(),
      usageRefs: [],
    };
    db.mediaAssets.unshift(asset);
    appendAudit(db, member.email, member.roleId, 'UPLOAD_MEDIA_ASSET', asset.name, 'Success');
    saveDb(db);
    res.json({ asset, assets: db.mediaAssets });
  });

  app.put('/api/admin/media/:id', requireAdminAuth('edit'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const asset = db.mediaAssets.find((m) => m.id === req.params.id);
    if (!asset) return res.status(404).json({ message: 'Asset not found.' });
    if (req.body?.name) asset.name = String(req.body.name).trim();
    if (req.body?.folder) asset.folder = req.body.folder;
    if (req.body?.base64Data && req.body?.mimeType) {
      const clean = String(req.body.base64Data).includes(',') ? String(req.body.base64Data).split(',')[1] : String(req.body.base64Data);
      const buf = Buffer.from(clean, 'base64');
      if (buf.length > 0 && buf.length <= 5 * 1024 * 1024) {
        fs.writeFileSync(path.join(MEDIA_DIR, asset.id), buf);
        asset.sizeBytes = buf.length;
        asset.mimeType = req.body.mimeType;
        asset.url = `/api/admin/media/file/${asset.id}`;
      }
    }
    appendAudit(db, member.email, member.roleId, 'UPDATE_MEDIA_ASSET', asset.name, 'Success');
    saveDb(db);
    res.json({ asset, assets: db.mediaAssets.map((m) => ({ ...m, usageRefs: scanMediaReferences(db, m.url) })) });
  });

  app.delete('/api/admin/media/:id', requireAdminAuth('delete'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const asset = db.mediaAssets.find((m) => m.id === req.params.id);
    if (!asset) return res.status(404).json({ message: 'Asset not found.' });
    const refs = scanMediaReferences(db, asset.url);
    if (refs.length > 0 && !req.query.force) {
      return res.status(409).json({
        message: `Asset is still referenced in: ${refs.join(', ')}. Replace references first or pass force.`,
      });
    }
    db.mediaAssets = db.mediaAssets.filter((m) => m.id !== req.params.id);
    const filePath = path.join(MEDIA_DIR, asset.id);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    appendAudit(db, member.email, member.roleId, 'DELETE_MEDIA_ASSET', asset.name, 'Success');
    saveDb(db);
    res.json({ assets: db.mediaAssets });
  });

  // =========================================================
  // SUPPORT CENTER & MODERATION WORKFLOW
  // =========================================================
  app.get('/api/admin/support', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ tickets: aggregateSupportTickets(db), team: db.teamMembers });
  });

  app.get('/api/admin/reports', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    const reports = aggregateSupportTickets(db).filter(
      (t) => t.type === 'Content Report' || t.type === 'Safety Report'
    );
    res.json({ success: true, reports });
  });

  app.patch('/api/admin/reports/:id', requireAdminAuth('edit'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const id = req.params.id;
    const status = (req.body?.status || 'Resolved') as AdminSupportTicket['status'];
    const tickets = aggregateSupportTickets(db);
    const found = tickets.find((t) => t.id === id);
    const now = new Date().toISOString();
    const updated: AdminSupportTicket = found
      ? { ...found, status, updatedAt: now }
      : {
          id,
          sourceModule: 'Community & Safety',
          type: 'Content Report',
          subject: `Report ${id}`,
          description: '',
          requesterName: 'Student',
          requesterId: 'student_default',
          priority: 'Medium',
          status,
          assignedTo: member.email,
          createdAt: now,
          updatedAt: now,
          internalNotes: [],
          replies: [],
        };
    const idx = db.supportTickets.findIndex((t) => t.id === id);
    if (idx >= 0) db.supportTickets[idx] = updated;
    else db.supportTickets.unshift(updated);
    appendAudit(db, member.email, member.roleId, 'UPDATE_REPORT_STATUS', id, 'Success', { status });
    saveDb(db);
    res.json({ success: true, report: updated });
  });

  app.post('/api/admin/support/:id/action', requireAdminAuth('edit'), (req: Request, res: Response) => {
    const db = loadDb();
    const member = (req as any).adminMember as AdminTeamMember;
    const tickets = aggregateSupportTickets(db);
    const found = tickets.find((t) => t.id === req.params.id);
    if (!found) return res.status(404).json({ message: 'Ticket not found.' });

    const { status, assignedTo, internalNote, replyText } = req.body as {
      status?: AdminSupportTicket['status'];
      assignedTo?: string | null;
      internalNote?: string;
      replyText?: string;
    };

    const now = new Date().toISOString();
    const updated: AdminSupportTicket = {
      ...found,
      status: status || found.status,
      assignedTo: assignedTo !== undefined ? assignedTo : found.assignedTo,
      updatedAt: now,
      internalNotes: internalNote?.trim()
        ? [{ id: `tn-${Date.now()}`, author: member.email, text: internalNote.trim(), createdAt: now }, ...found.internalNotes]
        : found.internalNotes,
      replies: replyText?.trim()
        ? [...found.replies, { id: `tr-${Date.now()}`, author: member.name, text: replyText.trim(), createdAt: now }]
        : found.replies,
    };

    const idx = db.supportTickets.findIndex((t) => t.id === found.id);
    if (idx >= 0) db.supportTickets[idx] = updated;
    else db.supportTickets.unshift(updated);

    appendAudit(db, member.email, member.roleId, 'SUPPORT_TICKET_UPDATE', `${updated.id} (${updated.status})`, 'Success');
    saveDb(db);
    res.json({ ticket: updated, tickets: aggregateSupportTickets(db) });
  });

  // =========================================================
  // RBAC TEAM & PERMISSIONS, SECURITY, HEALTH, BACKUPS, AUDIT
  // =========================================================
  app.get('/api/admin/team', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ roles: db.roles, members: db.teamMembers, allPermissions: ALL_PERMISSIONS });
  });

  app.post('/api/admin/team/member', requireAdminAuth('manage_permissions', true), (req: Request, res: Response) => {
    const db = loadDb();
    const actor = (req as any).adminMember as AdminTeamMember;
    const { name, email, roleId, password, customPermissions } = req.body as {
      name: string;
      email: string;
      roleId: AdminRoleId;
      password: string;
      customPermissions?: AdminPermission[];
    };
    if (!name?.trim() || !email?.includes('@') || !password || password.length < 8) {
      return res.status(400).json({ message: 'Name, valid email, and password (min 8 chars) required.' });
    }
    if (db.teamMembers.some((m) => m.email.toLowerCase() === email.trim().toLowerCase())) {
      return res.status(409).json({ message: 'Admin member email already exists.' });
    }
    const id = `adm-${Date.now()}`;
    const newMember: AdminTeamMember = {
      id,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      roleId: roleId || 'support_admin',
      customPermissions: roleId === 'custom' ? customPermissions || ['view'] : undefined,
      status: 'Active',
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
    };
    const hashed = hashPassword(password);
    db.teamMembers.push(newMember);
    db.credentials.push({ adminId: id, passwordSalt: hashed.salt, passwordHash: hashed.hash });
    appendAudit(db, actor.email, actor.roleId, 'ADD_ADMIN_MEMBER', `${newMember.email} (${newMember.roleId})`, 'Success');
    saveDb(db);
    res.json({ member: newMember, members: db.teamMembers });
  });

  app.put('/api/admin/team/member/:id', requireAdminAuth('manage_permissions', true), (req: Request, res: Response) => {
    const db = loadDb();
    const actor = (req as any).adminMember as AdminTeamMember;
    const member = db.teamMembers.find((m) => m.id === req.params.id);
    if (!member) return res.status(404).json({ message: 'Team member not found.' });
    if (member.id === actor.id && req.body.status === 'Suspended') {
      return res.status(400).json({ message: 'You cannot suspend your own Super Admin account.' });
    }
    if (req.body.roleId) member.roleId = req.body.roleId;
    if (req.body.status) member.status = req.body.status;
    if (Array.isArray(req.body.customPermissions)) member.customPermissions = req.body.customPermissions;
    appendAudit(db, actor.email, actor.roleId, 'UPDATE_ADMIN_MEMBER', member.email, 'Success', {
      roleId: member.roleId,
      status: member.status,
    });
    saveDb(db);
    res.json({ member, members: db.teamMembers });
  });

  app.put('/api/admin/team/roles/:roleId', requireAdminAuth('manage_permissions', true), (req: Request, res: Response) => {
    const db = loadDb();
    const actor = (req as any).adminMember as AdminTeamMember;
    const role = db.roles.find((r) => r.id === req.params.roleId);
    if (!role) return res.status(404).json({ message: 'Role not found.' });
    if (role.id === 'super_admin') {
      return res.status(400).json({ message: 'Super Admin role retains full platform permissions.' });
    }
    const nextPerms = Array.isArray(req.body?.permissions)
      ? (req.body.permissions as AdminPermission[]).filter((p) => ALL_PERMISSIONS.includes(p))
      : role.permissions;
    role.permissions = nextPerms;
    appendAudit(db, actor.email, actor.roleId, 'UPDATE_ROLE_MATRIX', role.id, 'Success', { permissions: nextPerms });
    saveDb(db);
    res.json({ role, roles: db.roles });
  });

  app.get('/api/admin/security', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    const users = aggregateUnifiedUsers(db);
    res.json({
      signedInSessions: db.sessions.filter((s) => s.active).slice(0, 30),
      loginHistory: db.loginEvents.slice(0, 50),
      failedAttemptsCount: db.loginEvents.filter((e) => !e.success).length,
      suspendedUsers: users.filter((u) => u.accountStatus === 'Suspended'),
      sensitiveChanges: db.auditLogs.filter((a) =>
        ['UPDATE_WEBSITE_CONFIG', 'UPDATE_ADMIN_MEMBER', 'UPDATE_ROLE_MATRIX', 'CREATE_BACKUP', 'RESTORE_BACKUP', 'UPDATE_USER_ACCOUNT'].includes(a.action)
      ).slice(0, 30),
    });
  });

  app.post('/api/admin/security/revoke-session', requireAdminAuth('manage_permissions', true), (req: Request, res: Response) => {
    const db = loadDb();
    const actor = (req as any).adminMember as AdminTeamMember;
    const current = (req as any).adminSession as AdminSessionRecord;
    const targetId = String(req.body?.sessionId || '');
    if (targetId === current.id) {
      return res.status(400).json({ message: 'Use Log Out to end your active session cleanly.' });
    }
    const sess = db.sessions.find((s) => s.id === targetId);
    if (sess) sess.active = false;
    appendAudit(db, actor.email, actor.roleId, 'REVOKE_ADMIN_SESSION', targetId, 'Success');
    saveDb(db);
    res.json({ signedInSessions: db.sessions.filter((s) => s.active) });
  });

  app.get('/api/admin/health', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ health: getSystemHealth(db) });
  });

  app.get('/api/admin/integrations', requireAdminAuth('view'), (_req: Request, res: Response) => {
    res.json({ integrations: getIntegrationStatuses() });
  });

  app.post('/api/admin/integrations/:id/test', requireAdminAuth('configure'), async (req: Request, res: Response) => {
    const db = loadDb();
    const actor = (req as any).adminMember as AdminTeamMember;
    const aiMap: Record<string, AiProviderId> = {
      'int-gemini': 'gemini',
      'int-deepseek': 'deepseek',
      'int-groq': 'groq',
      'int-openai': 'openai',
    };

    const providerId = aiMap[req.params.id];
    if (providerId) {
      const { check } = await testKampusAiAdminProvider(providerId);
      const all = getIntegrationStatuses();
      const baseItem = all.find((i) => i.id === req.params.id)!;
      const updatedItem: IntegrationStatusItem = {
        ...baseItem,
        connectionStatus: check.ok ? 'Connected' : check.status === 'unconfigured' ? 'Not Configured' : 'Degraded',
        lastCheckedAt: new Date().toISOString(),
        details: check.safeMessage,
      };
      appendAudit(db, actor.email, actor.roleId, 'TEST_INTEGRATION', updatedItem.name, check.ok ? 'Success' : 'Failed');
      saveDb(db);
      return res.json({ integration: updatedItem, check });
    }

    const all = getIntegrationStatuses();
    const target = all.find((i) => i.id === req.params.id);
    if (!target) return res.status(404).json({ message: 'Integration not found.' });
    appendAudit(db, actor.email, actor.roleId, 'TEST_INTEGRATION', target.name, target.connectionStatus === 'Connected' ? 'Success' : 'Failed');
    saveDb(db);
    return res.json({ integration: target });
  });

  // AI Provider Control Center (Super Admin RBAC protected, zero secret exposure)
  app.get('/api/admin/ai/providers', requireAdminAuth('view'), (_req: Request, res: Response) => {
    return res.json({
      success: true,
      ...getKampusAiAdminSnapshot(),
    });
  });

  app.patch('/api/admin/ai/providers', requireAdminAuth('configure'), (req: Request, res: Response) => {
    const db = loadDb();
    const actor = (req as any).adminMember as AdminTeamMember;
    const snapshot = updateKampusAiAdminSettings(req.body || {});
    appendAudit(db, actor.email, actor.roleId, 'UPDATE_AI_PROVIDERS', 'KAMPUS AI Router Config', 'Success');
    saveDb(db);
    return res.json({ success: true, ...snapshot });
  });

  app.post('/api/admin/ai/providers/:id/test', requireAdminAuth('configure'), async (req: Request, res: Response) => {
    const db = loadDb();
    const actor = (req as any).adminMember as AdminTeamMember;
    const providerId = String(req.params.id || '').trim().toLowerCase() as AiProviderId;
    if (!ALL_AI_PROVIDERS.includes(providerId)) {
      return res.status(400).json({ message: 'Unknown AI provider.' });
    }
    const result = await testKampusAiAdminProvider(providerId, req.body?.model ? String(req.body.model) : undefined);
    appendAudit(db, actor.email, actor.roleId, 'TEST_AI_PROVIDER', providerId, result.check.ok ? 'Success' : 'Failed');
    saveDb(db);
    return res.json({ success: true, ...result });
  });

  app.post('/api/admin/ai/providers/reset-circuit', requireAdminAuth('configure'), (req: Request, res: Response) => {
    const db = loadDb();
    const actor = (req as any).adminMember as AdminTeamMember;
    const providerId = req.body?.provider ? (String(req.body.provider).trim().toLowerCase() as AiProviderId) : undefined;
    const snapshot = resetKampusAiCircuits(providerId);
    appendAudit(db, actor.email, actor.roleId, 'RESET_AI_CIRCUIT', providerId || 'all', 'Success');
    saveDb(db);
    return res.json({ success: true, ...snapshot });
  });

  app.get('/api/admin/audit-logs', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ logs: db.auditLogs });
  });

  app.get('/api/admin/backups', requireAdminAuth('view'), (_req: Request, res: Response) => {
    const db = loadDb();
    const account = safeReadJson<any>(STORE_PATHS.account) || {};
    const verifiedBackups = db.backups.filter((b) => fs.existsSync(path.join(BACKUP_DIR, b.fileName)));
    res.json({
      backups: verifiedBackups.map((b) => ({ ...b, verified: true })),
      retentionConfig: db.retentionConfig,
      deletionRequests: account.deletionRequests || [],
      health: getSystemHealth(db),
    });
  });

  app.post('/api/admin/backups', requireAdminAuth('configure', true), (_req: Request, res: Response) => {
    const db = loadDb();
    const actor = (_req as any).adminMember as AdminTeamMember;
    ensureDir(BACKUP_DIR);

    const storesPayload: Record<string, unknown> = { superAdmin: db };
    const includedStores: string[] = ['superAdmin'];
    for (const [k, p] of Object.entries(STORE_PATHS)) {
      if (k === 'locker') continue; // Never copy private Locker documents into standard admin snapshot backups
      const parsed = safeReadJson(p);
      if (parsed) {
        storesPayload[k] = parsed;
        includedStores.push(k);
      }
    }

    const jsonString = JSON.stringify(storesPayload, null, 2);
    const fileName = `kampus-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    const filePath = path.join(BACKUP_DIR, fileName);
    fs.writeFileSync(filePath, jsonString, 'utf8');

    const checksum = crypto.createHash('sha256').update(jsonString).digest('hex');
    const rec: BackupRecord = {
      id: `bkp-${Date.now()}`,
      fileName,
      createdAt: new Date().toISOString(),
      createdBy: actor.email,
      sizeBytes: Buffer.byteLength(jsonString, 'utf8'),
      checksumSha256: checksum,
      includedStores,
      verified: true,
    };
    db.backups.unshift(rec);
    db.backups = db.backups.slice(0, db.retentionConfig.backupRetentionCount || 15);
    appendAudit(db, actor.email, actor.roleId, 'CREATE_BACKUP', fileName, 'Success', { sizeBytes: rec.sizeBytes });
    saveDb(db);
    res.json({ backup: rec, backups: db.backups });
  });

  app.get('/api/admin/export/:dataset', requireAdminAuth('export'), (req: Request, res: Response) => {
    const db = loadDb();
    const actor = (req as any).adminMember as AdminTeamMember;
    const dataset = req.params.dataset;
    const format = req.query.format === 'csv' ? 'csv' : 'json';

    let rows: Array<Record<string, unknown>> = [];
    if (dataset === 'users') {
      // Never export passwords, tokens, or private locker documents
      rows = aggregateUnifiedUsers(db).map((u) => ({
        userId: u.userId,
        name: u.name,
        email: u.email,
        college: u.college,
        course: u.course,
        semester: u.semester,
        accountStatus: u.accountStatus,
        isVerified: u.isVerified,
        registeredAt: u.registeredAt,
      }));
    } else if (dataset === 'content') {
      rows = aggregateUnifiedContent(db) as unknown as Array<Record<string, unknown>>;
    } else if (dataset === 'audit') {
      rows = db.auditLogs as unknown as Array<Record<string, unknown>>;
    } else if (dataset === 'support') {
      rows = aggregateSupportTickets(db).map((t) => ({
        id: t.id,
        sourceModule: t.sourceModule,
        type: t.type,
        subject: t.subject,
        priority: t.priority,
        status: t.status,
        createdAt: t.createdAt,
      }));
    } else {
      return res.status(400).json({ message: 'Unsupported dataset export.' });
    }

    appendAudit(db, actor.email, actor.roleId, `EXPORT_${dataset.toUpperCase()}`, `${format.toUpperCase()} (${rows.length} rows)`, 'Success');
    saveDb(db);

    if (format === 'csv') {
      const headers = rows.length > 0 ? Object.keys(rows[0]) : ['empty'];
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="kampus-${dataset}-export.csv"`);
      return res.send(csv);
    }

    res.json({ dataset, exportedAt: new Date().toISOString(), count: rows.length, rows });
  });
}
