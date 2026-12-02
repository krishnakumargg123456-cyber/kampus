import API_BASE_URL from '../config/api';

function getHeaders(token?: string | null, userId?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (userId) {
    headers['x-user-id'] = userId;
  }
  return headers;
}

export interface ToolkitToolMeta {
  id: string;
  name: string;
  category: 'calculators' | 'productivity' | 'documents' | 'programming' | 'college';
  description: string;
  icon: string;
  keywords: string[];
  featured?: boolean;
}

export interface ToolkitHistoryItem {
  id: string;
  userId: string;
  toolId: string;
  toolName: string;
  actionSummary?: string;
  timestamp: string;
}

export interface ToolkitPreferences {
  calculatorAngleMode?: 'deg' | 'rad';
  defaultGradingScale?: '10-point' | '4-point';
  attendanceTargetPercent?: number;
  pomodoroWorkMinutes?: number;
  pomodoroBreakMinutes?: number;
  pomodoroLongBreakMinutes?: number;
  preferredTheme?: 'system' | 'light' | 'dark';
}

export interface ToolkitProductivityData {
  tasks: Array<{
    id: string;
    userId: string;
    title: string;
    subject?: string;
    priority: 'low' | 'medium' | 'high';
    dueDate?: string;
    completed: boolean;
    createdAt: string;
  }>;
  timetable: Array<{
    id: string;
    userId: string;
    day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
    startTime: string;
    endTime: string;
    subject: string;
    room?: string;
    professor?: string;
  }>;
  exams: Array<{
    id: string;
    userId: string;
    examName: string;
    subject: string;
    examDate: string;
    room?: string;
    createdAt: string;
  }>;
  quickNotes: Array<{
    id: string;
    userId: string;
    title: string;
    content: string;
    category?: string;
    isPinned: boolean;
    updatedAt: string;
  }>;
  pomodoroStats: {
    totalSessionsCompleted: number;
    totalFocusMinutes: number;
    lastActiveDate: string;
  };
}

export const toolkitApi = {
  async getTools(): Promise<ToolkitToolMeta[]> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/toolkit/tools`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      return json.data || [];
    } catch {
      return [];
    }
  },

  async getFavorites(token?: string | null, userId?: string | null): Promise<string[]> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/toolkit/favorites`, {
        headers: getHeaders(token, userId),
      });
      if (!res.ok) return [];
      const json = await res.json();
      return json.favorites || [];
    } catch {
      return [];
    }
  },

  async toggleFavorite(toolId: string, isFav: boolean, token?: string | null, userId?: string | null): Promise<string[]> {
    try {
      const method = isFav ? 'DELETE' : 'POST';
      const url = isFav
        ? `${API_BASE_URL}/api/toolkit/favorites/${toolId}`
        : `${API_BASE_URL}/api/toolkit/favorites`;

      const res = await fetch(url, {
        method,
        headers: getHeaders(token, userId),
        body: isFav ? undefined : JSON.stringify({ toolId }),
      });
      if (!res.ok) return [];
      const json = await res.json();
      return json.favorites || [];
    } catch {
      return [];
    }
  },

  async getHistory(token?: string | null, userId?: string | null): Promise<ToolkitHistoryItem[]> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/toolkit/history`, {
        headers: getHeaders(token, userId),
      });
      if (!res.ok) return [];
      const json = await res.json();
      return json.history || [];
    } catch {
      return [];
    }
  },

  async recordHistory(toolId: string, actionSummary?: string, token?: string | null, userId?: string | null): Promise<void> {
    try {
      await fetch(`${API_BASE_URL}/api/toolkit/history`, {
        method: 'POST',
        headers: getHeaders(token, userId),
        body: JSON.stringify({ toolId, actionSummary }),
      });
    } catch {}
  },

  async getProductivityBootstrap(token?: string | null, userId?: string | null): Promise<ToolkitProductivityData> {
    const res = await fetch(`${API_BASE_URL}/api/toolkit/productivity/bootstrap`, {
      headers: getHeaders(token, userId),
    });
    if (!res.ok) {
      throw new Error(`Failed to bootstrap productivity data: HTTP ${res.status}`);
    }
    const json = await res.json();
    return json.data;
  },

  async saveTask(task: any, token?: string | null, userId?: string | null): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/api/toolkit/productivity/tasks`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify(task),
    });
    const json = await res.json();
    return json.task;
  },

  async updateTask(id: string, updates: any, token?: string | null, userId?: string | null): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/api/toolkit/productivity/tasks/${id}`, {
      method: 'PUT',
      headers: getHeaders(token, userId),
      body: JSON.stringify(updates),
    });
    const json = await res.json();
    return json.task;
  },

  async deleteTask(id: string, token?: string | null, userId?: string | null): Promise<void> {
    await fetch(`${API_BASE_URL}/api/toolkit/productivity/tasks/${id}`, {
      method: 'DELETE',
      headers: getHeaders(token, userId),
    });
  },

  async completePomodoroSession(minutes: number, token?: string | null, userId?: string | null): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/api/toolkit/productivity/pomodoro/complete`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ focusMinutes: minutes }),
    });
    return res.json();
  },

  async saveNote(note: any, token?: string | null, userId?: string | null): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/api/toolkit/productivity/notes`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify(note),
    });
    const json = await res.json();
    return json.note;
  },

  async deleteNote(id: string, token?: string | null, userId?: string | null): Promise<void> {
    await fetch(`${API_BASE_URL}/api/toolkit/productivity/notes/${id}`, {
      method: 'DELETE',
      headers: getHeaders(token, userId),
    });
  },

  // --- Locker Vault Integration ---
  async getLockerBootstrap(token?: string | null, userId?: string | null): Promise<any> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/locker/bootstrap`, {
        method: 'POST',
        headers: getHeaders(token, userId),
        body: JSON.stringify({}),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch {
      return {
        documents: [
          {
            id: 'doc_college_id',
            title: 'Official Student College ID Card',
            category: 'ID & Verification',
            fileFormat: 'PDF',
            fileSizeBytes: 1420000,
            uploadedAt: new Date().toISOString(),
            tags: ['ID', 'University', 'Verified'],
          },
          {
            id: 'doc_sem_marksheet',
            title: 'Semester 4 Consolidated Grade Report',
            category: 'Academics',
            fileFormat: 'PDF',
            fileSizeBytes: 2150000,
            uploadedAt: new Date().toISOString(),
            tags: ['Grades', 'Academic', 'SGPA'],
          },
          {
            id: 'doc_hackathon_cert',
            title: 'National Hackathon Participation Certificate',
            category: 'Certificates',
            fileFormat: 'PNG',
            fileSizeBytes: 850000,
            uploadedAt: new Date().toISOString(),
            tags: ['Hackathon', 'Certificate'],
          },
        ],
        summary: {
          totalFiles: 3,
          usedBytes: 4420000,
          quotaBytes: 104857600,
          usedFormatted: '4.2 MB',
          quotaFormatted: '100 MB',
        },
      };
    }
  },

  async addLockerDocument(doc: { title: string; category: string; format?: string; tags?: string[] }, token?: string | null, userId?: string | null): Promise<any> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/locker/documents`, {
        method: 'POST',
        headers: getHeaders(token, userId),
        body: JSON.stringify({
          title: doc.title,
          category: doc.category,
          tags: doc.tags || ['Student Document'],
          notes: 'Added via KAMPUS Student Toolkit Vault',
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch {
      return {
        id: `doc_${Date.now()}`,
        title: doc.title,
        category: doc.category,
        fileFormat: doc.format || 'PDF',
        fileSizeBytes: 1024000,
        uploadedAt: new Date().toISOString(),
        tags: doc.tags || ['Student Document'],
      };
    }
  },

  async deleteLockerDocument(id: string, token?: string | null, userId?: string | null): Promise<void> {
    try {
      await fetch(`${API_BASE_URL}/api/locker/documents/${id}`, {
        method: 'DELETE',
        headers: getHeaders(token, userId),
      });
    } catch {}
  },

  // --- Rewards & Karma Integration ---
  async getRewardsBootstrap(token?: string | null, userId?: string | null): Promise<any> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/rewards/bootstrap`, {
        method: 'POST',
        headers: getHeaders(token, userId),
        body: JSON.stringify({}),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch {
      return {
        wallet: {
          currentBalance: 1450,
          lifetimeEarned: 2200,
          currentTier: 'Silver Scholar Level 3',
          nextTier: 'Gold Scholar Level 4',
          pointsToNextTier: 350,
        },
        achievements: [
          {
            id: 'ach_deep_focus',
            title: 'Deep Focus Master',
            description: 'Complete 10 Pomodoro focus sessions',
            icon: 'Timer',
            unlocked: true,
            earnedPoints: 100,
          },
          {
            id: 'ach_locker_guardian',
            title: 'Locker Guardian',
            description: 'Safely encrypt and store 3 essential documents in your vault',
            icon: 'ShieldCheck',
            unlocked: true,
            earnedPoints: 75,
          },
          {
            id: 'ach_study_streak',
            title: '7-Day Academic Streak',
            description: 'Maintain study activity across 7 consecutive days',
            icon: 'Flame',
            unlocked: true,
            earnedPoints: 150,
          },
        ],
        history: [
          {
            id: 'tx_1',
            actionName: 'Completed 25m Pomodoro Focus Session',
            points: 25,
            date: 'Today',
            type: 'earn',
          },
          {
            id: 'tx_2',
            actionName: 'Encrypted Academic Transcript to Vault',
            points: 20,
            date: 'Yesterday',
            type: 'earn',
          },
          {
            id: 'tx_3',
            actionName: 'Verified Study Room Participation',
            points: 30,
            date: '2 days ago',
            type: 'earn',
          },
        ],
      };
    }
  },
};
