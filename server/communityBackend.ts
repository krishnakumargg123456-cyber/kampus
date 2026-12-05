import { ModuleStorage } from '../database/moduleStorage.ts';
import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import path from 'path';
import jwt from 'jsonwebtoken';
import { verifyToken } from '@clerk/backend';
import { verifyBearerToken, extractAuthenticatedUserId } from './middleware/auth.ts';
import { dispatchNotification } from './notificationsBackend.ts';
import type {
  CommunityGroup,
  CommunityPost,
  CommunityPostDraft,
  CommunityState,
  PublicStudentProfile,
  SafetyReport,
} from '../src/types/community.ts';

const DB_PATH = path.join(process.cwd(), '.kampus_community_db.json');
const CLERK_SECRET_KEY = process.env.CLERK_SECRET_KEY || '';
const COMMUNITY_ADMIN_PASSKEY = 'KMP-COMMUNITY-ADMIN-2026';
const MAX_MEDIA_BYTES = 5 * 1024 * 1024;

// Sliding window rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, max = 30, windowMs = 60000): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= max) return false;
  entry.count += 1;
  return true;
}

function sanitizeHttpUrl(url: unknown): string | undefined {
  const raw = String(url || '').trim();
  if (!raw) return undefined;
  if (raw.startsWith('https://') || raw.startsWith('http://')) return raw;
  return undefined;
}

function validateMediaMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length === 0 || buffer.length > MAX_MEDIA_BYTES) return false;
  if (ext === '.pdf') return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  if (ext === '.png')
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  if (ext === '.jpg' || ext === '.jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8;
  if (ext === '.webp') return buffer.subarray(0, 4).toString('ascii') === 'RIFF';
  if (ext === '.mp4') return buffer.subarray(4, 8).toString('ascii') === 'ftyp';
  return false;
}

const INITIAL_PROFILES: Record<string, PublicStudentProfile> = {
  stu_aditya: {
    id: 'stu_aditya',
    name: 'Aditya Kulkarni',
    username: 'aditya_k',
    avatarUrl: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=400&auto=format&fit=crop&q=80',
    course: 'B.Tech Computer Science',
    department: 'CSE',
    semester: 'Sem 6',
    college: 'IIT Bombay',
    intro: 'Distributed systems learner, ROS2 robotics contributor, and peer mentor.',
    skills: ['C++', 'Algorithms', 'ROS2', 'Linux'],
    interests: ['Algorithms', 'Robotics', 'Distributed Systems'],
    projects: [{ title: 'Campus Drone Sim', summary: 'ROS2 autonomous waypoint navigation prototype.' }],
    achievements: ['Solved 400+ algorithmic problems'],
    privacy: 'public',
    allowInteractions: 'everyone',
    followerIds: ['stu_meera'],
    followingIds: ['stu_meera'],
    followRequestIds: [],
    isDemoProfile: false,
  },
  stu_meera: {
    id: 'stu_meera',
    name: 'Meera Iyer',
    username: 'meera_iyer',
    avatarUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&auto=format&fit=crop&q=80',
    course: 'B.Com (Hons) & Product Design',
    department: 'Commerce & Design',
    semester: 'Sem 4',
    college: 'Delhi University',
    intro: 'Product thinker organizing collegiate hackathons and study exchanges.',
    skills: ['UI/UX', 'Product Strategy', 'Figma'],
    interests: ['Hackathons', 'Product Design', 'Entrepreneurship'],
    projects: [],
    achievements: ['Civic Tech Hackathon Finalist'],
    privacy: 'public',
    allowInteractions: 'everyone',
    followerIds: ['stu_aditya'],
    followingIds: ['stu_aditya'],
    followRequestIds: [],
    isDemoProfile: false,
  },
  stu_kabir: {
    id: 'stu_kabir',
    name: 'Kabir Malhotra',
    username: 'kabir_gate',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&auto=format&fit=crop&q=80',
    course: 'M.Sc Applied Mathematics',
    department: 'Mathematics',
    semester: 'Sem 2',
    college: 'IIT Roorkee',
    intro: 'Preparing for GATE CS/DA and leading peer Operating Systems & Linear Algebra discussions.',
    skills: ['Operating Systems', 'Linear Algebra', 'Probability', 'Python'],
    interests: ['GATE Prep', 'Mathematics', 'Machine Learning'],
    projects: [],
    achievements: [],
    privacy: 'public',
    allowInteractions: 'everyone',
    followerIds: [],
    followingIds: [],
    followRequestIds: [],
    isDemoProfile: false,
  },
};

const INITIAL_COMMUNITIES: CommunityGroup[] = [
  {
    id: 'comm_tech_coding',
    name: 'Engineers & Developers Club',
    description: 'Central campus developer community for competitive programming, fullstack projects, and collaborative research.',
    category: 'Academic',
    coverImage: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=80',
    rules: [
      'Share clean, reproducible code blocks with language annotations',
      'No unsolicited recruitment or commercial spamming',
      'Encourage constructive feedback and respectful peer reviews',
    ],
    requirePostApproval: false,
    visibility: 'public',
    pendingMemberIds: [],
    isStudyGroup: false,
    announcements: [],
    members: [
      { studentId: 'stu_aditya', role: 'Owner', joinedAt: '2026-01-10T00:00:00Z' },
    ],
    trendingTags: ['#DSA', '#SystemDesign', '#Hackathons', '#WebDev'],
    createdAt: '2026-01-10T00:00:00Z',
    isDemoCommunity: false,
  },
  {
    id: 'comm_gate_prep',
    name: 'GATE & Data Structures Study Group',
    description: 'Dedicated study group for Data Structures, OS, DBMS, and GATE 2027 peer problem-solving.',
    category: 'Study Group',
    coverImage: 'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=800&auto=format&fit=crop&q=80',
    rules: [
      'Cite textbook/syllabus topic when sharing numericals',
      'Keep group tasks focused on weekly study milestones',
    ],
    requirePostApproval: false,
    visibility: 'public',
    pendingMemberIds: [],
    isStudyGroup: true,
    subject: 'Computer Science',
    course: 'B.Tech CSE / GATE',
    semester: 'Sem 5–6',
    goals: ['Complete Graph Algorithms & DP PYQs', 'Weekly 2-hour timed OS mock tests'],
    tasks: [
      { id: 'sgt_1', title: 'Revise Dijkstra & Bellman-Ford edge cases', completed: false, createdAt: '2026-11-25T10:00:00Z' },
      { id: 'sgt_2', title: 'Solve 15 GATE OS Synchronization PYQs', completed: true, createdAt: '2026-11-24T10:00:00Z' },
    ],
    resources: [
      { id: 'sgr_1', title: 'Standard 2PL vs Rigorous 2PL Reference Notes', sharedBy: 'Kabir Malhotra', createdAt: '2026-11-24T10:00:00Z' },
    ],
    announcements: [],
    members: [{ studentId: 'stu_kabir', role: 'Owner', joinedAt: '2026-01-15T00:00:00Z' }],
    trendingTags: ['#GATE2027', '#PYQs', '#DataStructures'],
    createdAt: '2026-01-15T00:00:00Z',
    isDemoCommunity: false,
  },
  {
    id: 'comm_campus_life',
    name: 'Campus Life, Fests & Opportunities',
    description: 'Collegiate square for inter-college fests, club activities, project builds, and campus events.',
    category: 'College Life',
    coverImage: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?w=800&auto=format&fit=crop&q=80',
    rules: [
      'Maintain collegiate decorum and mutual respect',
      'Tag club events with venue, mode, and official links',
    ],
    requirePostApproval: false,
    visibility: 'public',
    pendingMemberIds: [],
    isStudyGroup: false,
    announcements: [],
    members: [{ studentId: 'stu_meera', role: 'Owner', joinedAt: '2026-01-01T00:00:00Z' }],
    trendingTags: ['#CampusFest', '#Clubs', '#Projects', '#Internships'],
    createdAt: '2026-01-01T00:00:00Z',
    isDemoCommunity: false,
  },
];

const INITIAL_POSTS: CommunityPost[] = [
  {
    id: 'post_dsa_recursion',
    communityId: 'comm_gate_prep',
    authorId: 'stu_aditya',
    authorName: 'Aditya Kulkarni',
    authorAvatar: INITIAL_PROFILES.stu_aditya.avatarUrl,
    authorCourse: 'B.Tech CSE',
    authorCollege: 'IIT Bombay',
    authorSemester: 'Sem 6',
    type: 'Ask a Question',
    title: 'How to choose between interval DP [i..j] vs prefix DP [1..i] in problem formulation?',
    content:
      'When designing 2D dynamic programming recurrences, what clean invariant signals that you should split by arbitrary ranges [i..k] + [k+1..j] instead of transitioning from [i-1]?',
    subject: 'Computer Science',
    academicLevel: 'Undergraduate',
    topicTag: 'Dynamic Programming',
    tags: ['#Algorithms', '#DynamicProgramming', '#GATE2027'],
    createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
    upvoterIds: ['stu_kabir'],
    helpfulIds: ['stu_kabir'],
    bookmarkedByIds: [],
    questionStatus: 'Answered',
    acceptedAnswerId: 'ans_dsa_1',
    isPinned: true,
    answers: [
      {
        id: 'ans_dsa_1',
        postId: 'post_dsa_recursion',
        authorId: 'stu_kabir',
        authorName: 'Kabir Malhotra',
        authorAvatar: INITIAL_PROFILES.stu_kabir.avatarUrl,
        authorCourse: 'M.Sc Applied Mathematics',
        content:
          'Look at whether optimal cost requires combining two independent contiguous sub-segments (like Matrix Chain Multiplication or Burst Balloons -> Interval DP) vs extending a running boundary left-to-right (like Knapsack or LCS -> Prefix DP).',
        createdAt: new Date(Date.now() - 3600000 * 3).toISOString(),
        upvoterIds: ['stu_aditya'],
        helpfulVoterIds: ['stu_aditya'],
        isAccepted: true,
        replies: [],
      },
    ],
    comments: [],
  },
  {
    id: 'post_project_campus_nav',
    communityId: 'comm_tech_coding',
    authorId: 'stu_aditya',
    authorName: 'Aditya Kulkarni',
    authorAvatar: INITIAL_PROFILES.stu_aditya.avatarUrl,
    authorCourse: 'B.Tech CSE',
    authorCollege: 'IIT Bombay',
    authorSemester: 'Sem 6',
    type: 'Project Showcase',
    title: 'Campus Indoor Navigation & Accessibility Companion (Looking for React Native & IoT Teammates)',
    content:
      'Building an open-source campus building wayfinder using BLE beacons and accessible turn-by-turn cues for large university labs. Looking for 1 Android UI developer and 1 IoT hardware enthusiast.',
    tags: ['#Android', '#IoT', '#Accessibility', '#OpenSource'],
    projectDetails: {
      category: 'Android Development',
      status: 'Looking for Teammates',
      requiredSkills: ['React Native', 'Bluetooth BLE', 'TypeScript'],
      technologies: ['Expo', 'Node.js', 'TypeScript', 'ESP32'],
      githubUrl: 'https://github.com',
      collaborationRequests: [],
    },
    createdAt: new Date(Date.now() - 3600000 * 12).toISOString(),
    upvoterIds: ['stu_meera'],
    helpfulIds: [],
    bookmarkedByIds: [],
    answers: [],
    comments: [],
  },
  {
    id: 'post_study_poll',
    communityId: 'comm_gate_prep',
    authorId: 'stu_meera',
    authorName: 'Meera Iyer',
    authorAvatar: INITIAL_PROFILES.stu_meera.avatarUrl,
    authorCourse: 'B.Com (Hons)',
    authorCollege: 'Delhi University',
    authorSemester: 'Sem 4',
    type: 'Poll',
    title: 'Weekend Study Sprint Schedule Poll',
    content: 'Which time slot works best for our upcoming weekend group problem-solving and resume critique session?',
    tags: ['#StudySprint', '#CommunityPoll'],
    poll: {
      id: 'poll_weekend_sprint',
      question: 'Preferred Weekend Study Sprint Slot?',
      options: [
        { id: 'opt_1', label: 'Saturday 10:00 AM – 12:00 PM', voterIds: ['stu_aditya'] },
        { id: 'opt_2', label: 'Saturday 6:00 PM – 8:00 PM', voterIds: ['stu_kabir'] },
        { id: 'opt_3', label: 'Sunday 4:00 PM – 6:00 PM', voterIds: [] },
      ],
      allowMultiple: false,
      allowVoteChange: true,
      isClosed: false,
      createdAt: new Date(Date.now() - 3600000 * 24).toISOString(),
    },
    createdAt: new Date(Date.now() - 3600000 * 24).toISOString(),
    upvoterIds: [],
    helpfulIds: [],
    bookmarkedByIds: [],
    answers: [],
    comments: [],
  },
];

const INITIAL_FALLBACK_STATE: CommunityState = {
  communities: INITIAL_COMMUNITIES,
  posts: INITIAL_POSTS,
  drafts: [],
  publicStudents: Object.values(INITIAL_PROFILES),
  followedStudentIds: [],
  blockedStudentIds: [],
  mutedCommunityIds: [],
  mutedPostIds: [],
  recentSearches: ['Dynamic Programming', 'GATE 2027', 'React Native'],
  reports: [],
  notificationPrefs: {
    replies: true,
    acceptedAnswers: true,
    announcements: true,
    polls: true,
    newPostsInFollowed: true,
  },
  profilesByUser: INITIAL_PROFILES,
  followedByUser: {},
  followRequestsByUser: {},
  savedPostIdsByUser: {},
  blockedByUser: {},
  hiddenPostsByUser: {},
  followedTopicsByUser: {},
  recentSearchesByUser: {},
  restrictedUsers: {},
  auditLogs: [],
  mediaFiles: {},
};

const communityStorage = new ModuleStorage<CommunityState>(
  'community',
  DB_PATH,
  () => INITIAL_FALLBACK_STATE
);

const communityAdminSessions = new Set<string>();

function loadDb(): CommunityState {
  const db = communityStorage.get();
  let updated = false;
  if (!db.profilesByUser) {
    db.profilesByUser = { ...INITIAL_PROFILES };
    updated = true;
  }
  if (!db.followedByUser) {
    db.followedByUser = {};
    updated = true;
  }
  if (!db.followRequestsByUser) {
    db.followRequestsByUser = {};
    updated = true;
  }
  if (!db.savedPostIdsByUser) {
    db.savedPostIdsByUser = {};
    updated = true;
  }
  if (!db.blockedByUser) {
    db.blockedByUser = {};
    updated = true;
  }
  if (!db.hiddenPostsByUser) {
    db.hiddenPostsByUser = {};
    updated = true;
  }
  if (!db.followedTopicsByUser) {
    db.followedTopicsByUser = {};
    updated = true;
  }
  if (!db.recentSearchesByUser) {
    db.recentSearchesByUser = {};
    updated = true;
  }
  if (!db.restrictedUsers) {
    db.restrictedUsers = {};
    updated = true;
  }
  if (!Array.isArray(db.auditLogs)) {
    db.auditLogs = [];
    updated = true;
  }
  if (!db.mediaFiles) {
    db.mediaFiles = {};
    updated = true;
  }
  if (updated) saveDb(db);
  return db;
}

function saveDb(db: CommunityState): void {
  communityStorage.saveSync(db);
}

async function resolveAuthenticatedUserId(req: Request): Promise<string> {
  const verified = await verifyBearerToken(req.headers.authorization);
  if (verified?.userId) {
    return verified.userId;
  }
  const uid = extractAuthenticatedUserId(req, '');
  if (uid) return uid;
  const authorFallback = req.body?.authorId;
  return typeof authorFallback === 'string' && authorFallback.trim() ? authorFallback.trim() : '';
}

function isCommunityVisibleToUser(group: CommunityGroup, userId: string): boolean {
  if (!group.visibility || group.visibility === 'public') return true;
  return group.members.some((m) => m.studentId === userId);
}

function filterVisiblePosts(db: CommunityState, userId: string): CommunityPost[] {
  const blocked = new Set(db.blockedByUser?.[userId] || []);
  const hidden = new Set(db.hiddenPostsByUser?.[userId] || []);
  const allowedCommIds = new Set(
    db.communities.filter((c) => isCommunityVisibleToUser(c, userId)).map((c) => c.id)
  );

  return db.posts.filter((p) => {
    if (blocked.has(p.authorId)) return false;
    if (hidden.has(p.id)) return false;
    if (p.pendingApproval && p.authorId !== userId && !communityAdminSessions.has(userId)) {
      return false;
    }
    if (p.communityId && db.communities.some((c) => c.id === p.communityId) && !allowedCommIds.has(p.communityId)) {
      return false;
    }
    return true;
  });
}

function computeTrendingTags(posts: CommunityPost[]): Array<{ tag: string; count: number }> {
  const map: Record<string, number> = {};
  for (const p of posts) {
    for (const raw of p.tags || []) {
      const clean = raw.startsWith('#') ? raw : `#${raw}`;
      map[clean] = (map[clean] || 0) + 1;
    }
  }
  return Object.entries(map)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([tag, count]) => ({ tag, count }));
}

function computeSuggestedConnections(db: CommunityState, userId: string) {
  const me = db.profilesByUser?.[userId];
  const following = new Set(db.followedByUser?.[userId] || []);
  const blocked = new Set(db.blockedByUser?.[userId] || []);
  const myJoinedComms = new Set(
    db.communities.filter((c) => c.members.some((m) => m.studentId === userId)).map((c) => c.id)
  );

  return Object.values(db.profilesByUser || {})
    .filter((p) => p.id !== userId && !following.has(p.id) && !blocked.has(p.id))
    .map((candidate) => {
      const reasons: string[] = [];
      let score = 0;

      if (me?.college && candidate.college && me.college.toLowerCase() === candidate.college.toLowerCase()) {
        score += 30;
        reasons.push(`Same campus (${candidate.college})`);
      }
      if (me?.course && candidate.course && candidate.course.toLowerCase().includes(me.course.toLowerCase().split(' ')[0])) {
        score += 20;
        reasons.push(`Similar course (${candidate.course})`);
      }
      const sharedInterests = (me?.interests || []).filter((int) =>
        (candidate.interests || []).some((ci) => ci.toLowerCase() === int.toLowerCase())
      );
      if (sharedInterests.length > 0) {
        score += 18;
        reasons.push(`Shared interest: ${sharedInterests.slice(0, 2).join(', ')}`);
      }
      const sharedSkills = (me?.skills || []).filter((sk) =>
        (candidate.skills || []).some((cs) => cs.toLowerCase() === sk.toLowerCase())
      );
      if (sharedSkills.length > 0) {
        score += 14;
        reasons.push(`Shared skill: ${sharedSkills.slice(0, 2).join(', ')}`);
      }
      const commonComm = db.communities.find(
        (c) => myJoinedComms.has(c.id) && c.members.some((m) => m.studentId === candidate.id)
      );
      if (commonComm) {
        score += 15;
        reasons.push(`Member in ${commonComm.name}`);
      }
      if (reasons.length === 0) {
        reasons.push(`${candidate.course || 'Student'} at ${candidate.college || 'KAMPUS'}`);
      }

      return { profile: candidate, score, reason: reasons.join(' · ') };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);
}

function appendAudit(
  db: CommunityState,
  actorId: string,
  action: string,
  targetType: string,
  targetId: string,
  summary: string
) {
  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `caud_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    actorId,
    action,
    targetType,
    targetId,
    summary,
    timestamp: new Date().toISOString(),
  });
  db.auditLogs = db.auditLogs.slice(0, 250);
}

export function registerCommunityBackend(app: Express): void {
  // ============================================================================
  // 1. BOOTSTRAP (Preserves Web & Powers Complete Mobile Experience)
  // ============================================================================
  app.get('/api/community/bootstrap', async (req: Request, res: Response): Promise<void> => {
    try {
      const db = loadDb();
      const userId = (await resolveAuthenticatedUserId(req)) || 'student_default';
      const visiblePosts = filterVisiblePosts(db, userId);
      const visibleGroups = db.communities.filter((c) => isCommunityVisibleToUser(c, userId) || !c.visibility || c.visibility === 'public');
      const isAdmin = communityAdminSessions.has(userId);

      // Expose non-sensitive profile list (redacting private emails/phones)
      const publicProfiles = Object.values(db.profilesByUser || {}).map((p) => {
        if (p.privacy === 'private' && p.id !== userId && !(db.followedByUser?.[userId] || []).includes(p.id)) {
          return {
            id: p.id,
            name: p.name,
            username: p.username,
            avatarUrl: p.avatarUrl,
            college: p.college,
            course: p.course,
            semester: p.semester,
            intro: 'Private profile — follow to view activity & bio.',
            interests: [],
            privacy: p.privacy,
            followerIds: p.followerIds || [],
            followingIds: p.followingIds || [],
            followRequestIds: p.followRequestIds || [],
            isDemoProfile: false,
          } as PublicStudentProfile;
        }
        return p;
      });

      res.json({
        success: true,
        data: {
          ...db,
          communities: visibleGroups,
          posts: visiblePosts,
          publicStudents: publicProfiles,
          followedStudentIds: db.followedByUser?.[userId] || db.followedStudentIds || [],
          blockedStudentIds: db.blockedByUser?.[userId] || [],
          savedPostIds: db.savedPostIdsByUser?.[userId] || [],
          followedTopics: db.followedTopicsByUser?.[userId] || [],
          recentSearches: db.recentSearchesByUser?.[userId] || db.recentSearches || [],
          trendingTags: computeTrendingTags(visiblePosts),
          suggestions: computeSuggestedConnections(db, userId),
          reports: isAdmin ? db.reports : [],
          isAdmin,
          mediaFiles: undefined,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // ============================================================================
  // 2. PAGINATED FEED, PERSONALIZATION & UNIVERSAL SEARCH
  // ============================================================================
  app.get('/api/community/feed', async (req: Request, res: Response): Promise<void> => {
    const userId = (await resolveAuthenticatedUserId(req)) || 'student_default';
    const db = loadDb();
    const tab = String(req.query.tab || 'for-you').toLowerCase();
    const category = String(req.query.category || 'All');
    const subject = String(req.query.subject || 'All');
    const college = String(req.query.college || '').trim().toLowerCase();
    const q = String(req.query.q || '').trim().toLowerCase();
    const sort = String(req.query.sort || 'latest').toLowerCase();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(40, Math.max(1, Number(req.query.limit) || 12));

    let list = filterVisiblePosts(db, userId);
    const followingSet = new Set(db.followedByUser?.[userId] || []);
    const joinedComms = new Set(
      db.communities.filter((c) => c.members.some((m) => m.studentId === userId)).map((c) => c.id)
    );
    const savedSet = new Set(db.savedPostIdsByUser?.[userId] || []);
    const followedTopics = new Set((db.followedTopicsByUser?.[userId] || []).map((t) => t.toLowerCase()));
    const userProf = db.profilesByUser?.[userId];

    if (tab === 'following') {
      list = list.filter((p) => followingSet.has(p.authorId));
    } else if (tab === 'my-communities') {
      list = list.filter((p) => joinedComms.has(p.communityId));
    } else if (tab === 'questions') {
      list = list.filter((p) => p.type === 'Ask a Question');
    } else if (tab === 'projects') {
      list = list.filter((p) => p.type === 'Project Showcase' || Boolean(p.projectDetails));
    } else if (tab === 'events') {
      list = list.filter((p) => p.type === 'Event Announcement' || Boolean(p.eventDetails));
    } else if (tab === 'opportunities') {
      list = list.filter(
        (p) =>
          p.type === 'Internship Experience' ||
          p.type === 'Share a Resource' ||
          p.tags.some((t) => t.toLowerCase().includes('intern') || t.toLowerCase().includes('opportunity'))
      );
    } else if (tab === 'saved') {
      list = list.filter((p) => savedSet.has(p.id) || (p.bookmarkedByIds || []).includes(userId));
    }

    if (category !== 'All') {
      const commIds = new Set(
        db.communities.filter((c) => c.category.toLowerCase() === category.toLowerCase()).map((c) => c.id)
      );
      list = list.filter((p) => commIds.has(p.communityId) || p.type.toLowerCase() === category.toLowerCase());
    }
    if (subject !== 'All') {
      list = list.filter((p) => (p.subject || '').toLowerCase() === subject.toLowerCase());
    }
    if (college) {
      list = list.filter((p) => (p.authorCollege || '').toLowerCase().includes(college));
    }
    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.content.toLowerCase().includes(q) ||
          p.authorName.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
      );
      if (userId) {
        const prev = (db.recentSearchesByUser?.[userId] || []).filter((s) => s.toLowerCase() !== q);
        db.recentSearchesByUser![userId] = [q, ...prev].slice(0, 10);
        saveDb(db);
      }
    }

    // Scoring / Sorting
    list = [...list].sort((a, b) => {
      if (sort === 'most-answered') {
        return (b.answers?.length || 0) - (a.answers?.length || 0);
      }
      if (sort === 'most-helpful' || sort === 'trending') {
        const sb = (b.upvoterIds?.length || 0) + (b.helpfulIds?.length || 0) * 2 + (b.comments?.length || 0);
        const sa = (a.upvoterIds?.length || 0) + (a.helpfulIds?.length || 0) * 2 + (a.comments?.length || 0);
        return sb - sa;
      }
      if (sort === 'unanswered') {
        const aUn = (a.answers?.length || 0) === 0 ? 1 : 0;
        const bUn = (b.answers?.length || 0) === 0 ? 1 : 0;
        if (bUn !== aUn) return bUn - aUn;
      }
      if (tab === 'for-you' && sort === 'latest') {
        const scorePost = (p: CommunityPost) => {
          let s = 0;
          if (followingSet.has(p.authorId)) s += 20;
          if (joinedComms.has(p.communityId)) s += 15;
          if (p.tags.some((t) => followedTopics.has(t.toLowerCase()))) s += 12;
          if (userProf?.course && p.authorCourse.toLowerCase().includes(userProf.course.toLowerCase().split(' ')[0])) {
            s += 8;
          }
          return s;
        };
        const diff = scorePost(b) - scorePost(a);
        if (diff !== 0) return diff;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const posts = list.slice((page - 1) * limit, page * limit);
    res.json({ success: true, posts, total, page, totalPages });
  });

  app.post('/api/community/feed/preference', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const { action, postId, topic } = req.body || {};
    if (!userId) {
      res.status(400).json({ success: false, error: 'Authenticated userId required.' });
      return;
    }
    const db = loadDb();
    if (action === 'hide' && postId) {
      const cur = db.hiddenPostsByUser![userId] || [];
      if (!cur.includes(postId)) db.hiddenPostsByUser![userId] = [postId, ...cur];
    } else if (action === 'follow-topic' && topic) {
      const clean = String(topic).trim();
      const cur = db.followedTopicsByUser![userId] || [];
      if (!cur.includes(clean)) db.followedTopicsByUser![userId] = [clean, ...cur];
    } else if (action === 'unfollow-topic' && topic) {
      db.followedTopicsByUser![userId] = (db.followedTopicsByUser![userId] || []).filter(
        (t) => t.toLowerCase() !== String(topic).trim().toLowerCase()
      );
    } else if (action === 'reset') {
      db.hiddenPostsByUser![userId] = [];
      db.followedTopicsByUser![userId] = [];
    }
    saveDb(db);
    res.json({
      success: true,
      followedTopics: db.followedTopicsByUser![userId] || [],
      hiddenPosts: db.hiddenPostsByUser![userId] || [],
    });
  });

  app.get('/api/community/search', async (req: Request, res: Response): Promise<void> => {
    const userId = (await resolveAuthenticatedUserId(req)) || 'student_default';
    const q = String(req.query.q || '').trim().toLowerCase();
    const db = loadDb();

    const visiblePosts = filterVisiblePosts(db, userId);
    const posts = visiblePosts.filter(
      (p) =>
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q)) ||
        p.authorName.toLowerCase().includes(q)
    );
    const communities = db.communities.filter(
      (c) =>
        (isCommunityVisibleToUser(c, userId) || !c.visibility || c.visibility === 'public') &&
        (!q || c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q) || c.category.toLowerCase().includes(q))
    );
    const students = Object.values(db.profilesByUser || {}).filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.username || '').toLowerCase().includes(q) ||
        s.college.toLowerCase().includes(q) ||
        s.course.toLowerCase().includes(q)
    );

    res.json({
      success: true,
      posts: posts.slice(0, 20),
      communities: communities.slice(0, 15),
      students: students.slice(0, 15),
      trendingTags: computeTrendingTags(visiblePosts),
    });
  });

  // ============================================================================
  // 3. SECURE MEDIA UPLOAD & ACCESS
  // ============================================================================
  app.post('/api/community/upload-media', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const { fileName, mimeType, base64Data } = req.body || {};
    if (!userId || !fileName || !base64Data) {
      res.status(400).json({ success: false, error: 'Missing media payload.' });
      return;
    }
    const ext = path.extname(String(fileName)).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.webp', '.pdf', '.mp4'].includes(ext)) {
      res.status(400).json({ success: false, error: 'Unsupported media format. Use PNG, JPG, WEBP, PDF, or MP4.' });
      return;
    }
    const clean = String(base64Data).includes(',')
      ? String(base64Data).split(',')[1]
      : String(base64Data);
    const buffer = Buffer.from(clean, 'base64');
    if (!validateMediaMagicBytes(buffer, ext)) {
      res.status(400).json({ success: false, error: 'Invalid or oversized (>5 MB) media file.' });
      return;
    }
    const db = loadDb();
    const id = `cmed_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
    db.mediaFiles![id] = {
      id,
      ownerId: userId,
      fileName: String(fileName).slice(0, 120),
      mimeType: String(mimeType || 'application/octet-stream'),
      sizeBytes: buffer.length,
      base64Data: clean,
      createdAt: new Date().toISOString(),
    };
    saveDb(db);
    res.status(201).json({
      success: true,
      media: {
        id,
        fileName: String(fileName),
        mimeType: String(mimeType || 'application/octet-stream'),
        kind: ext === '.mp4' ? 'video' : ext === '.pdf' ? 'document' : 'image',
        sizeBytes: buffer.length,
        dataUrl: `/api/community/media/${id}`,
      },
    });
  });

  app.get('/api/community/media/:id', async (req: Request, res: Response): Promise<void> => {
    const db = loadDb();
    const file = db.mediaFiles?.[req.params.id];
    if (!file) {
      res.status(404).send('Media not found');
      return;
    }
    res.setHeader('Content-Type', file.mimeType);
    res.send(Buffer.from(file.base64Data, 'base64'));
  });

  // ============================================================================
  // 4. POSTS CRUD, REACTIONS, POLLS, SAVED POSTS, DRAFTS
  // ============================================================================
  const handleCreatePost = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = (await resolveAuthenticatedUserId(req)) || 'usr_live_student';
      if (!checkRateLimit(`post_${userId}`, 20, 60000)) {
        res.status(429).json({ success: false, error: 'Posting rate limit reached. Wait a moment.' });
        return;
      }

      const db = loadDb();
      if (db.restrictedUsers?.[userId]) {
        res.status(403).json({
          success: false,
          error: `Posting restricted: ${db.restrictedUsers[userId].reason}`,
        });
        return;
      }

      const {
        communityId,
        authorName,
        authorAvatar,
        authorCourse,
        authorCollege,
        authorSemester,
        type,
        title,
        content,
        subject,
        academicLevel,
        topicTag,
        tags = [],
        linkUrl,
        codeSnippet,
        attachment,
        mediaAttachments,
        hasPoll,
        pollQuestion,
        pollOptions,
        pollAllowMultiple,
        projectDetails,
        eventDetails,
      } = req.body || {};

      if (!String(title || '').trim() || !String(content || '').trim()) {
        res.status(400).json({ success: false, error: 'Post title and content are required.' });
        return;
      }

      const targetComm = db.communities.find((c) => c.id === (communityId || 'comm_tech_coding'));
      if (targetComm && targetComm.visibility === 'private' && !targetComm.members.some((m) => m.studentId === userId)) {
        res.status(403).json({ success: false, error: 'Only members of a private community can post inside it.' });
        return;
      }

      const cleanTags = Array.isArray(tags)
        ? tags.map((t: string) => (String(t).startsWith('#') ? String(t).trim() : `#${String(t).trim()}`)).filter(Boolean)
        : [];

      const newPost: CommunityPost = {
        id: 'post_' + Date.now().toString(36) + '_' + crypto.randomBytes(2).toString('hex'),
        communityId: communityId || 'comm_tech_coding',
        authorId: userId,
        authorName: String(authorName || db.profilesByUser?.[userId]?.name || 'Campus Scholar').slice(0, 60),
        authorAvatar:
          authorAvatar ||
          db.profilesByUser?.[userId]?.avatarUrl ||
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
        authorCourse: String(authorCourse || db.profilesByUser?.[userId]?.course || 'Undergraduate'),
        authorCollege: String(authorCollege || db.profilesByUser?.[userId]?.college || ''),
        authorSemester: String(authorSemester || db.profilesByUser?.[userId]?.semester || 'Sem 4'),
        type: type || 'General Discussion',
        title: String(title).trim().slice(0, 200),
        content: String(content).trim().slice(0, 5000),
        subject,
        academicLevel,
        topicTag,
        tags: cleanTags,
        linkUrl: sanitizeHttpUrl(linkUrl),
        codeSnippet:
          codeSnippet?.code
            ? { language: String(codeSnippet.language || 'text'), code: String(codeSnippet.code).slice(0, 3000) }
            : undefined,
        attachment,
        mediaAttachments: Array.isArray(mediaAttachments) ? mediaAttachments.slice(0, 4) : undefined,
        poll:
          (hasPoll || type === 'Poll') && pollQuestion
            ? {
                id: 'poll_' + Date.now().toString(36),
                question: String(pollQuestion).trim(),
                options: Array.isArray(pollOptions)
                  ? pollOptions
                      .filter((o: string) => String(o).trim().length > 0)
                      .map((opt: string, idx: number) => ({
                        id: 'opt_' + idx,
                        label: String(opt).trim(),
                        voterIds: [],
                      }))
                  : [],
                allowMultiple: Boolean(pollAllowMultiple),
                allowVoteChange: true,
                isClosed: false,
                createdAt: new Date().toISOString(),
              }
            : undefined,
        projectDetails:
          projectDetails && type === 'Project Showcase'
            ? {
                category: String(projectDetails.category || 'Software'),
                status: projectDetails.status || 'Looking for Teammates',
                requiredSkills: Array.isArray(projectDetails.requiredSkills) ? projectDetails.requiredSkills : [],
                technologies: Array.isArray(projectDetails.technologies) ? projectDetails.technologies : [],
                githubUrl: sanitizeHttpUrl(projectDetails.githubUrl),
                demoUrl: sanitizeHttpUrl(projectDetails.demoUrl),
                collaborationRequests: [],
              }
            : undefined,
        eventDetails:
          eventDetails && type === 'Event Announcement'
            ? {
                eventName: String(eventDetails.eventName || title),
                organizer: String(eventDetails.organizer || authorName || 'Campus Club'),
                college: String(eventDetails.college || authorCollege || 'KAMPUS'),
                date: String(eventDetails.date || 'To Be Announced'),
                time: String(eventDetails.time || 'Check Official Link'),
                venue: String(eventDetails.venue || 'Campus'),
                mode: eventDetails.mode || 'Offline',
                deadlineISO: eventDetails.deadlineISO ? String(eventDetails.deadlineISO) : undefined,
                registrationUrl: sanitizeHttpUrl(eventDetails.registrationUrl),
                seatLimit: typeof eventDetails.seatLimit === 'number' ? eventDetails.seatLimit : null,
                attendeeIds: [],
              }
            : undefined,
        questionStatus: type === 'Ask a Question' ? 'Unanswered' : undefined,
        pendingApproval: Boolean(targetComm?.requirePostApproval),
        createdAt: new Date().toISOString(),
        upvoterIds: [],
        reactionMap: { like: [], celebrate: [], insightful: [] },
        helpfulIds: [],
        bookmarkedByIds: [],
        answers: [],
        comments: [],
      };

      db.posts.unshift(newPost);
      saveDb(db);
      res.status(201).json({ success: true, data: newPost, post: newPost });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  };

  app.post('/api/community/post', handleCreatePost);
  app.post('/api/community/posts', handleCreatePost);

  app.patch('/api/community/post/:id', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ success: false, error: 'Post not found.' });
      return;
    }
    if (post.authorId !== userId && !communityAdminSessions.has(userId)) {
      res.status(403).json({ success: false, error: 'Only the post author or an administrator can edit this post.' });
      return;
    }
    const { title, content, tags, linkUrl, projectDetails } = req.body || {};
    if (typeof title === 'string' && title.trim()) post.title = title.trim().slice(0, 200);
    if (typeof content === 'string' && content.trim()) post.content = content.trim().slice(0, 5000);
    if (Array.isArray(tags)) post.tags = tags.map(String);
    if (linkUrl !== undefined) post.linkUrl = sanitizeHttpUrl(linkUrl);
    if (projectDetails && post.projectDetails) {
      post.projectDetails = { ...post.projectDetails, ...projectDetails };
    }
    post.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json({ success: true, post });
  });

  app.delete('/api/community/post/:id', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ success: false, error: 'Post not found.' });
      return;
    }
    if (post.authorId !== userId && !communityAdminSessions.has(userId)) {
      res.status(403).json({ success: false, error: 'You can only delete your own posts.' });
      return;
    }
    db.posts = db.posts.filter((p) => p.id !== post.id);
    saveDb(db);
    res.json({ success: true });
  });

  const handleReactOrUpvote = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = await resolveAuthenticatedUserId(req);
      if (!userId) {
        res.status(400).json({ success: false, error: 'Authenticated User ID is required.' });
        return;
      }
      const db = loadDb();
      const post = db.posts.find((p) => p.id === req.params.id);
      if (!post) {
        res.status(404).json({ success: false, error: 'Post not found.' });
        return;
      }
      const reaction = String(req.body?.reaction || 'like');
      if (!post.reactionMap) post.reactionMap = { like: [...post.upvoterIds] };

      const hasUpvoted = post.upvoterIds.includes(userId);
      if (hasUpvoted) {
        post.upvoterIds = post.upvoterIds.filter((u) => u !== userId);
        Object.keys(post.reactionMap).forEach((k) => {
          post.reactionMap![k] = (post.reactionMap![k] || []).filter((u) => u !== userId);
        });
      } else {
        post.upvoterIds.push(userId);
        const arr = post.reactionMap[reaction] || [];
        if (!arr.includes(userId)) arr.push(userId);
        post.reactionMap[reaction] = arr;

        if (post.authorId !== userId) {
          dispatchNotification({
            userId: post.authorId,
            title: 'New Appreciation on Your Post',
            description: `A fellow scholar reacted to "${post.title.slice(0, 60)}"`,
            category: 'Community',
            priority: 'Normal',
            linkRoute: 'Community',
            sourceModule: 'community',
          });
        }
      }
      saveDb(db);
      res.json({
        success: true,
        upvoterIds: post.upvoterIds,
        reactionMap: post.reactionMap,
        isUpvoted: !hasUpvoted,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  };

  app.post('/api/community/post/:id/upvote', handleReactOrUpvote);
  app.post('/api/community/post/:id/react', handleReactOrUpvote);
  app.post('/api/community/posts/:id/like', handleReactOrUpvote);
  app.post('/api/community/posts/:id/react', handleReactOrUpvote);

  app.post('/api/community/post/:id/save', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    if (!userId) {
      res.status(400).json({ success: false, error: 'Authenticated User ID required.' });
      return;
    }
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ success: false, error: 'Post not found.' });
      return;
    }
    const userSaved = db.savedPostIdsByUser![userId] || [];
    const isSaved = userSaved.includes(post.id);
    if (isSaved) {
      db.savedPostIdsByUser![userId] = userSaved.filter((id) => id !== post.id);
      post.bookmarkedByIds = (post.bookmarkedByIds || []).filter((id) => id !== userId);
    } else {
      db.savedPostIdsByUser![userId] = [post.id, ...userSaved];
      if (!post.bookmarkedByIds.includes(userId)) post.bookmarkedByIds.push(userId);
    }
    saveDb(db);
    res.json({ success: true, savedPostIds: db.savedPostIdsByUser![userId], isSaved: !isSaved });
  });

  app.post('/api/community/post/:id/poll-vote', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const { optionId } = req.body || {};
    if (!userId || !optionId) {
      res.status(400).json({ success: false, error: 'userId and optionId required.' });
      return;
    }
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post?.poll) {
      res.status(404).json({ success: false, error: 'Poll not found.' });
      return;
    }
    if (post.poll.isClosed) {
      res.status(400).json({ success: false, error: 'This poll is closed.' });
      return;
    }
    const alreadyVoted = post.poll.options.some((o) => o.voterIds.includes(userId));
    if (alreadyVoted && post.poll.allowVoteChange === false) {
      res.status(400).json({ success: false, error: 'Duplicate vote rejected; vote changing is disabled on this poll.' });
      return;
    }
    post.poll.options.forEach((opt) => {
      if (!post.poll!.allowMultiple) {
        opt.voterIds = opt.voterIds.filter((u) => u !== userId);
      }
      if (opt.id === optionId && !opt.voterIds.includes(userId)) {
        opt.voterIds.push(userId);
      }
    });
    saveDb(db);
    res.json({ success: true, poll: post.poll });
  });

  app.post('/api/community/post/:id/poll-close', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post?.poll) {
      res.status(404).json({ success: false, error: 'Poll not found.' });
      return;
    }
    if (post.authorId !== userId && !communityAdminSessions.has(userId)) {
      res.status(403).json({ success: false, error: 'Only the poll creator can close this poll.' });
      return;
    }
    post.poll.isClosed = true;
    saveDb(db);
    res.json({ success: true, poll: post.poll });
  });

  app.get('/api/community/drafts', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const db = loadDb();
    res.json({
      success: true,
      drafts: (db.drafts || []).filter((d: any) => !d.authorId || d.authorId === userId),
    });
  });

  app.post('/api/community/drafts', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    if (!userId) {
      res.status(400).json({ success: false, error: 'Authenticated userId required.' });
      return;
    }
    const db = loadDb();
    const draft: CommunityPostDraft & { authorId?: string } = {
      id: req.body?.id || `draft_${Date.now()}`,
      authorId: userId,
      communityId: req.body?.communityId || 'comm_tech_coding',
      type: req.body?.type || 'General Discussion',
      title: String(req.body?.title || ''),
      content: String(req.body?.content || ''),
      tags: Array.isArray(req.body?.tags) ? req.body.tags : [],
      savedAt: new Date().toISOString(),
    };
    db.drafts = [draft, ...(db.drafts || []).filter((d) => d.id !== draft.id)];
    saveDb(db);
    res.status(201).json({ success: true, draft });
  });

  app.delete('/api/community/drafts/:id', async (req: Request, res: Response): Promise<void> => {
    const db = loadDb();
    db.drafts = (db.drafts || []).filter((d) => d.id !== req.params.id);
    saveDb(db);
    res.json({ success: true });
  });

  // ============================================================================
  // 5. COMMENTS, REPLIES & Q&A ANSWERS (Paginated + Voting + Accept)
  // ============================================================================
  app.get('/api/community/post/:id/comments', (req: Request, res: Response): void => {
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ success: false, error: 'Post not found.' });
      return;
    }
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
    const allComments = post.comments || [];
    const paginatedComments = allComments.slice((page - 1) * limit, page * limit);
    res.json({
      success: true,
      comments: paginatedComments,
      answers: post.answers || [],
      totalComments: allComments.length,
      page,
    });
  });

  app.post('/api/community/post/:id/comment', async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = (await resolveAuthenticatedUserId(req)) || 'usr_live_student';
      const { id } = req.params;
      const { authorName, authorAvatar, authorCourse, content, parentId } = req.body || {};
      if (!String(content || '').trim()) {
        res.status(400).json({ success: false, error: 'Comment content cannot be empty.' });
        return;
      }
      const db = loadDb();
      const post = db.posts.find((p) => p.id === id);
      if (!post) {
        res.status(404).json({ success: false, error: 'Post not found.' });
        return;
      }
      const newComment = {
        id: 'com_' + Date.now().toString(36) + '_' + crypto.randomBytes(2).toString('hex'),
        parentId: parentId ? String(parentId) : undefined,
        authorId: userId,
        authorName: String(authorName || db.profilesByUser?.[userId]?.name || 'Campus Scholar'),
        authorAvatar:
          authorAvatar ||
          db.profilesByUser?.[userId]?.avatarUrl ||
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
        authorCourse: String(authorCourse || db.profilesByUser?.[userId]?.course || 'Student'),
        content: String(content).trim().slice(0, 2000),
        createdAt: new Date().toISOString(),
        upvoterIds: [],
      };
      if (!post.comments) post.comments = [];
      post.comments.push(newComment);
      saveDb(db);

      if (post.authorId !== userId) {
        dispatchNotification({
          userId: post.authorId,
          title: 'New Comment on Your Post',
          description: `${newComment.authorName} commented: "${newComment.content.slice(0, 70)}"`,
          category: 'Community',
          priority: 'Normal',
          linkRoute: 'Community',
          sourceModule: 'community',
        });
      }
      res.status(201).json({ success: true, comment: newComment });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.patch('/api/community/post/:id/comment/:commentId', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    const comment = post?.comments?.find((c) => c.id === req.params.commentId);
    if (!comment) {
      res.status(404).json({ success: false, error: 'Comment not found.' });
      return;
    }
    if (comment.authorId !== userId) {
      res.status(403).json({ success: false, error: 'You can only edit your own comments.' });
      return;
    }
    const content = String(req.body?.content || '').trim();
    if (!content) {
      res.status(400).json({ success: false, error: 'Content required.' });
      return;
    }
    comment.content = content.slice(0, 2000);
    comment.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json({ success: true, comment });
  });

  app.delete('/api/community/post/:id/comment/:commentId', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    const comment = post?.comments?.find((c) => c.id === req.params.commentId);
    if (!post || !comment) {
      res.status(404).json({ success: false, error: 'Comment not found.' });
      return;
    }
    if (comment.authorId !== userId && !communityAdminSessions.has(userId)) {
      res.status(403).json({ success: false, error: 'Not authorized to delete comment.' });
      return;
    }
    post.comments = post.comments.filter((c) => c.id !== comment.id);
    saveDb(db);
    res.json({ success: true });
  });

  app.post('/api/community/post/:id/comment/:commentId/upvote', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    const comment = post?.comments?.find((c) => c.id === req.params.commentId);
    if (!comment || !userId) {
      res.status(404).json({ success: false, error: 'Comment not found.' });
      return;
    }
    if (comment.upvoterIds.includes(userId)) {
      comment.upvoterIds = comment.upvoterIds.filter((u) => u !== userId);
    } else {
      comment.upvoterIds.push(userId);
    }
    saveDb(db);
    res.json({ success: true, comment });
  });

  app.post('/api/community/post/:id/answer', async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = (await resolveAuthenticatedUserId(req)) || 'usr_live_student';
      const { id } = req.params;
      const { authorName, authorAvatar, authorCourse, content } = req.body || {};
      if (!String(content || '').trim()) {
        res.status(400).json({ success: false, error: 'Answer content is required.' });
        return;
      }
      const db = loadDb();
      const post = db.posts.find((p) => p.id === id);
      if (!post) {
        res.status(404).json({ success: false, error: 'Post not found.' });
        return;
      }
      const newAnswer = {
        id: 'ans_' + Date.now().toString(36) + '_' + crypto.randomBytes(2).toString('hex'),
        postId: id,
        authorId: userId,
        authorName: String(authorName || db.profilesByUser?.[userId]?.name || 'Campus Scholar'),
        authorAvatar:
          authorAvatar ||
          db.profilesByUser?.[userId]?.avatarUrl ||
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
        authorCourse: String(authorCourse || db.profilesByUser?.[userId]?.course || 'Undergraduate'),
        content: String(content).trim().slice(0, 4000),
        createdAt: new Date().toISOString(),
        upvoterIds: [],
        helpfulVoterIds: [],
        isAccepted: false,
        replies: [],
      };
      if (!post.answers) post.answers = [];
      post.answers.push(newAnswer);
      if (!post.questionStatus || post.questionStatus === 'Unanswered') {
        post.questionStatus = 'Answered';
      }
      saveDb(db);
      if (post.authorId !== userId) {
        dispatchNotification({
          userId: post.authorId,
          title: 'New Answer to Your Question',
          description: `${newAnswer.authorName} answered "${post.title.slice(0, 60)}"`,
          category: 'Community',
          priority: 'Important',
          linkRoute: 'Community',
          sourceModule: 'community',
          important: true,
        });
      }
      res.status(201).json({ success: true, answer: newAnswer });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/community/post/:id/answer/:answerId/vote', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    const ans = post?.answers?.find((a) => a.id === req.params.answerId);
    if (!ans || !userId) {
      res.status(404).json({ success: false, error: 'Answer not found.' });
      return;
    }
    if (ans.upvoterIds.includes(userId)) {
      ans.upvoterIds = ans.upvoterIds.filter((u) => u !== userId);
    } else {
      ans.upvoterIds.push(userId);
    }
    saveDb(db);
    res.json({ success: true, answer: ans });
  });

  app.post('/api/community/post/:id/answer/:answerId/accept', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ success: false, error: 'Question not found.' });
      return;
    }
    if (post.authorId !== userId) {
      res.status(403).json({ success: false, error: 'Only the question author can mark an accepted answer.' });
      return;
    }
    const target = post.answers.find((a) => a.id === req.params.answerId);
    if (!target) {
      res.status(404).json({ success: false, error: 'Answer not found.' });
      return;
    }
    post.answers.forEach((a) => {
      a.isAccepted = a.id === target.id;
    });
    post.acceptedAnswerId = target.id;
    post.questionStatus = 'Solved';
    saveDb(db);
    if (target.authorId !== userId) {
      dispatchNotification({
        userId: target.authorId,
        title: 'Answer Marked Accepted!',
        description: `Your solution for "${post.title.slice(0, 60)}" was accepted by the author.`,
        category: 'Community',
        priority: 'Important',
        linkRoute: 'Community',
        sourceModule: 'community',
        important: true,
      });
    }
    res.json({ success: true, post });
  });

  // ============================================================================
  // 6. PROJECT COLLABORATION & EVENTS REGISTRATION
  // ============================================================================
  app.post('/api/community/projects/:id/request-collab', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const { userName, message } = req.body || {};
    if (!userId) {
      res.status(400).json({ success: false, error: 'Authenticated userId required.' });
      return;
    }
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post?.projectDetails) {
      res.status(404).json({ success: false, error: 'Project post not found.' });
      return;
    }
    if (post.projectDetails.collaborationRequests.some((r) => r.userId === userId)) {
      res.status(400).json({ success: false, error: 'You already sent a collaboration request for this project.' });
      return;
    }
    const reqEntry = {
      userId,
      userName: String(userName || db.profilesByUser?.[userId]?.name || 'KAMPUS Scholar'),
      message: String(message || 'Interested in collaborating on this project!').slice(0, 500),
      status: 'Pending' as const,
      createdAt: new Date().toISOString(),
    };
    post.projectDetails.collaborationRequests.push(reqEntry);
    saveDb(db);
    dispatchNotification({
      userId: post.authorId,
      title: 'Project Collaboration Request',
      description: `${reqEntry.userName} requested to join "${post.title.slice(0, 55)}"`,
      category: 'Community',
      priority: 'Important',
      linkRoute: 'Community',
      sourceModule: 'community',
      important: true,
    });
    res.status(201).json({ success: true, request: reqEntry, projectDetails: post.projectDetails });
  });

  app.patch('/api/community/projects/:id/collab/:reqUserId', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const { status } = req.body || {};
    if (!['Accepted', 'Rejected'].includes(status)) {
      res.status(400).json({ success: false, error: 'Status must be Accepted or Rejected.' });
      return;
    }
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post?.projectDetails) {
      res.status(404).json({ success: false, error: 'Project not found.' });
      return;
    }
    if (post.authorId !== userId) {
      res.status(403).json({ success: false, error: 'Only the project owner can accept or reject collaborators.' });
      return;
    }
    const target = post.projectDetails.collaborationRequests.find((r) => r.userId === req.params.reqUserId);
    if (!target) {
      res.status(404).json({ success: false, error: 'Collaboration request not found.' });
      return;
    }
    target.status = status;
    saveDb(db);
    dispatchNotification({
      userId: target.userId,
      title: `Collaboration Request ${status}`,
      description: `Your request for "${post.title.slice(0, 55)}" was ${status.toLowerCase()}.`,
      category: 'Community',
      priority: 'Important',
      linkRoute: 'Community',
      sourceModule: 'community',
      important: true,
    });
    res.json({ success: true, projectDetails: post.projectDetails });
  });

  app.post('/api/community/events/:id/register', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    if (!userId) {
      res.status(400).json({ success: false, error: 'Authenticated userId required.' });
      return;
    }
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post?.eventDetails) {
      res.status(404).json({ success: false, error: 'Community event not found.' });
      return;
    }
    if (post.eventDetails.attendeeIds.includes(userId)) {
      res.status(400).json({ success: false, error: 'Already registered for this event.' });
      return;
    }
    if (
      typeof post.eventDetails.seatLimit === 'number' &&
      post.eventDetails.attendeeIds.length >= post.eventDetails.seatLimit
    ) {
      res.status(400).json({ success: false, error: 'Event has reached capacity.' });
      return;
    }
    post.eventDetails.attendeeIds.push(userId);
    saveDb(db);
    res.json({ success: true, eventDetails: post.eventDetails });
  });

  app.post('/api/community/events/:id/cancel', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post?.eventDetails || !userId) {
      res.status(404).json({ success: false, error: 'Event not found.' });
      return;
    }
    post.eventDetails.attendeeIds = post.eventDetails.attendeeIds.filter((id) => id !== userId);
    saveDb(db);
    res.json({ success: true, eventDetails: post.eventDetails });
  });

  // ============================================================================
  // 7. PROFILES, FOLLOW REQUESTS, PRIVACY, SUGGESTIONS & BLOCKING
  // ============================================================================
  app.get('/api/community/profile/:id', async (req: Request, res: Response): Promise<void> => {
    const viewerId = await resolveAuthenticatedUserId(req);
    const db = loadDb();
    const target = db.profilesByUser?.[req.params.id];
    if (!target) {
      res.status(404).json({ success: false, error: 'Student profile not found.' });
      return;
    }
    const isBlocked =
      (db.blockedByUser?.[target.id] || []).includes(viewerId) ||
      (db.blockedByUser?.[viewerId] || []).includes(target.id);
    if (isBlocked) {
      res.status(403).json({ success: false, error: 'Profile unavailable due to block settings.' });
      return;
    }
    const isFollower = (db.followedByUser?.[viewerId] || []).includes(target.id);
    if (target.privacy === 'private' && target.id !== viewerId && !isFollower) {
      res.json({
        success: true,
        isLimitedPrivateView: true,
        profile: {
          id: target.id,
          name: target.name,
          username: target.username,
          avatarUrl: target.avatarUrl,
          college: target.college,
          course: target.course,
          semester: target.semester,
          intro: 'Private Account · Request follow to view posts, skills & achievements.',
          interests: [],
          privacy: 'private',
          followerIds: target.followerIds || [],
          followingIds: target.followingIds || [],
          followRequestIds: target.followRequestIds || [],
        },
        posts: [],
      });
      return;
    }

    const userPosts = filterVisiblePosts(db, viewerId).filter((p) => p.authorId === target.id);
    res.json({ success: true, isLimitedPrivateView: false, profile: target, posts: userPosts });
  });

  app.put('/api/community/profile', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    if (!userId) {
      res.status(400).json({ success: false, error: 'Authenticated userId required.' });
      return;
    }
    const db = loadDb();
    const existing = db.profilesByUser![userId] || {
      id: userId,
      name: 'KAMPUS Student',
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400',
      course: 'Undergraduate',
      semester: 'Sem 1',
      college: 'KAMPUS University',
      intro: '',
      interests: [],
      skills: [],
      projects: [],
      achievements: [],
      privacy: 'public',
      allowInteractions: 'everyone',
      followerIds: [],
      followingIds: [],
      followRequestIds: [],
      isDemoProfile: false,
    };
    const b = req.body || {};
    const updated: PublicStudentProfile = {
      ...existing,
      name: typeof b.name === 'string' && b.name.trim() ? b.name.trim().slice(0, 60) : existing.name,
      username: typeof b.username === 'string' ? b.username.trim().slice(0, 32) : existing.username,
      avatarUrl: typeof b.avatarUrl === 'string' && b.avatarUrl.trim() ? b.avatarUrl : existing.avatarUrl,
      college: typeof b.college === 'string' ? b.college.trim() : existing.college,
      course: typeof b.course === 'string' ? b.course.trim() : existing.course,
      department: typeof b.department === 'string' ? b.department.trim() : existing.department,
      semester: typeof b.semester === 'string' ? b.semester.trim() : existing.semester,
      intro: typeof b.intro === 'string' ? b.intro.trim().slice(0, 400) : existing.intro,
      skills: Array.isArray(b.skills) ? b.skills.map(String) : existing.skills,
      interests: Array.isArray(b.interests) ? b.interests.map(String) : existing.interests,
      privacy: ['public', 'private', 'restricted'].includes(b.privacy) ? b.privacy : existing.privacy,
      allowInteractions: ['everyone', 'followers', 'same-college'].includes(b.allowInteractions)
        ? b.allowInteractions
        : existing.allowInteractions,
    };
    db.profilesByUser![userId] = updated;
    db.publicStudents = Object.values(db.profilesByUser!);
    saveDb(db);
    res.json({ success: true, profile: updated });
  });

  app.post('/api/community/follow', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const { targetUserId } = req.body || {};
    if (!userId || !targetUserId || userId === targetUserId) {
      res.status(400).json({ success: false, error: 'Valid targetUserId required.' });
      return;
    }
    const db = loadDb();
    const target = db.profilesByUser?.[targetUserId];
    const currentList = db.followedByUser![userId] || [];

    if (currentList.includes(targetUserId)) {
      db.followedByUser![userId] = currentList.filter((id) => id !== targetUserId);
      if (target) target.followerIds = (target.followerIds || []).filter((id) => id !== userId);
      saveDb(db);
      res.json({ success: true, status: 'unfollowed', followedStudentIds: db.followedByUser![userId] });
      return;
    }

    if (target?.privacy === 'private') {
      const reqs = target.followRequestIds || [];
      if (!reqs.includes(userId)) reqs.push(userId);
      target.followRequestIds = reqs;
      saveDb(db);
      dispatchNotification({
        userId: targetUserId,
        title: 'New Follow Request',
        description: `${db.profilesByUser?.[userId]?.name || 'A student'} requested to follow your private profile.`,
        category: 'Community',
        priority: 'Important',
        linkRoute: 'Community',
        sourceModule: 'community',
      });
      res.json({ success: true, status: 'requested', followedStudentIds: currentList });
      return;
    }

    db.followedByUser![userId] = [targetUserId, ...currentList];
    if (target) {
      const f = target.followerIds || [];
      if (!f.includes(userId)) f.push(userId);
      target.followerIds = f;
    }
    saveDb(db);
    dispatchNotification({
      userId: targetUserId,
      title: 'New Follower on KAMPUS',
      description: `${db.profilesByUser?.[userId]?.name || 'A scholar'} started following you.`,
      category: 'Community',
      priority: 'Normal',
      linkRoute: 'Community',
      sourceModule: 'community',
    });
    res.json({ success: true, status: 'following', followedStudentIds: db.followedByUser![userId] });
  });

  app.post('/api/community/follow-request/respond', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const { requesterId, action } = req.body || {};
    const db = loadDb();
    const me = db.profilesByUser?.[userId];
    if (!me || !requesterId) {
      res.status(404).json({ success: false, error: 'Profile or requester not found.' });
      return;
    }
    me.followRequestIds = (me.followRequestIds || []).filter((id) => id !== requesterId);
    if (action === 'accept') {
      const f = me.followerIds || [];
      if (!f.includes(requesterId)) f.push(requesterId);
      me.followerIds = f;
      const rFollows = db.followedByUser![requesterId] || [];
      if (!rFollows.includes(userId)) db.followedByUser![requesterId] = [userId, ...rFollows];
      dispatchNotification({
        userId: requesterId,
        title: 'Follow Request Accepted',
        description: `${me.name} accepted your follow request.`,
        category: 'Community',
        priority: 'Normal',
        linkRoute: 'Community',
        sourceModule: 'community',
      });
    }
    saveDb(db);
    res.json({ success: true, profile: me });
  });

  app.get('/api/community/suggestions', async (req: Request, res: Response): Promise<void> => {
    const userId = (await resolveAuthenticatedUserId(req)) || 'student_default';
    const db = loadDb();
    res.json({ success: true, suggestions: computeSuggestedConnections(db, userId) });
  });

  app.post('/api/community/block', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const { targetUserId } = req.body || {};
    if (!userId || !targetUserId) {
      res.status(400).json({ success: false, error: 'targetUserId required.' });
      return;
    }
    const db = loadDb();
    const list = db.blockedByUser![userId] || [];
    const blocked = list.includes(targetUserId);
    db.blockedByUser![userId] = blocked ? list.filter((x) => x !== targetUserId) : [targetUserId, ...list];
    // Also sever active follow when blocking
    if (!blocked) {
      db.followedByUser![userId] = (db.followedByUser![userId] || []).filter((x) => x !== targetUserId);
    }
    saveDb(db);
    res.json({ success: true, blockedStudentIds: db.blockedByUser![userId], isBlocked: !blocked });
  });

  // ============================================================================
  // 8. COMMUNITIES & STUDY GROUPS (Join, Leave, Private Approve, Tasks, Moderation)
  // ============================================================================
  app.get('/api/community/groups', async (req: Request, res: Response): Promise<void> => {
    const userId = (await resolveAuthenticatedUserId(req)) || 'student_default';
    const db = loadDb();
    const onlyStudy = req.query.studyGroup === 'true';
    const groups = db.communities
      .filter((c) => !onlyStudy || Boolean(c.isStudyGroup))
      .map((c) => {
        const isMember = c.members.some((m) => m.studentId === userId);
        if (c.visibility === 'private' && !isMember) {
          return {
            ...c,
            members: [],
            tasks: [],
            resources: [],
            announcements: [],
            inviteCode: undefined,
          };
        }
        return c;
      });
    res.json({ success: true, groups });
  });

  app.post('/api/community/groups', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const b = req.body || {};
    if (!userId || !String(b.name || '').trim()) {
      res.status(400).json({ success: false, error: 'Community/Study Group name is required.' });
      return;
    }
    const db = loadDb();
    const group: CommunityGroup = {
      id: (b.isStudyGroup ? 'sg_' : 'comm_') + Date.now().toString(36),
      name: String(b.name).trim().slice(0, 80),
      description: String(b.description || 'Student learning and collaboration community.').trim().slice(0, 600),
      category: b.category || (b.isStudyGroup ? 'Study Group' : 'Academic'),
      coverImage:
        b.coverImage ||
        'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=800&auto=format&fit=crop&q=80',
      rules: Array.isArray(b.rules) && b.rules.length > 0 ? b.rules : ['Be respectful & academic-first'],
      requirePostApproval: Boolean(b.requirePostApproval),
      visibility: b.visibility === 'private' ? 'private' : 'public',
      pendingMemberIds: [],
      inviteCode: `kmp-${crypto.randomBytes(3).toString('hex')}`,
      inviteExpiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
      isStudyGroup: Boolean(b.isStudyGroup),
      subject: b.subject ? String(b.subject) : undefined,
      course: b.course ? String(b.course) : undefined,
      semester: b.semester ? String(b.semester) : undefined,
      goals: Array.isArray(b.goals) ? b.goals : [],
      tasks: [],
      resources: [],
      announcements: [],
      members: [{ studentId: userId, role: 'Owner', joinedAt: new Date().toISOString() }],
      trendingTags: [],
      createdAt: new Date().toISOString(),
      isDemoCommunity: false,
    };
    db.communities.unshift(group);
    saveDb(db);
    res.status(201).json({ success: true, group });
  });

  app.post('/api/community/groups/:id/join', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const db = loadDb();
    const group = db.communities.find((c) => c.id === req.params.id);
    if (!group || !userId) {
      res.status(404).json({ success: false, error: 'Community not found.' });
      return;
    }
    if (group.members.some((m) => m.studentId === userId)) {
      res.json({ success: true, status: 'member', group });
      return;
    }
    if (group.visibility === 'private') {
      const pending = group.pendingMemberIds || [];
      if (!pending.includes(userId)) pending.push(userId);
      group.pendingMemberIds = pending;
      saveDb(db);
      const owner = group.members.find((m) => m.role === 'Owner');
      if (owner) {
        dispatchNotification({
          userId: owner.studentId,
          title: `Join Request: ${group.name}`,
          description: `A scholar requested to join private group ${group.name}.`,
          category: 'Community',
          priority: 'Normal',
          linkRoute: 'Community',
          sourceModule: 'community',
        });
      }
      res.json({ success: true, status: 'pending', group });
      return;
    }
    group.members.push({ studentId: userId, role: 'Member', joinedAt: new Date().toISOString() });
    saveDb(db);
    res.json({ success: true, status: 'member', group });
  });

  app.post('/api/community/groups/:id/leave', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const db = loadDb();
    const group = db.communities.find((c) => c.id === req.params.id);
    if (!group || !userId) {
      res.status(404).json({ success: false, error: 'Community not found.' });
      return;
    }
    group.members = group.members.filter((m) => m.studentId !== userId);
    saveDb(db);
    res.json({ success: true, group });
  });

  app.post('/api/community/groups/:id/members/manage', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const { targetStudentId, action } = req.body || {};
    const db = loadDb();
    const group = db.communities.find((c) => c.id === req.params.id);
    if (!group) {
      res.status(404).json({ success: false, error: 'Community not found.' });
      return;
    }
    const actor = group.members.find((m) => m.studentId === userId);
    if (!actor || (actor.role !== 'Owner' && actor.role !== 'Moderator' && !communityAdminSessions.has(userId))) {
      res.status(403).json({ success: false, error: 'Only community Owners or Moderators can manage members.' });
      return;
    }
    if (action === 'approve' && targetStudentId) {
      group.pendingMemberIds = (group.pendingMemberIds || []).filter((id) => id !== targetStudentId);
      if (!group.members.some((m) => m.studentId === targetStudentId)) {
        group.members.push({ studentId: targetStudentId, role: 'Member', joinedAt: new Date().toISOString() });
      }
    } else if (action === 'remove' && targetStudentId) {
      group.members = group.members.filter((m) => m.studentId !== targetStudentId);
      group.pendingMemberIds = (group.pendingMemberIds || []).filter((id) => id !== targetStudentId);
    } else if (action === 'promote' && targetStudentId && actor.role === 'Owner') {
      const m = group.members.find((x) => x.studentId === targetStudentId);
      if (m) m.role = 'Moderator';
    }
    saveDb(db);
    res.json({ success: true, group });
  });

  app.post('/api/community/groups/:id/tasks', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const { title } = req.body || {};
    const db = loadDb();
    const group = db.communities.find((c) => c.id === req.params.id);
    if (!group || !title) {
      res.status(400).json({ success: false, error: 'Valid group and task title required.' });
      return;
    }
    if (!group.members.some((m) => m.studentId === userId)) {
      res.status(403).json({ success: false, error: 'Join the study group before adding tasks.' });
      return;
    }
    if (!group.tasks) group.tasks = [];
    group.tasks.unshift({
      id: `sgt_${Date.now()}`,
      title: String(title).trim(),
      assignedTo: userId,
      completed: false,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    res.status(201).json({ success: true, group });
  });

  app.patch('/api/community/groups/:id/tasks/:taskId', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const db = loadDb();
    const group = db.communities.find((c) => c.id === req.params.id);
    if (!group || !group.members.some((m) => m.studentId === userId)) {
      res.status(403).json({ success: false, error: 'Group membership required.' });
      return;
    }
    const task = group.tasks?.find((t) => t.id === req.params.taskId);
    if (!task) {
      res.status(404).json({ success: false, error: 'Task not found.' });
      return;
    }
    task.completed = typeof req.body?.completed === 'boolean' ? req.body.completed : !task.completed;
    saveDb(db);
    res.json({ success: true, group });
  });

  // ============================================================================
  // 9. SAFETY REPORTS & MODERATION / ADMIN CONTROLS
  // ============================================================================
  app.post('/api/community/report', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const { targetType, targetId, targetTitle, reason, details } = req.body || {};
    if (!userId || !targetId || !reason) {
      res.status(400).json({ success: false, error: 'targetId and reason required.' });
      return;
    }
    const db = loadDb();
    const report: SafetyReport = {
      id: `crep_${Date.now()}`,
      targetType: targetType || 'post',
      targetId: String(targetId),
      targetTitle: String(targetTitle || 'Reported Item'),
      reporterId: userId,
      reason,
      details: String(details || '').slice(0, 1000),
      status: 'Submitted',
      createdAt: new Date().toISOString(),
    };
    db.reports.unshift(report);
    saveDb(db);
    res.status(201).json({
      success: true,
      report: { ...report, reporterId: undefined },
    });
  });

  app.post('/api/community/admin/session', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    const { passkey, revert } = req.body || {};
    if (!userId) {
      res.status(400).json({ success: false, error: 'Authenticated userId required.' });
      return;
    }
    if (revert) {
      communityAdminSessions.delete(userId);
      res.json({ success: true, isAdmin: false });
      return;
    }
    if (String(passkey || '').trim().toUpperCase() !== COMMUNITY_ADMIN_PASSKEY) {
      res.status(403).json({ success: false, error: 'Invalid Community Administrator passkey.' });
      return;
    }
    communityAdminSessions.add(userId);
    res.json({ success: true, isAdmin: true });
  });

  app.get('/api/community/admin/moderation', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    if (!communityAdminSessions.has(userId)) {
      res.status(403).json({ success: false, error: '403 Forbidden: Moderator/Admin privileges required.' });
      return;
    }
    const db = loadDb();
    res.json({
      success: true,
      reports: db.reports,
      auditLogs: db.auditLogs || [],
      analytics: {
        totalPosts: db.posts.length,
        totalCommunities: db.communities.length,
        totalStudents: Object.keys(db.profilesByUser || {}).length,
        openReports: db.reports.filter((r) => r.status === 'Submitted' || r.status === 'Under Review').length,
      },
    });
  });

  app.post('/api/community/admin/moderation/action', async (req: Request, res: Response): Promise<void> => {
    const userId = await resolveAuthenticatedUserId(req);
    if (!communityAdminSessions.has(userId)) {
      res.status(403).json({ success: false, error: '403 Forbidden: Admin access required.' });
      return;
    }
    const { reportId, action, targetUserId, reason } = req.body || {};
    const db = loadDb();
    const rep = db.reports.find((r) => r.id === reportId);
    if (rep) {
      if (action === 'remove-content' && rep.targetType === 'post') {
        db.posts = db.posts.filter((p) => p.id !== rep.targetId);
        rep.status = 'Resolved';
      } else if (action === 'dismiss') {
        rep.status = 'Dismissed';
      } else {
        rep.status = 'Resolved';
      }
    }
    if (action === 'restrict-user' && targetUserId) {
      db.restrictedUsers![targetUserId] = {
        reason: String(reason || 'Community policy violation'),
        createdAt: new Date().toISOString(),
      };
    }
    appendAudit(db, userId, `MOD_${String(action).toUpperCase()}`, rep?.targetType || 'user', rep?.targetId || targetUserId || 'n/a', String(reason || action));
    saveDb(db);
    res.json({ success: true, reports: db.reports, auditLogs: db.auditLogs });
  });

  // Backwards-compatible legacy state sync (preserves existing web saves safely)
  app.post('/api/community/sync', async (req: Request, res: Response): Promise<void> => {
    try {
      const clientState = req.body;
      if (clientState && Array.isArray(clientState.posts)) {
        const db = loadDb();
        db.posts = clientState.posts;
        if (Array.isArray(clientState.communities)) db.communities = clientState.communities;
        if (Array.isArray(clientState.drafts)) db.drafts = clientState.drafts;
        if (Array.isArray(clientState.reports)) db.reports = clientState.reports;
        saveDb(db);
      }
      res.json({ success: true, message: 'Community synchronized.' });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/community/posts', async (req: Request, res: Response): Promise<void> => {
    const userId = (await resolveAuthenticatedUserId(req)) || 'student_default';
    const db = loadDb();
    const posts = filterVisiblePosts(db, userId);
    res.json({ success: true, count: posts.length, posts, data: posts });
  });

  app.get('/api/community/posts/:id', (req: Request, res: Response): void => {
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ success: false, error: 'Post not found.' });
      return;
    }
    res.json({ success: true, post, data: post });
  });

  app.get('/api/community/posts/:id/comments', (req: Request, res: Response): void => {
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ success: false, error: 'Post not found.' });
      return;
    }
    const comments = post.comments || [];
    res.json({ success: true, comments, answers: post.answers || [], totalComments: comments.length });
  });

  app.post('/api/community/posts/:id/comments', async (req: Request, res: Response): Promise<void> => {
    const userId = (await resolveAuthenticatedUserId(req)) || 'usr_live_student';
    const { authorName, authorAvatar, authorCourse, content, parentId } = req.body || {};
    if (!String(content || '').trim()) {
      res.status(400).json({ success: false, error: 'Comment content cannot be empty.' });
      return;
    }
    const db = loadDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ success: false, error: 'Post not found.' });
      return;
    }
    const newComment = {
      id: 'com_' + Date.now().toString(36) + '_' + crypto.randomBytes(2).toString('hex'),
      parentId: parentId ? String(parentId) : undefined,
      authorId: userId,
      authorName: String(authorName || db.profilesByUser?.[userId]?.name || 'Campus Scholar'),
      authorAvatar: authorAvatar || db.profilesByUser?.[userId]?.avatarUrl || '',
      authorCourse: String(authorCourse || db.profilesByUser?.[userId]?.course || 'Student'),
      content: String(content).trim().slice(0, 2000),
      createdAt: new Date().toISOString(),
      upvoterIds: [],
    };
    if (!post.comments) post.comments = [];
    post.comments.push(newComment);
    saveDb(db);
    res.status(201).json({ success: true, comment: newComment });
  });

  app.post('/api/community/reports', async (req: Request, res: Response): Promise<void> => {
    const userId = (await resolveAuthenticatedUserId(req)) || 'student_default';
    const { targetType, targetId, targetTitle, reason, details } = req.body || {};
    if (!targetId || !reason) {
      res.status(400).json({ success: false, error: 'targetId and reason are required.' });
      return;
    }
    const db = loadDb();
    const report: SafetyReport = {
      id: 'rep_' + Date.now().toString(36),
      targetType: targetType || 'post',
      targetId: String(targetId),
      targetTitle: String(targetTitle || 'Reported Item'),
      reporterId: userId,
      reason: String(reason) as SafetyReport['reason'],
      details: String(details || '').slice(0, 1000),
      status: 'Submitted',
      createdAt: new Date().toISOString(),
    };
    db.reports.unshift(report);
    saveDb(db);
    res.status(201).json({ success: true, report: { ...report, reporterId: undefined } });
  });
}
