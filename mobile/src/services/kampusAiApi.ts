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

export type MobileAiProviderId = 'gemini' | 'deepseek' | 'groq' | 'openai';

export interface AiChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  provider?: MobileAiProviderId | 'system';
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
  configuredCount?: number;
  operationalCount?: number;
  providers?: {
    gemini?: { configured?: boolean; operational?: boolean; status?: string; model?: string; models?: string[] };
    deepseek?: { configured?: boolean; operational?: boolean; status?: string; model?: string; models?: string[] };
    groq?: { configured?: boolean; operational?: boolean; status?: string; model?: string; models?: string[] };
    openai?: { configured?: boolean; operational?: boolean; status?: string; model?: string };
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
    provider: MobileAiProviderId;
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
      throw new Error(json.message || 'KAMPUS AI is temporarily unavailable. Please try again shortly.');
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
      onStatus?: (status: { stage: string; provider?: string; message: string }) => void;
      onDelta?: (delta: string, accumulated: string) => void;
    }
  ): Promise<{
    reply: string;
    conversationId: string;
    provider: MobileAiProviderId;
    model: string;
    fallbackUsed: boolean;
    citations: AiCitation[];
    message: AiChatMessage;
  }> {
    let accumulated = '';
    let resolvedConvId = params.conversationId || '';
    let doneEvt: any = null;
    let citations: AiCitation[] = [];
    let sseRemainder = '';

    const processSseChunk = (chunkText: string) => {
      sseRemainder += chunkText;
      let sepIdx = sseRemainder.indexOf('\n\n');
      while (sepIdx !== -1) {
        const block = sseRemainder.slice(0, sepIdx).trim();
        sseRemainder = sseRemainder.slice(sepIdx + 2);
        sepIdx = sseRemainder.indexOf('\n\n');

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
          } else if (evt.type === 'status' && typeof evt.message === 'string') {
            callbacks?.onStatus?.({
              stage: String(evt.stage || 'connecting'),
              provider: evt.provider ? String(evt.provider) : undefined,
              message: evt.message,
            });
          } else if (evt.type === 'delta' && typeof evt.delta === 'string') {
            accumulated += evt.delta;
            callbacks?.onDelta?.(evt.delta, accumulated);
          } else if (evt.type === 'citations' && Array.isArray(evt.citations)) {
            citations = evt.citations;
          } else if (evt.type === 'done') {
            doneEvt = evt;
          } else if (evt.type === 'error') {
            throw new Error(evt.message || 'KAMPUS AI is temporarily unavailable. Please try again shortly.');
          }
        }
      }
    };

    const finalizeResult = () => {
      if (doneEvt?.message) {
        return {
          reply: doneEvt.content || accumulated,
          conversationId: doneEvt.conversationId || resolvedConvId,
          provider: (doneEvt.provider || 'gemini') as MobileAiProviderId,
          model: doneEvt.model || 'gemini-3.5-flash-lite',
          fallbackUsed: Boolean(doneEvt.fallbackUsed),
          citations: doneEvt.citations || citations,
          message: doneEvt.message,
        };
      }
      if (!accumulated.trim()) {
        throw new Error('KAMPUS AI is temporarily unavailable. Please try again shortly.');
      }
      return {
        reply: accumulated,
        conversationId: resolvedConvId,
        provider: 'gemini' as MobileAiProviderId,
        model: 'gemini-3.5-flash-lite',
        fallbackUsed: false,
        citations,
        message: {
          id: 'a_' + Date.now(),
          conversationId: resolvedConvId,
          role: 'assistant' as const,
          content: accumulated,
          provider: 'gemini' as MobileAiProviderId,
          model: 'gemini-3.5-flash-lite',
          citations,
          createdAt: new Date().toISOString(),
        },
      };
    };

    // In React Native Android/iOS, XMLHttpRequest onprogress delivers genuine progressive SSE chunks
    if (typeof XMLHttpRequest !== 'undefined') {
      return await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        let processedLength = 0;
        let settled = false;

        const onAbort = () => {
          if (!settled) {
            settled = true;
            try {
              xhr.abort();
            } catch {
              // ignore
            }
            const abortErr: any = new Error('Generation stopped.');
            abortErr.name = 'AbortError';
            reject(abortErr);
          }
        };

        if (callbacks?.signal?.aborted) {
          onAbort();
          return;
        }
        callbacks?.signal?.addEventListener('abort', onAbort, { once: true });

        const cleanupSignal = () => {
          callbacks?.signal?.removeEventListener('abort', onAbort);
        };

        const flushProgress = () => {
          if (xhr.responseText && xhr.responseText.length > processedLength) {
            const nextSlice = xhr.responseText.slice(processedLength);
            processedLength = xhr.responseText.length;
            processSseChunk(nextSlice);
          }
        };

        xhr.open('POST', `${API_BASE_URL}/api/ai/chat/stream`);
        const headers = getHeaders(token, userId);
        for (const [k, v] of Object.entries(headers)) {
          xhr.setRequestHeader(k, v);
        }

        xhr.onprogress = () => {
          if (settled || xhr.status >= 400) return;
          try {
            flushProgress();
          } catch (err) {
            settled = true;
            cleanupSignal();
            try {
              xhr.abort();
            } catch {
              // ignore
            }
            reject(err);
          }
        };

        xhr.onload = () => {
          if (settled) return;
          cleanupSignal();
          if (xhr.status >= 400) {
            settled = true;
            let errMessage = 'KAMPUS AI is temporarily unavailable. Please try again shortly.';
            try {
              const parsedErr = JSON.parse(xhr.responseText || '{}');
              if (parsedErr.message) errMessage = parsedErr.message;
            } catch {
              // keep safe fallback
            }
            reject(new Error(errMessage));
            return;
          }
          try {
            flushProgress();
            settled = true;
            resolve(finalizeResult());
          } catch (err) {
            settled = true;
            reject(err);
          }
        };

        xhr.onerror = () => {
          if (settled) return;
          settled = true;
          cleanupSignal();
          reject(new Error('Network connection interrupted. Please check your internet and try again.'));
        };

        xhr.send(JSON.stringify(params));
      });
    }

    const res = await fetch(`${API_BASE_URL}/api/ai/chat/stream`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      signal: callbacks?.signal,
      body: JSON.stringify(params),
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.message || 'KAMPUS AI is temporarily unavailable. Please try again shortly.');
    }

    if (!res.body || typeof res.body.getReader !== 'function') {
      return kampusAiApi.sendMessage(params, token, userId, callbacks?.signal);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      processSseChunk(decoder.decode(value, { stream: true }));
    }
    return finalizeResult();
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
