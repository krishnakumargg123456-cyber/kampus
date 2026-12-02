import AsyncStorage from '@react-native-async-storage/async-storage';
import API_BASE_URL from '../config/api';
import type {
  CommunityAttachment,
  CommunityCategory,
  CommunityGroup,
  CommunityPost,
  CommunityPostDraft,
  PostType,
  PublicStudentProfile,
  QuestionSubject,
  ReportReason,
  SafetyReport,
} from '../../../src/types/community';
import type { ChatConversation, ChatMessage, MessageRequest } from '../../../src/types/chat';

const COMMUNITY_CACHE_KEY = '@kampus_community_snapshot_v2';

export interface CommunityBootstrapResponse {
  isOfflineCache?: boolean;
  communities: CommunityGroup[];
  posts: CommunityPost[];
  drafts: CommunityPostDraft[];
  publicStudents: PublicStudentProfile[];
  followedStudentIds: string[];
  blockedStudentIds: string[];
  savedPostIds: string[];
  followedTopics: string[];
  recentSearches: string[];
  trendingTags: Array<{ tag: string; count: number }>;
  suggestions: Array<{ profile: PublicStudentProfile; score: number; reason: string }>;
  reports: SafetyReport[];
  isAdmin: boolean;
}

function getHeaders(token?: string | null, userId?: string | null): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) h['Authorization'] = `Bearer ${token}`;
  if (userId) h['x-user-id'] = userId;
  return h;
}

async function reqWithTimeout(url: string, opts: RequestInit = {}, ms = 9000): Promise<Response> {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(tid);
  }
}

export const communityApi = {
  async bootstrap(token?: string | null, userId?: string | null): Promise<CommunityBootstrapResponse> {
    try {
      const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
      const res = await reqWithTimeout(`${API_BASE_URL}/api/community/bootstrap${qs}`, {
        headers: getHeaders(token, userId),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const d = json.data || {};
      const payload: CommunityBootstrapResponse = {
        communities: d.communities || [],
        posts: d.posts || [],
        drafts: d.drafts || [],
        publicStudents: d.publicStudents || [],
        followedStudentIds: d.followedStudentIds || [],
        blockedStudentIds: d.blockedStudentIds || [],
        savedPostIds: d.savedPostIds || [],
        followedTopics: d.followedTopics || [],
        recentSearches: d.recentSearches || [],
        trendingTags: d.trendingTags || [],
        suggestions: d.suggestions || [],
        reports: d.reports || [],
        isAdmin: Boolean(d.isAdmin),
      };
      AsyncStorage.setItem(COMMUNITY_CACHE_KEY, JSON.stringify(payload)).catch(() => {});
      return payload;
    } catch (err) {
      const cached = await AsyncStorage.getItem(COMMUNITY_CACHE_KEY).catch(() => null);
      if (cached) {
        return { ...(JSON.parse(cached) as CommunityBootstrapResponse), isOfflineCache: true };
      }
      throw err;
    }
  },

  async fetchFeed(
    params: {
      tab?: string;
      category?: string;
      subject?: string;
      q?: string;
      sort?: string;
      page?: number;
      limit?: number;
    },
    token?: string | null,
    userId?: string | null
  ): Promise<{ posts: CommunityPost[]; total: number; page: number; totalPages: number }> {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.append(k, String(v));
    });
    if (userId) qs.append('userId', userId);
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/feed?${qs.toString()}`, {
      headers: getHeaders(token, userId),
    });
    if (!res.ok) throw new Error(`Feed load failed (${res.status})`);
    return res.json();
  },

  async searchUniversal(
    q: string,
    token?: string | null,
    userId?: string | null
  ): Promise<{
    posts: CommunityPost[];
    communities: CommunityGroup[];
    students: PublicStudentProfile[];
    trendingTags: Array<{ tag: string; count: number }>;
  }> {
    const res = await reqWithTimeout(
      `${API_BASE_URL}/api/community/search?q=${encodeURIComponent(q)}&userId=${encodeURIComponent(userId || '')}`,
      { headers: getHeaders(token, userId) }
    );
    if (!res.ok) throw new Error('Search unavailable');
    return res.json();
  },

  async uploadMedia(
    payload: { fileName: string; mimeType: string; base64Data: string },
    token?: string | null,
    userId?: string | null
  ): Promise<CommunityAttachment> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/upload-media`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...payload }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Media upload failed');
    return json.media;
  },

  async createPost(
    payload: {
      communityId?: string;
      authorName?: string;
      authorAvatar?: string;
      authorCourse?: string;
      authorCollege?: string;
      authorSemester?: string;
      type: PostType;
      title: string;
      content: string;
      subject?: QuestionSubject;
      tags?: string[];
      linkUrl?: string;
      codeSnippet?: { language: string; code: string };
      attachment?: CommunityAttachment;
      hasPoll?: boolean;
      pollQuestion?: string;
      pollOptions?: string[];
      projectDetails?: any;
      eventDetails?: any;
    },
    token?: string | null,
    userId?: string | null
  ): Promise<CommunityPost> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/post`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, authorId: userId, ...payload }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Could not publish post.');
    return json.post || json.data;
  },

  async updatePost(
    postId: string,
    updates: Partial<CommunityPost>,
    token?: string | null,
    userId?: string | null
  ): Promise<CommunityPost> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/post/${postId}`, {
      method: 'PATCH',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...updates }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Could not edit post.');
    return json.post;
  },

  async deletePost(postId: string, token?: string | null, userId?: string | null): Promise<void> {
    const res = await reqWithTimeout(
      `${API_BASE_URL}/api/community/post/${postId}?userId=${encodeURIComponent(userId || '')}`,
      { method: 'DELETE', headers: getHeaders(token, userId) }
    );
    if (!res.ok) throw new Error('Delete failed');
  },

  async reactPost(
    postId: string,
    reaction: 'like' | 'celebrate' | 'insightful' = 'like',
    token?: string | null,
    userId?: string | null
  ): Promise<{ upvoterIds: string[]; reactionMap: Record<string, string[]>; isUpvoted: boolean }> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/post/${postId}/react`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, reaction }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Reaction failed');
    return json;
  },

  async toggleSavePost(
    postId: string,
    token?: string | null,
    userId?: string | null
  ): Promise<{ savedPostIds: string[]; isSaved: boolean }> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/post/${postId}/save`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Bookmark failed');
    return json;
  },

  async votePoll(
    postId: string,
    optionId: string,
    token?: string | null,
    userId?: string | null
  ) {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/post/${postId}/poll-vote`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, optionId }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Poll vote failed');
    return json.poll;
  },

  async saveDraft(
    draft: Partial<CommunityPostDraft>,
    token?: string | null,
    userId?: string | null
  ): Promise<CommunityPostDraft> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/drafts`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...draft }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Could not save draft');
    return json.draft;
  },

  async addComment(
    postId: string,
    content: string,
    meta: { authorName?: string; authorAvatar?: string; authorCourse?: string; parentId?: string },
    token?: string | null,
    userId?: string | null
  ) {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/post/${postId}/comment`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, authorId: userId, content, ...meta }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Comment failed');
    return json.comment;
  },

  async deleteComment(
    postId: string,
    commentId: string,
    token?: string | null,
    userId?: string | null
  ) {
    await reqWithTimeout(
      `${API_BASE_URL}/api/community/post/${postId}/comment/${commentId}?userId=${encodeURIComponent(userId || '')}`,
      { method: 'DELETE', headers: getHeaders(token, userId) }
    );
  },

  async addAnswer(
    postId: string,
    content: string,
    meta: { authorName?: string; authorAvatar?: string; authorCourse?: string },
    token?: string | null,
    userId?: string | null
  ) {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/post/${postId}/answer`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, authorId: userId, content, ...meta }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Answer submission failed');
    return json.answer;
  },

  async voteAnswer(
    postId: string,
    answerId: string,
    token?: string | null,
    userId?: string | null
  ) {
    const res = await reqWithTimeout(
      `${API_BASE_URL}/api/community/post/${postId}/answer/${answerId}/vote`,
      {
        method: 'POST',
        headers: getHeaders(token, userId),
        body: JSON.stringify({ userId }),
      }
    );
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Vote failed');
    return json.answer;
  },

  async acceptAnswer(
    postId: string,
    answerId: string,
    token?: string | null,
    userId?: string | null
  ): Promise<CommunityPost> {
    const res = await reqWithTimeout(
      `${API_BASE_URL}/api/community/post/${postId}/answer/${answerId}/accept`,
      {
        method: 'POST',
        headers: getHeaders(token, userId),
        body: JSON.stringify({ userId }),
      }
    );
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Could not accept answer');
    return json.post;
  },

  async requestCollaboration(
    postId: string,
    userName: string,
    message: string,
    token?: string | null,
    userId?: string | null
  ) {
    const res = await reqWithTimeout(
      `${API_BASE_URL}/api/community/projects/${postId}/request-collab`,
      {
        method: 'POST',
        headers: getHeaders(token, userId),
        body: JSON.stringify({ userId, userName, message }),
      }
    );
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Collaboration request failed');
    return json.projectDetails;
  },

  async respondCollaboration(
    postId: string,
    reqUserId: string,
    status: 'Accepted' | 'Rejected',
    token?: string | null,
    userId?: string | null
  ) {
    const res = await reqWithTimeout(
      `${API_BASE_URL}/api/community/projects/${postId}/collab/${reqUserId}`,
      {
        method: 'PATCH',
        headers: getHeaders(token, userId),
        body: JSON.stringify({ userId, status }),
      }
    );
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Failed to respond');
    return json.projectDetails;
  },

  async toggleEventRegistration(
    postId: string,
    isRegistered: boolean,
    token?: string | null,
    userId?: string | null
  ) {
    const action = isRegistered ? 'cancel' : 'register';
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/events/${postId}/${action}`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Event action failed');
    return json.eventDetails;
  },

  async updateProfile(
    profile: Partial<PublicStudentProfile>,
    token?: string | null,
    userId?: string | null
  ): Promise<PublicStudentProfile> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/profile`, {
      method: 'PUT',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...profile }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Profile update failed');
    return json.profile;
  },

  async toggleFollow(
    targetUserId: string,
    token?: string | null,
    userId?: string | null
  ): Promise<{ status: string; followedStudentIds: string[] }> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/follow`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, targetUserId }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Follow action failed');
    return json;
  },

  async respondFollowRequest(
    requesterId: string,
    action: 'accept' | 'reject',
    token?: string | null,
    userId?: string | null
  ): Promise<PublicStudentProfile> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/follow-request/respond`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, requesterId, action }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Request response failed');
    return json.profile;
  },

  async toggleBlockUser(
    targetUserId: string,
    token?: string | null,
    userId?: string | null
  ): Promise<{ blockedStudentIds: string[]; isBlocked: boolean }> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/block`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, targetUserId }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Block failed');
    return json;
  },

  async createGroup(
    payload: {
      name: string;
      description: string;
      category: CommunityCategory;
      visibility?: 'public' | 'private';
      isStudyGroup?: boolean;
      subject?: string;
      course?: string;
      semester?: string;
      goals?: string[];
    },
    token?: string | null,
    userId?: string | null
  ): Promise<CommunityGroup> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/groups`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...payload }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Group creation failed');
    return json.group;
  },

  async joinOrLeaveGroup(
    groupId: string,
    isMember: boolean,
    token?: string | null,
    userId?: string | null
  ): Promise<{ group: CommunityGroup; status?: string }> {
    const action = isMember ? 'leave' : 'join';
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/groups/${groupId}/${action}`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Group action failed');
    return json;
  },

  async addStudyTask(
    groupId: string,
    title: string,
    token?: string | null,
    userId?: string | null
  ): Promise<CommunityGroup> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/groups/${groupId}/tasks`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, title }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Failed to add task');
    return json.group;
  },

  async toggleStudyTask(
    groupId: string,
    taskId: string,
    completed: boolean,
    token?: string | null,
    userId?: string | null
  ): Promise<CommunityGroup> {
    const res = await reqWithTimeout(
      `${API_BASE_URL}/api/community/groups/${groupId}/tasks/${taskId}`,
      {
        method: 'PATCH',
        headers: getHeaders(token, userId),
        body: JSON.stringify({ userId, completed }),
      }
    );
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Failed to toggle task');
    return json.group;
  },

  async submitReport(
    payload: {
      targetType: SafetyReport['targetType'];
      targetId: string;
      targetTitle: string;
      reason: ReportReason;
      details?: string;
    },
    token?: string | null,
    userId?: string | null
  ): Promise<void> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/report`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...payload }),
    });
    if (!res.ok) throw new Error('Could not file report.');
  },

  async setFeedPreference(
    payload: { action: 'hide' | 'follow-topic' | 'unfollow-topic' | 'reset'; postId?: string; topic?: string },
    token?: string | null,
    userId?: string | null
  ) {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/feed/preference`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...payload }),
    });
    return res.json();
  },

  // --- Reuse Existing Chat Backend for Direct Messaging ---
  async getMessagingBootstrap(token?: string | null, userId?: string | null): Promise<{
    conversations: ChatConversation[];
    requests: MessageRequest[];
  }> {
    try {
      const res = await reqWithTimeout(
        `${API_BASE_URL}/api/chat/bootstrap?userId=${encodeURIComponent(userId || '')}`,
        { headers: getHeaders(token, userId) }
      );
      if (!res.ok) return { conversations: [], requests: [] };
      const json = await res.json();
      return {
        conversations: json.conversations || [],
        requests: json.requests || [],
      };
    } catch {
      return { conversations: [], requests: [] };
    }
  },

  async openDirectConversation(
    targetUserId: string,
    token?: string | null,
    userId?: string | null
  ): Promise<ChatConversation> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/chat/conversations/direct`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, targetUserId }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || json.error || 'Could not start conversation');
    return json.conversation;
  },

  async getMessages(
    conversationId: string,
    token?: string | null,
    userId?: string | null
  ): Promise<ChatMessage[]> {
    const res = await reqWithTimeout(
      `${API_BASE_URL}/api/chat/conversations/${conversationId}/messages?userId=${encodeURIComponent(userId || '')}`,
      { headers: getHeaders(token, userId) }
    );
    if (!res.ok) return [];
    const json = await res.json();
    return json.messages || [];
  },

  async sendDirectMessage(
    conversationId: string,
    content: string,
    senderName: string,
    token?: string | null,
    userId?: string | null
  ): Promise<ChatMessage> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/chat/messages`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({
        userId,
        senderId: userId,
        senderName,
        conversationId,
        text: content,
        content,
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || json.error || 'Message failed');
    return json.message;
  },

  async setAdminSession(
    passkey: string | undefined,
    revert: boolean,
    token?: string | null,
    userId?: string | null
  ): Promise<{ isAdmin: boolean }> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/admin/session`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, passkey, revert }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Admin authentication failed');
    return { isAdmin: Boolean(json.isAdmin) };
  },

  async getModerationQueue(token?: string | null, userId?: string | null): Promise<{
    reports: SafetyReport[];
    auditLogs: Array<{ id: string; actorId: string; action: string; targetType: string; targetId: string; details: string; createdAt: string }>;
    analytics: { totalPosts: number; totalCommunities: number; totalStudents: number; openReports: number };
  }> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/admin/moderation`, {
      headers: getHeaders(token, userId),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Could not load moderation queue');
    return {
      reports: json.reports || [],
      auditLogs: json.auditLogs || [],
      analytics: json.analytics || { totalPosts: 0, totalCommunities: 0, totalStudents: 0, openReports: 0 },
    };
  },

  async runModerationAction(
    payload: { reportId?: string; action: 'remove-content' | 'dismiss' | 'restrict-user'; targetUserId?: string; reason?: string },
    token?: string | null,
    userId?: string | null
  ): Promise<{ reports: SafetyReport[]; auditLogs: any[] }> {
    const res = await reqWithTimeout(`${API_BASE_URL}/api/community/admin/moderation/action`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, ...payload }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Moderation action failed');
    return { reports: json.reports || [], auditLogs: json.auditLogs || [] };
  },
};
