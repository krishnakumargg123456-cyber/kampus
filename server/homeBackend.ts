import type { Express, Request, Response } from 'express';
import { getRegisteredModule } from '../database/moduleStorage.ts';
import { extractAuthenticatedUserId } from './middleware/auth.ts';

function readModuleState<T = any>(key: string): T | null {
  try {
    const mod = getRegisteredModule(key);
    return mod ? (mod.get() as T) : null;
  } catch {
    return null;
  }
}

function buildStudentHomeSummary(userId: string) {
  const accountDb = readModuleState<any>('account') || {};
  const studyDb = readModuleState<any>('studyhub') || {};
  const notifsDb = readModuleState<any>('notifications') || {};
  const campusLifeDb = readModuleState<any>('campus_life') || {};
  const toolkitDb = readModuleState<any>('toolkit') || {};
  const rewardsDb = readModuleState<any>('rewards') || {};
  const communityDb = readModuleState<any>('community') || {};

  // Resolve profile including Clerk ID mapping
  let profile = accountDb.profiles?.[userId] || null;
  if (!profile && accountDb.profiles) {
    profile =
      Object.values<any>(accountDb.profiles).find((p) => p?.clerkId === userId) || null;
  }

  const candidateIds = new Set(
    [userId, profile?.userId, profile?.clerkId].filter((v): v is string => Boolean(v))
  );
  const belongs = (id?: string) => Boolean(id && candidateIds.has(id));

  const notes = (studyDb.notes || []).filter((n: any) => belongs(n.userId));
  const materials = (studyDb.materials || []).filter(
    (m: any) => belongs(m.userId) || m.isPublic !== false
  );
  const assignments = (studyDb.assignments || []).filter((a: any) => belongs(a.userId));
  const pendingAssignments = assignments.filter((a: any) => a.status !== 'Completed');
  const todayISO = new Date().toISOString().slice(0, 10);
  const todaySessions = (studyDb.plannerSessions || []).filter(
    (s: any) => belongs(s.userId) && s.date === todayISO
  );

  const unreadNotifications = (notifsDb.notifications || []).filter(
    (n: any) => belongs(n.userId) && !n.read && !n.deleted
  ).length;

  const events = Array.isArray(campusLifeDb.events) ? campusLifeDb.events : [];
  const announcements = Array.isArray(campusLifeDb.announcements) ? campusLifeDb.announcements : [];

  const tasks = (toolkitDb.tasks || []).filter((t: any) => belongs(t.userId));
  const completedTasks = tasks.filter((t: any) => t.completed).length;
  const pomodoroStats = toolkitDb.pomodoroByUser?.[userId] ||
    (profile?.userId ? toolkitDb.pomodoroByUser?.[profile.userId] : null) || {
      totalSessionsCompleted: 0,
      totalFocusMinutes: 0,
    };

  const wallet =
    rewardsDb.walletsByUser?.[userId] ||
    (profile?.userId ? rewardsDb.walletsByUser?.[profile.userId] : null) || {
      currentBalance: 0,
      lifetimeEarned: 0,
      currentTier: 'Bronze Starter',
    };

  const recentActivity: Array<{
    id: string;
    module: string;
    title: string;
    subtitle: string;
    timestamp: string;
  }> = [];

  for (const note of notes.slice(0, 3)) {
    recentActivity.push({
      id: `home_note_${note.id}`,
      module: 'Study Hub',
      title: note.title || 'Study Note',
      subtitle: note.subject || 'Personal Note',
      timestamp: note.updatedAt || note.createdAt || '',
    });
  }
  for (const a of pendingAssignments.slice(0, 3)) {
    recentActivity.push({
      id: `home_asgn_${a.id}`,
      module: 'Assignments',
      title: a.title || 'Assignment',
      subtitle: `Due ${a.dueDate || 'Soon'} • ${a.status}`,
      timestamp: a.updatedAt || a.createdAt || '',
    });
  }
  const myPosts = (communityDb.posts || []).filter((p: any) => belongs(p.authorId));
  for (const p of myPosts.slice(0, 3)) {
    recentActivity.push({
      id: `home_post_${p.id}`,
      module: 'Community',
      title: p.title || 'Discussion',
      subtitle: p.category || 'Campus Discussion',
      timestamp: p.createdAt || '',
    });
  }
  recentActivity.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));

  return {
    student: profile
      ? {
          userId: profile.userId,
          fullName: profile.fullName,
          college: profile.college,
          course: profile.course,
          semester: profile.semester,
          avatarUrl: profile.avatarUrl,
          isVerified: Boolean(profile.isVerified),
        }
      : null,
    summary: {
      unreadNotifications,
      notesCount: notes.length,
      materialsCount: materials.length,
      pendingAssignmentsCount: pendingAssignments.length,
      todaySessionsCount: todaySessions.length,
      upcomingCount: pendingAssignments.length + todaySessions.length,
      completedTasksCount: completedTasks,
      focusSessionsCount: Number(pomodoroStats.totalSessionsCompleted) || 0,
      karmaCoins: Number(wallet.currentBalance) || 0,
      rewardTier: wallet.currentTier || 'Bronze Starter',
    },
    events: events.slice(0, 6),
    announcements: announcements.slice(0, 5),
    recentActivity: recentActivity.slice(0, 8),
  };
}

export function registerHomeBackend(app: Express): void {
  app.get('/api/home/dashboard', (req: Request, res: Response) => {
    const userId = extractAuthenticatedUserId(req, 'student_default');
    const data = buildStudentHomeSummary(userId);
    return res.json({
      success: true,
      ...data,
      data: {
        student: data.student,
        unreadNotifications: data.summary.unreadNotifications,
        upcomingEvents: data.events,
        announcements: data.announcements,
        recentActivity: data.recentActivity,
        snapshot: {
          notesCount: data.summary.notesCount,
          materialsCount: data.summary.materialsCount,
          pendingTasksCount: data.summary.pendingAssignmentsCount,
          focusSessions: data.summary.focusSessionsCount,
          karmaCoins: data.summary.karmaCoins,
          rewardTier: data.summary.rewardTier,
        },
      },
    });
  });

  app.get('/api/home/summary', (req: Request, res: Response) => {
    const userId = extractAuthenticatedUserId(req, 'student_default');
    const data = buildStudentHomeSummary(userId);
    return res.json({
      success: true,
      student: data.student,
      summary: data.summary,
    });
  });

  app.get('/api/home/recent-activity', (req: Request, res: Response) => {
    const userId = extractAuthenticatedUserId(req, 'student_default');
    const data = buildStudentHomeSummary(userId);
    return res.json({
      success: true,
      activity: data.recentActivity,
    });
  });
}
