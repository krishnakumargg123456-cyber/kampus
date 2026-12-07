import {
  AiAttachment,
  AiCitation,
  AiLanguage,
  AiLearningLevel,
  AiResponseStyle,
  AiServiceStatus,
} from '../types/kampusAi';

export class AiServiceError extends Error {
  code: string;
  status: number;
  isUnavailable: boolean;

  constructor(message: string, code: string = 'AI_ERROR', status: number = 500) {
    super(message);
    this.name = 'AiServiceError';
    this.code = code;
    this.status = status;
    this.isUnavailable =
      code === 'AI_NOT_CONFIGURED' || code === 'AI_AUTH_ERROR' || status === 503;
  }
}

export function getStudentAiHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (typeof window === 'undefined' || !window.localStorage) {
    return headers;
  }
  try {
    const token = window.localStorage.getItem('kampus_token')?.trim();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const rawUser = window.localStorage.getItem('kampus_auth_user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (parsed?.userId) {
        headers['x-user-id'] = String(parsed.userId);
      }
    }
  } catch {
    // ignore storage read failures
  }
  return headers;
}

export async function fetchAiStatus(): Promise<AiServiceStatus> {
  try {
    const res = await fetch('/api/ai/status', {
      headers: getStudentAiHeaders(),
    });
    if (!res.ok) {
      throw new Error(`Status check failed (${res.status})`);
    }
    const data = await res.json();
    return {
      ...data,
      checkedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  } catch {
    return {
      available: false,
      model: 'gemini-3.5-flash-lite',
      provider: 'gemini',
      maxUploadBytes: 10 * 1024 * 1024,
      supportedFormats: ['.pdf', '.docx', '.pptx', '.txt', '.png', '.jpg', '.jpeg', '.webp'],
      message: 'Unable to reach KAMPUS AI backend service.',
      checkedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file from device.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadAndExtractDocument(file: File): Promise<AiAttachment> {
  const maxBytes = 10 * 1024 * 1024;
  if (file.size === 0) {
    throw new AiServiceError('Selected file is empty.', 'EMPTY_FILE', 400);
  }
  if (file.size > maxBytes) {
    throw new AiServiceError('File exceeds the 10 MB upload limit.', 'FILE_TOO_LARGE', 400);
  }

  const base64Data = await fileToBase64(file);
  const res = await fetch('/api/ai/extract-document', {
    method: 'POST',
    headers: getStudentAiHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      fileName: file.name,
      mimeType: file.type,
      base64Data,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AiServiceError(
      data.message || 'Unable to process uploaded document.',
      data.error || 'DOCUMENT_PARSE_FAILED',
      res.status
    );
  }

  return {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    fileName: data.fileName,
    kind: data.kind,
    mimeType: data.mimeType,
    sizeBytes: file.size,
    pageOrSlideCount: data.pageOrSlideCount,
    extractedText: data.extractedText,
    base64Data: data.base64Data,
  };
}

export async function sendAiChatMessage(params: {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  language?: AiLanguage;
  learningLevel?: AiLearningLevel;
  responseStyle?: AiResponseStyle;
  studentContext?: string;
  attachments?: AiAttachment[];
  conversationId?: string;
  mode?: 'normal' | 'study';
  webSearch?: boolean;
  signal?: AbortSignal;
}): Promise<{
  reply: string;
  content: string;
  model: string;
  provider: string;
  fallbackUsed?: boolean;
  citations?: AiCitation[];
  conversationId?: string;
}> {
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: getStudentAiHeaders({ 'Content-Type': 'application/json' }),
    signal: params.signal,
    body: JSON.stringify({
      messages: params.messages,
      language: params.language,
      learningLevel: params.learningLevel,
      responseStyle: params.responseStyle,
      studentContext: params.studentContext,
      conversationId: params.conversationId,
      mode: params.mode,
      webSearch: params.webSearch,
      attachments: (params.attachments || []).map((a) => ({
        fileName: a.fileName,
        mimeType: a.mimeType,
        base64Data: a.base64Data,
        extractedText: a.extractedText,
      })),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AiServiceError(
      data.message || 'AI chat request failed.',
      data.code || 'AI_REQUEST_FAILED',
      res.status
    );
  }
  return data;
}

export async function streamAiChatMessage(params: {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  language?: AiLanguage;
  learningLevel?: AiLearningLevel;
  responseStyle?: AiResponseStyle;
  studentContext?: string;
  attachments?: AiAttachment[];
  conversationId?: string;
  mode?: 'normal' | 'study';
  webSearch?: boolean;
  signal?: AbortSignal;
  onStatus?: (status: { stage: string; provider?: string; message: string }) => void;
  onDelta?: (delta: string, accumulated: string) => void;
  onCitations?: (citations: AiCitation[]) => void;
}): Promise<{
  reply: string;
  content: string;
  model: string;
  provider: string;
  fallbackUsed?: boolean;
  citations?: AiCitation[];
  conversationId?: string;
}> {
  const res = await fetch('/api/ai/chat/stream', {
    method: 'POST',
    headers: getStudentAiHeaders({ 'Content-Type': 'application/json' }),
    signal: params.signal,
    body: JSON.stringify({
      messages: params.messages,
      language: params.language,
      learningLevel: params.learningLevel,
      responseStyle: params.responseStyle,
      studentContext: params.studentContext,
      conversationId: params.conversationId,
      mode: params.mode,
      webSearch: params.webSearch,
      attachments: (params.attachments || []).map((a) => ({
        fileName: a.fileName,
        mimeType: a.mimeType,
        base64Data: a.base64Data,
        extractedText: a.extractedText,
      })),
    }),
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new AiServiceError(
      errJson.message || 'AI stream request failed.',
      errJson.code || 'AI_REQUEST_FAILED',
      res.status
    );
  }

  if (!res.body || typeof res.body.getReader !== 'function') {
    return sendAiChatMessage(params);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let accumulated = '';
  let donePayload: any = null;
  let citations: AiCitation[] = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sepIndex = buffer.indexOf('\n\n');
    while (sepIndex !== -1) {
      const rawEvent = buffer.slice(0, sepIndex).trim();
      buffer = buffer.slice(sepIndex + 2);
      sepIndex = buffer.indexOf('\n\n');

      if (!rawEvent) continue;
      for (const line of rawEvent.split(/\r?\n/)) {
        if (!line.startsWith('data:')) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;

        let evt: any;
        try {
          evt = JSON.parse(jsonStr);
        } catch {
          continue;
        }

        if (evt.type === 'status' && typeof evt.message === 'string') {
          params.onStatus?.({
            stage: String(evt.stage || 'connecting'),
            provider: evt.provider ? String(evt.provider) : undefined,
            message: evt.message,
          });
        } else if (evt.type === 'delta' && typeof evt.delta === 'string') {
          accumulated += evt.delta;
          params.onDelta?.(evt.delta, accumulated);
        } else if (evt.type === 'citations' && Array.isArray(evt.citations)) {
          citations = evt.citations;
          params.onCitations?.(citations);
        } else if (evt.type === 'done') {
          donePayload = evt;
        } else if (evt.type === 'error') {
          throw new AiServiceError(
            evt.message || 'Streaming AI response failed.',
            evt.code || 'STREAM_FAILED',
            Number(evt.status) || 502
          );
        }
      }
    }
  }

  if (donePayload) {
    return {
      reply: donePayload.content || accumulated,
      content: donePayload.content || accumulated,
      model: donePayload.model || 'gemini-3.5-flash-lite',
      provider: donePayload.provider || 'gemini',
      fallbackUsed: Boolean(donePayload.fallbackUsed),
      citations: donePayload.citations || citations,
      conversationId: donePayload.conversationId,
    };
  }

  if (!accumulated.trim()) {
    throw new AiServiceError('AI stream closed before returning output.', 'STREAM_EMPTY', 502);
  }

  return {
    reply: accumulated,
    content: accumulated,
    model: 'gemini-3.5-flash-lite',
    provider: 'gemini',
    citations,
  };
}

export async function fetchAiHistory(conversationId?: string): Promise<any> {
  const url = conversationId
    ? `/api/ai/history?conversationId=${encodeURIComponent(conversationId)}`
    : '/api/ai/history';
  const res = await fetch(url, {
    headers: getStudentAiHeaders(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AiServiceError(
      data.message || 'Failed to load AI history.',
      data.code || 'AI_HISTORY_ERROR',
      res.status
    );
  }
  return data;
}

export async function runStructuredAiTool<T>(
  tool: string,
  payload: Record<string, any>,
  signal?: AbortSignal
): Promise<T> {
  const res = await fetch('/api/ai/tool', {
    method: 'POST',
    headers: getStudentAiHeaders({ 'Content-Type': 'application/json' }),
    signal,
    body: JSON.stringify({ tool, payload }),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AiServiceError(
      json.message || 'Failed to generate AI output.',
      json.code || 'AI_REQUEST_FAILED',
      res.status
    );
  }
  return json.data as T;
}
