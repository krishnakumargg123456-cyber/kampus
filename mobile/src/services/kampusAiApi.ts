import API_BASE_URL from '../config/api';

export interface AiCitation {
  id: string;
  title: string;
  url: string;
  domain: string;
  snippet?: string;
}

export interface AiAttachmentItem {
  id: string;
  fileName: string;
  kind: 'pdf' | 'docx' | 'pptx' | 'text' | 'image' | 'studyhub';
  mimeType: string;
  sizeBytes?: number;
  extractedText?: string;
  base64Data?: string;
}

export interface AiChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  provider?: 'gemini' | 'deepseek' | 'openai' | 'system';
  model?: string;
  fallbackUsed?: boolean;
  mode?: 'normal' | 'study';
  webSearch?: boolean;
  citations?: AiCitation[];
  attachments?: AiAttachmentItem[];
  tokensUsed?: number;
  createdAt: string;
}

export interface AiConversation {
  id: string;
  userId: string;
  title: string;
  mode: 'normal' | 'study';
  webSearchEnabled: boolean;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  lastMessageSnippet?: string;
}

export interface AiServiceStatus {
  success?: boolean;
  available?: boolean;
  provider?: string;
  model?: string;
  primaryProvider?: string;
  fallbackProvider?: string;
  fallbackEnabled?: boolean;
  providers?: {
    gemini?: { configured?: boolean; model?: string; models?: string[] };
    deepseek?: { configured?: boolean; model?: string; models?: string[] };
    openai?: { configured?: boolean; model?: string };
  };
  webSearchEnabled?: boolean;
  studyModeEnabled?: boolean;
  userQuota?: {
    requestsToday?: number;
    dailyLimit?: number;
    remaining?: number;
  };
  message?: string;
}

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

export const kampusAiApi = {
  async getStatus(token?: string | null, userId?: string | null): Promise<AiServiceStatus> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/ai/status`, {
        headers: getHeaders(token, userId),
      });
      return await res.json();
    } catch {
      return {
        success: false,
        available: false,
        primaryProvider: 'gemini',
        fallbackProvider: 'deepseek',
        fallbackEnabled: false,
        providers: {
          gemini: { configured: false, model: 'gemini-3.5-flash-lite' },
          deepseek: { configured: false, model: 'deepseek-chat' },
          openai: { configured: false, model: 'gpt-4o-mini' },
        },
        webSearchEnabled: true,
        studyModeEnabled: true,
        userQuota: { requestsToday: 0, dailyLimit: 100, remaining: 100 },
        message: 'Unable to connect to AI service.',
      };
    }
  },

  async getHistory(
    conversationId?: string,
    token?: string | null,
    userId?: string | null
  ): Promise<{
    conversations?: AiConversation[];
    conversation?: AiConversation;
    messages?: AiChatMessage[];
  }> {
    const queryStr = conversationId
      ? `?conversationId=${encodeURIComponent(conversationId)}`
      : '';
    const res = await fetch(`${API_BASE_URL}/api/ai/history${queryStr}`, {
      headers: getHeaders(token, userId),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Failed to load AI history.');
    }
    return json;
  },

  async getConversations(token?: string | null, userId?: string | null): Promise<AiConversation[]> {
    const res = await fetch(`${API_BASE_URL}/api/ai/conversations`, {
      headers: getHeaders(token, userId),
    });
    const json = await res.json();
    return json.conversations || [];
  },

  async createConversation(
    params: { title?: string; mode?: 'normal' | 'study'; webSearchEnabled?: boolean },
    token?: string | null,
    userId?: string | null
  ): Promise<AiConversation> {
    const res = await fetch(`${API_BASE_URL}/api/ai/conversations`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify(params),
    });
    const json = await res.json();
    return json.conversation;
  },

  async getConversation(
    conversationId: string,
    token?: string | null,
    userId?: string | null
  ): Promise<{ conversation: AiConversation; messages: AiChatMessage[] }> {
    const res = await fetch(`${API_BASE_URL}/api/ai/conversations/${conversationId}`, {
      headers: getHeaders(token, userId),
    });
    const json = await res.json();
    return {
      conversation: json.conversation,
      messages: json.messages || [],
    };
  },

  async updateConversation(
    conversationId: string,
    patch: { title?: string; mode?: 'normal' | 'study'; webSearchEnabled?: boolean },
    token?: string | null,
    userId?: string | null
  ): Promise<AiConversation> {
    const res = await fetch(`${API_BASE_URL}/api/ai/conversations/${conversationId}`, {
      method: 'PATCH',
      headers: getHeaders(token, userId),
      body: JSON.stringify(patch),
    });
    const json = await res.json();
    return json.conversation;
  },

  async deleteConversation(
    conversationId: string,
    token?: string | null,
    userId?: string | null
  ): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/ai/conversations/${conversationId}`, {
      method: 'DELETE',
      headers: getHeaders(token, userId),
    });
    const json = await res.json();
    return Boolean(json.success);
  },

  async sendMessage(
    params: {
      conversationId?: string;
      message: string;
      mode?: 'normal' | 'study';
      webSearch?: boolean;
      attachments?: AiAttachmentItem[];
      studentContext?: string;
    },
    token?: string | null,
    userId?: string | null,
    signal?: AbortSignal
  ): Promise<{
    reply: string;
    conversationId: string;
    provider: 'gemini' | 'deepseek' | 'openai';
    model: string;
    fallbackUsed: boolean;
    citations: AiCitation[];
    message: AiChatMessage;
  }> {
    const res = await fetch(`${API_BASE_URL}/api/ai/chat`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      signal,
      body: JSON.stringify(params),
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Failed to generate AI response.');
    }

    return json;
  },

  async sendMessageStream(
    params: {
      conversationId?: string;
      message: string;
      mode?: 'normal' | 'study';
      webSearch?: boolean;
      attachments?: AiAttachmentItem[];
      studentContext?: string;
    },
    token?: string | null,
    userId?: string | null,
    callbacks?: {
      signal?: AbortSignal;
      onStart?: (meta: { conversationId: string }) => void;
      onDelta?: (delta: string, accumulated: string) => void;
    }
  ): Promise<{
    reply: string;
    conversationId: string;
    provider: 'gemini' | 'deepseek' | 'openai';
    model: string;
    fallbackUsed: boolean;
    citations: AiCitation[];
    message: AiChatMessage;
  }> {
    const res = await fetch(`${API_BASE_URL}/api/ai/chat/stream`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      signal: callbacks?.signal,
      body: JSON.stringify(params),
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.message || 'Failed to start AI stream.');
    }

    if (!res.body || typeof res.body.getReader !== 'function') {
      return kampusAiApi.sendMessage(params, token, userId, callbacks?.signal);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let accumulated = '';
    let resolvedConvId = params.conversationId || '';
    let doneEvt: any = null;
    let citations: AiCitation[] = [];

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let sepIdx = buffer.indexOf('\n\n');
      while (sepIdx !== -1) {
        const block = buffer.slice(0, sepIdx).trim();
        buffer = buffer.slice(sepIdx + 2);
        sepIdx = buffer.indexOf('\n\n');

        if (!block) continue;
        for (const line of block.split(/\r?\n/)) {
          if (!line.startsWith('data:')) continue;
          const raw = line.slice(5).trim();
          if (!raw || raw === '[DONE]') continue;

          let evt: any;
          try {
            evt = JSON.parse(raw);
          } catch {
            continue;
          }

          if (evt.type === 'start' && evt.conversationId) {
            resolvedConvId = evt.conversationId;
            callbacks?.onStart?.({ conversationId: evt.conversationId });
          } else if (evt.type === 'delta' && typeof evt.delta === 'string') {
            accumulated += evt.delta;
            callbacks?.onDelta?.(evt.delta, accumulated);
          } else if (evt.type === 'citations' && Array.isArray(evt.citations)) {
            citations = evt.citations;
          } else if (evt.type === 'done') {
            doneEvt = evt;
          } else if (evt.type === 'error') {
            throw new Error(evt.message || 'Streaming AI response failed.');
          }
        }
      }
    }

    if (doneEvt?.message) {
      return {
        reply: doneEvt.content || accumulated,
        conversationId: doneEvt.conversationId || resolvedConvId,
        provider: doneEvt.provider || 'gemini',
        model: doneEvt.model || 'gemini-3.5-flash-lite',
        fallbackUsed: Boolean(doneEvt.fallbackUsed),
        citations: doneEvt.citations || citations,
        message: doneEvt.message,
      };
    }

    return {
      reply: accumulated,
      conversationId: resolvedConvId,
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      fallbackUsed: false,
      citations,
      message: {
        id: 'a_' + Date.now(),
        conversationId: resolvedConvId,
        role: 'assistant',
        content: accumulated,
        provider: 'gemini',
        model: 'gemini-3.5-flash-lite',
        citations,
        createdAt: new Date().toISOString(),
      },
    };
  },

  async extractDocument(
    fileBase64: string,
    fileName: string,
    mimeType?: string,
    token?: string | null,
    userId?: string | null
  ): Promise<AiAttachmentItem> {
    const res = await fetch(`${API_BASE_URL}/api/ai/extract-document`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ fileBase64, fileName, mimeType }),
    });

    const json = await res.json();
    if (!res.ok || !json.ok) {
      throw new Error(json.message || 'Document processing failed.');
    }

    return {
      id: 'att_' + Date.now(),
      fileName: json.fileName,
      kind: json.kind,
      mimeType: json.mimeType,
      extractedText: json.extractedText,
      base64Data: json.base64Data,
      sizeBytes: fileBase64.length,
    };
  },

  async submitFeedback(
    messageId: string,
    rating: 'up' | 'down',
    comment?: string,
    token?: string | null,
    userId?: string | null
  ): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/ai/feedback`, {
        method: 'POST',
        headers: getHeaders(token, userId),
        body: JSON.stringify({ messageId, rating, comment }),
      });
      const json = await res.json();
      return Boolean(json.success);
    } catch {
      return false;
    }
  },
};
