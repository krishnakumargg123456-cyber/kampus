import crypto from 'crypto';
import { GoogleGenAI, type Part } from '@google/genai';

export type AiProviderId = 'gemini' | 'deepseek' | 'openai';

export interface AiCitation {
  id: string;
  title: string;
  url: string;
  domain: string;
  snippet?: string;
}

export interface AiAttachmentInput {
  id?: string;
  fileName: string;
  kind?: string;
  mimeType: string;
  extractedText?: string;
  base64Data?: string;
}

export interface AiMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiRouterRequest {
  messages: AiMessageInput[];
  systemInstruction: string;
  webSearch?: boolean;
  attachments?: AiAttachmentInput[];
  primaryProvider?: AiProviderId;
  fallbackProvider?: AiProviderId;
  geminiModel?: string;
  deepseekModel?: string;
  openaiModel?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  jsonMode?: boolean;
  responseSchema?: any;
}

export interface AiRouterResult {
  content: string;
  provider: AiProviderId;
  model: string;
  fallbackUsed: boolean;
  fallbackFrom?: AiProviderId;
  citations: AiCitation[];
  tokensUsed?: number;
  latencyMs: number;
}

export class AiProviderError extends Error {
  public readonly code:
    | 'AI_AUTH_ERROR'
    | 'AI_RATE_LIMIT'
    | 'AI_TIMEOUT'
    | 'AI_UPSTREAM_ERROR'
    | 'AI_NOT_CONFIGURED'
    | 'AI_ABORTED';
  public readonly status: number;
  public readonly provider: AiProviderId | 'router';
  public readonly retryable: boolean;

  constructor(
    message: string,
    opts: {
      code: AiProviderError['code'];
      status: number;
      provider: AiProviderId | 'router';
      retryable: boolean;
    }
  ) {
    super(message);
    this.name = 'AiProviderError';
    this.code = opts.code;
    this.status = opts.status;
    this.provider = opts.provider;
    this.retryable = opts.retryable;
  }
}

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const SUPPORTED_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
] as const;

export const SUPPORTED_DEEPSEEK_MODELS = ['deepseek-chat', 'deepseek-reasoner'] as const;

const DEFAULT_TIMEOUT_MS = 25000;

function isConfiguredSecret(val?: string): string | null {
  const clean = (val || '').trim();
  if (
    !clean ||
    clean.startsWith('your_') ||
    clean === 'MY_GEMINI_API_KEY' ||
    clean === 'MY_OPENAI_API_KEY' ||
    clean === 'MY_DEEPSEEK_API_KEY'
  ) {
    return null;
  }
  return clean;
}

export function getGeminiApiKey(): string | null {
  return isConfiguredSecret(process.env.GEMINI_API_KEY);
}

export function getDeepSeekApiKey(): string | null {
  return isConfiguredSecret(process.env.DEEPSEEK_API_KEY);
}

export function getOpenAiApiKey(): string | null {
  return isConfiguredSecret(process.env.OPENAI_API_KEY);
}

export function sanitizeAiErrorText(raw: string): string {
  return String(raw || '')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/sk-[0-9A-Za-z_-]{12,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[0-9A-Za-z._-]+/gi, 'Bearer [REDACTED]')
    .trim();
}

export function resolveConfiguredProvider(
  override?: string | null,
  fallbackDefault: AiProviderId = 'gemini'
): AiProviderId {
  const val = String(override || '').trim().toLowerCase();
  if (val === 'gemini' || val === 'deepseek' || val === 'openai') {
    return val;
  }
  return fallbackDefault;
}

export function resolveGeminiModel(preferred?: string): string {
  const candidate = String(preferred || process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  if (!candidate || candidate === 'gemini-4-hydrogen') {
    return DEFAULT_GEMINI_MODEL;
  }
  return candidate;
}

function getGeminiCandidateModels(preferred?: string): string[] {
  const primary = resolveGeminiModel(preferred);
  const alt = primary === DEFAULT_GEMINI_MODEL ? 'gemini-2.5-flash' : DEFAULT_GEMINI_MODEL;
  return [primary, alt];
}

function isGeminiModelNotFoundError(err: unknown): boolean {
  const status = Number((err as any)?.status || (err as any)?.statusCode || 0);
  const msg = String(err instanceof Error ? err.message : err).toLowerCase();
  return (
    status === 404 ||
    msg.includes('"code":404') ||
    msg.includes('"status":"not_found"') ||
    msg.includes('is no longer available to new users') ||
    (msg.includes('models/') && msg.includes('not found'))
  );
}

export function resolveDeepSeekModel(preferred?: string): string {
  const candidate = String(preferred || process.env.DEEPSEEK_MODEL || 'deepseek-chat').trim();
  return candidate || 'deepseek-chat';
}

function extractDomain(urlString: string): string {
  try {
    return new URL(urlString).hostname.replace(/^www\./, '');
  } catch {
    return 'web';
  }
}

function extractTextCitations(text: string): AiCitation[] {
  const citations: AiCitation[] = [];
  const matches = text.match(/https?:\/\/[^\s\)\],"]+/g) || [];
  const uniqueUrls: string[] = Array.from(new Set(matches));
  for (const url of uniqueUrls.slice(0, 4)) {
    citations.push({
      id: 'cit_' + crypto.randomUUID().slice(0, 8),
      title: extractDomain(url) + ' Reference',
      url,
      domain: extractDomain(url),
    });
  }
  return citations;
}

export function classifyProviderError(provider: AiProviderId, err: unknown, callerSignal?: AbortSignal): AiProviderError {
  if (callerSignal?.aborted) {
    return new AiProviderError('Generation stopped by user.', {
      code: 'AI_ABORTED',
      status: 499,
      provider,
      retryable: false,
    });
  }
  if (err instanceof AiProviderError) {
    return err;
  }

  const rawMsg = sanitizeAiErrorText(err instanceof Error ? err.message : String(err));
  const lower = rawMsg.toLowerCase();
  const statusFromErr = Number((err as any)?.status || (err as any)?.statusCode || 0);

  if (
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('aborted') ||
    (err as any)?.name === 'TimeoutError' ||
    (err as any)?.name === 'AbortError'
  ) {
    return new AiProviderError(`${provider.toUpperCase()} request timed out. Please try again.`, {
      code: 'AI_TIMEOUT',
      status: 504,
      provider,
      retryable: true,
    });
  }

  if (
    statusFromErr === 401 ||
    statusFromErr === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    lower.includes('incorrect api key') ||
    lower.includes('authentication') ||
    lower.includes('unauthorized') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return new AiProviderError(`${provider.toUpperCase()} API authentication failed.`, {
      code: 'AI_AUTH_ERROR',
      status: 401,
      provider,
      retryable: false,
    });
  }

  if (
    statusFromErr === 429 ||
    lower.includes('429') ||
    lower.includes('rate limit') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota')
  ) {
    return new AiProviderError(`${provider.toUpperCase()} rate limit reached. Retrying with fallback provider.`, {
      code: 'AI_RATE_LIMIT',
      status: 429,
      provider,
      retryable: true,
    });
  }

  return new AiProviderError(
    rawMsg || `${provider.toUpperCase()} provider temporarily unavailable.`,
    {
      code: 'AI_UPSTREAM_ERROR',
      status: statusFromErr >= 400 ? statusFromErr : 502,
      provider,
      retryable: true,
    }
  );
}

function buildCombinedSignal(timeoutMs: number, external?: AbortSignal): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error('Request timed out'));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(external?.reason || new Error('Aborted'));
  };

  if (external) {
    if (external.aborted) {
      onExternalAbort();
    } else {
      external.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      external?.removeEventListener('abort', onExternalAbort);
    },
  };
}

function withTimeoutPromise<T>(promise: Promise<T>, timeoutMs: number, signal?: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Request aborted'));
      return;
    }

    const timer = setTimeout(() => {
      reject(new Error(`Timeout after ${timeoutMs}ms`));
    }, timeoutMs);

    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Request aborted'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    promise.then(
      (val) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

// ======================================================================
// 1. GOOGLE GEMINI PROVIDER (@google/genai)
// ======================================================================

function buildGeminiContents(messages: AiMessageInput[], attachments?: AiAttachmentInput[]) {
  return messages.map((msg, idx) => {
    const isLastUser = idx === messages.length - 1 && msg.role === 'user';
    const parts: Part[] = [{ text: msg.content }];

    if (isLastUser && attachments && attachments.length > 0) {
      for (const att of attachments) {
        if (att.extractedText) {
          parts.push({
            text: `\n\n[Attached Document: ${att.fileName}]\n${att.extractedText.slice(0, 25000)}`,
          });
        } else if (att.base64Data && att.mimeType) {
          parts.push({
            inlineData: {
              mimeType: att.mimeType,
              data: att.base64Data,
            },
          });
        }
      }
    }

    return {
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts,
    };
  });
}

function extractGeminiCitations(candidate: any, text: string, webSearch: boolean): AiCitation[] {
  const citations: AiCitation[] = [];
  const groundingChunks = candidate?.groundingMetadata?.groundingChunks;
  if (Array.isArray(groundingChunks)) {
    for (const chunk of groundingChunks) {
      if (chunk.web?.uri) {
        citations.push({
          id: 'cit_' + crypto.randomUUID().slice(0, 8),
          title: chunk.web.title || extractDomain(chunk.web.uri),
          url: chunk.web.uri,
          domain: extractDomain(chunk.web.uri),
        });
      }
    }
  }
  if (webSearch && citations.length === 0) {
    return extractTextCitations(text);
  }
  return citations;
}

export async function generateWithGemini(opts: AiRouterRequest): Promise<{
  content: string;
  model: string;
  citations: AiCitation[];
  tokensUsed?: number;
}> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new AiProviderError('GEMINI_API_KEY is not configured.', {
      code: 'AI_NOT_CONFIGURED',
      status: 503,
      provider: 'gemini',
      retryable: false,
    });
  }

  const client = new GoogleGenAI({ apiKey });
  const candidates = getGeminiCandidateModels(opts.geminiModel);
  const contents = buildGeminiContents(opts.messages, opts.attachments);
  const config: any = { systemInstruction: opts.systemInstruction };
  if (opts.webSearch && !opts.jsonMode) {
    config.tools = [{ googleSearch: {} }];
  }
  if (opts.jsonMode) {
    config.responseMimeType = 'application/json';
    if (opts.responseSchema) {
      config.responseSchema = opts.responseSchema;
    }
  }

  const timeoutMs = opts.timeoutMs || Number(process.env.AI_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;
  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    try {
      const response = await withTimeoutPromise(
        client.models.generateContent({ model, contents, config }),
        timeoutMs,
        opts.signal
      );
      const text = response.text?.trim() || '';
      if (!text) {
        throw new Error('Gemini returned an empty response.');
      }
      const candidate = (response as any).candidates?.[0];
      const citations = extractGeminiCitations(candidate, text, Boolean(opts.webSearch));
      const tokensUsed = (response as any).usageMetadata?.totalTokenCount;
      return { content: text, model, citations, tokensUsed };
    } catch (err) {
      if (i + 1 < candidates.length && !opts.signal?.aborted && isGeminiModelNotFoundError(err)) {
        console.warn(`[KAMPUS AI] Gemini model "${model}" returned 404 NOT_FOUND; retrying once with "${candidates[i + 1]}".`);
        continue;
      }
      throw classifyProviderError('gemini', err, opts.signal);
    }
  }
  throw classifyProviderError('gemini', new Error('No supported Gemini model succeeded.'), opts.signal);
}

export async function streamWithGemini(
  opts: AiRouterRequest,
  onChunk: (delta: string) => void
): Promise<{
  content: string;
  model: string;
  citations: AiCitation[];
  tokensUsed?: number;
}> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new AiProviderError('GEMINI_API_KEY is not configured.', {
      code: 'AI_NOT_CONFIGURED',
      status: 503,
      provider: 'gemini',
      retryable: false,
    });
  }

  const client = new GoogleGenAI({ apiKey });
  const candidates = getGeminiCandidateModels(opts.geminiModel);
  const contents = buildGeminiContents(opts.messages, opts.attachments);
  const config: any = { systemInstruction: opts.systemInstruction };
  if (opts.webSearch) {
    config.tools = [{ googleSearch: {} }];
  }

  const timeoutMs = opts.timeoutMs || Number(process.env.AI_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;
  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    let emittedChunks = false;
    try {
      const stream = await withTimeoutPromise(
        client.models.generateContentStream({ model, contents, config }),
        timeoutMs,
        opts.signal
      );

      let fullText = '';
      let lastCandidate: any = null;
      let tokensUsed: number | undefined;

      for await (const chunk of stream) {
        if (opts.signal?.aborted) {
          throw new Error('Request aborted');
        }
        const delta = typeof chunk.text === 'string' ? chunk.text : '';
        if (delta) {
          emittedChunks = true;
          fullText += delta;
          onChunk(delta);
        }
        if ((chunk as any).candidates?.[0]) {
          lastCandidate = (chunk as any).candidates[0];
        }
        if ((chunk as any).usageMetadata?.totalTokenCount) {
          tokensUsed = (chunk as any).usageMetadata.totalTokenCount;
        }
      }

      const trimmed = fullText.trim();
      if (!trimmed) {
        throw new Error('Gemini stream completed without output.');
      }
      return {
        content: trimmed,
        model,
        citations: extractGeminiCitations(lastCandidate, trimmed, Boolean(opts.webSearch)),
        tokensUsed,
      };
    } catch (err) {
      if (!emittedChunks && i + 1 < candidates.length && !opts.signal?.aborted && isGeminiModelNotFoundError(err)) {
        console.warn(`[KAMPUS AI] Gemini stream model "${model}" returned 404 NOT_FOUND; retrying once with "${candidates[i + 1]}".`);
        continue;
      }
      throw classifyProviderError('gemini', err, opts.signal);
    }
  }
  throw classifyProviderError('gemini', new Error('No supported Gemini stream model succeeded.'), opts.signal);
}

// ======================================================================
// 2. DEEPSEEK PROVIDER (OpenAI-Compatible REST + Streaming SSE)
// ======================================================================

function buildOpenAiCompatibleMessages(
  messages: AiMessageInput[],
  systemInstruction: string,
  attachments?: AiAttachmentInput[],
  jsonMode?: boolean
) {
  const sys = jsonMode
    ? `${systemInstruction}\n\nIMPORTANT: Respond strictly with a valid JSON object matching the requested schema. Do not include markdown fences outside JSON.`
    : systemInstruction;

  const formatted: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: sys },
  ];

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    const isLastUser = i === messages.length - 1 && msg.role === 'user';
    let contentStr = msg.content;
    if (isLastUser && attachments && attachments.length > 0) {
      for (const att of attachments) {
        if (att.extractedText) {
          contentStr += `\n\n[Attached Document: ${att.fileName}]\n${att.extractedText.slice(0, 25000)}`;
        } else if (att.fileName) {
          contentStr += `\n\n[Attached File: ${att.fileName} (${att.mimeType || 'binary'})]`;
        }
      }
    }
    formatted.push({
      role: msg.role === 'assistant' ? 'assistant' : 'user',
      content: contentStr,
    });
  }

  return formatted;
}

export async function generateWithDeepSeek(opts: AiRouterRequest): Promise<{
  content: string;
  model: string;
  citations: AiCitation[];
  tokensUsed?: number;
}> {
  const apiKey = getDeepSeekApiKey();
  if (!apiKey) {
    throw new AiProviderError('DEEPSEEK_API_KEY is not configured.', {
      code: 'AI_NOT_CONFIGURED',
      status: 503,
      provider: 'deepseek',
      retryable: false,
    });
  }

  const baseUrl = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
  const model = resolveDeepSeekModel(opts.deepseekModel);
  const timeoutMs = opts.timeoutMs || Number(process.env.AI_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;
  const { signal, cleanup } = buildCombinedSignal(timeoutMs, opts.signal);

  const payload: any = {
    model,
    messages: buildOpenAiCompatibleMessages(opts.messages, opts.systemInstruction, opts.attachments, opts.jsonMode),
    temperature: opts.jsonMode ? 0.2 : 0.7,
    max_tokens: 4000,
    stream: false,
  };
  if (opts.jsonMode) {
    payload.response_format = { type: 'json_object' };
  }

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      let msg = errText;
      try {
        const parsed = JSON.parse(errText);
        msg = parsed.error?.message || parsed.message || errText;
      } catch {
        // raw
      }
      const err: any = new Error(`DeepSeek API error (${response.status}): ${sanitizeAiErrorText(msg)}`);
      err.status = response.status;
      throw err;
    }

    const json: any = await response.json();
    const content = String(json.choices?.[0]?.message?.content || '').trim();
    if (!content) {
      throw new Error('DeepSeek returned an empty completion.');
    }

    return {
      content,
      model: String(json.model || model),
      citations: opts.webSearch ? extractTextCitations(content) : [],
      tokensUsed: typeof json.usage?.total_tokens === 'number' ? json.usage.total_tokens : undefined,
    };
  } catch (err) {
    throw classifyProviderError('deepseek', err, opts.signal);
  } finally {
    cleanup();
  }
}

export async function streamWithDeepSeek(
  opts: AiRouterRequest,
  onChunk: (delta: string) => void
): Promise<{
  content: string;
  model: string;
  citations: AiCitation[];
  tokensUsed?: number;
}> {
  const apiKey = getDeepSeekApiKey();
  if (!apiKey) {
    throw new AiProviderError('DEEPSEEK_API_KEY is not configured.', {
      code: 'AI_NOT_CONFIGURED',
      status: 503,
      provider: 'deepseek',
      retryable: false,
    });
  }

  const baseUrl = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
  const model = resolveDeepSeekModel(opts.deepseekModel);
  const timeoutMs = opts.timeoutMs || Number(process.env.AI_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;
  const { signal, cleanup } = buildCombinedSignal(timeoutMs, opts.signal);

  const payload = {
    model,
    messages: buildOpenAiCompatibleMessages(opts.messages, opts.systemInstruction, opts.attachments),
    temperature: 0.7,
    max_tokens: 4000,
    stream: true,
  };

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!response.ok || !response.body) {
      const errText = await response.text().catch(() => '');
      const err: any = new Error(`DeepSeek stream error (${response.status}): ${sanitizeAiErrorText(errText)}`);
      err.status = response.status || 502;
      throw err;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullText = '';
    let resolvedModel = model;
    let tokensUsed: number | undefined;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (opts.signal?.aborted) throw new Error('Request aborted');

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || !line.startsWith('data:')) continue;
        const dataStr = line.slice(5).trim();
        if (dataStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(dataStr);
          if (parsed.model) resolvedModel = String(parsed.model);
          if (typeof parsed.usage?.total_tokens === 'number') {
            tokensUsed = parsed.usage.total_tokens;
          }
          const delta = parsed.choices?.[0]?.delta?.content;
          if (typeof delta === 'string' && delta.length > 0) {
            fullText += delta;
            onChunk(delta);
          }
        } catch {
          // ignore malformed partial SSE line
        }
      }
    }

    const trimmed = fullText.trim();
    if (!trimmed) {
      throw new Error('DeepSeek stream ended without content.');
    }

    return {
      content: trimmed,
      model: resolvedModel,
      citations: opts.webSearch ? extractTextCitations(trimmed) : [],
      tokensUsed,
    };
  } catch (err) {
    throw classifyProviderError('deepseek', err, opts.signal);
  } finally {
    cleanup();
  }
}

// ======================================================================
// 3. OPTIONAL OPENAI PROVIDER (Legacy Support if OPENAI_API_KEY is set)
// ======================================================================

async function generateWithOpenAi(opts: AiRouterRequest): Promise<{
  content: string;
  model: string;
  citations: AiCitation[];
  tokensUsed?: number;
}> {
  const apiKey = getOpenAiApiKey();
  if (!apiKey) {
    throw new AiProviderError('OPENAI_API_KEY is not configured.', {
      code: 'AI_NOT_CONFIGURED',
      status: 503,
      provider: 'openai',
      retryable: false,
    });
  }

  const model = opts.openaiModel || process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const timeoutMs = opts.timeoutMs || Number(process.env.AI_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;
  const { signal, cleanup } = buildCombinedSignal(timeoutMs, opts.signal);

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: buildOpenAiCompatibleMessages(opts.messages, opts.systemInstruction, opts.attachments, opts.jsonMode),
        temperature: 0.7,
        max_tokens: 4000,
      }),
      signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      const err: any = new Error(`OpenAI API error (${response.status}): ${sanitizeAiErrorText(errText)}`);
      err.status = response.status;
      throw err;
    }

    const json: any = await response.json();
    const content = String(json.choices?.[0]?.message?.content || '').trim();
    if (!content) throw new Error('OpenAI returned empty completion.');
    return {
      content,
      model,
      citations: opts.webSearch ? extractTextCitations(content) : [],
      tokensUsed: json.usage?.total_tokens,
    };
  } catch (err) {
    throw classifyProviderError('openai', err, opts.signal);
  } finally {
    cleanup();
  }
}

// ======================================================================
// 4. AI PROVIDER ROUTER (Primary -> Fallback, Bounded, Zero Infinite Retries)
// ======================================================================

export function getProviderChain(
  primaryOverride?: AiProviderId,
  fallbackOverride?: AiProviderId
): AiProviderId[] {
  const primary = resolveConfiguredProvider(
    process.env.AI_PRIMARY_PROVIDER || primaryOverride,
    'gemini'
  );
  const fallback = resolveConfiguredProvider(
    process.env.AI_FALLBACK_PROVIDER || fallbackOverride,
    'deepseek'
  );

  const isConfigured = (p: AiProviderId): boolean => {
    if (p === 'gemini') return Boolean(getGeminiApiKey());
    if (p === 'deepseek') return Boolean(getDeepSeekApiKey());
    if (p === 'openai') return Boolean(getOpenAiApiKey());
    return false;
  };

  const candidates: AiProviderId[] = [primary];
  if (fallback !== primary) candidates.push(fallback);
  for (const extra of ['gemini', 'deepseek', 'openai'] as AiProviderId[]) {
    if (!candidates.includes(extra)) candidates.push(extra);
  }

  return candidates.filter(isConfigured);
}

export async function routeAiGeneration(opts: AiRouterRequest): Promise<AiRouterResult> {
  const chain = getProviderChain(opts.primaryProvider, opts.fallbackProvider);
  if (chain.length === 0) {
    throw new AiProviderError(
      'No AI provider API keys are configured. Configure GEMINI_API_KEY or DEEPSEEK_API_KEY on the server.',
      {
        code: 'AI_NOT_CONFIGURED',
        status: 503,
        provider: 'router',
        retryable: false,
      }
    );
  }

  const runOne = async (p: AiProviderId) => {
    if (p === 'gemini') return generateWithGemini(opts);
    if (p === 'deepseek') return generateWithDeepSeek(opts);
    return generateWithOpenAi(opts);
  };

  const start = Date.now();
  const primary = chain[0];
  try {
    const res = await runOne(primary);
    return {
      content: res.content,
      provider: primary,
      model: res.model,
      fallbackUsed: false,
      citations: res.citations,
      tokensUsed: res.tokensUsed,
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    const primaryErr = classifyProviderError(primary, err, opts.signal);
    const fallback = chain[1];
    if (primaryErr.code === 'AI_ABORTED' || !primaryErr.retryable || !fallback) {
      throw primaryErr;
    }

    console.warn(`[KAMPUS AI Router] Primary (${primary}) failed [${primaryErr.code}]; falling back once to ${fallback}.`);
    try {
      const fbRes = await runOne(fallback);
      return {
        content: fbRes.content,
        provider: fallback,
        model: fbRes.model,
        fallbackUsed: true,
        fallbackFrom: primary,
        citations: fbRes.citations,
        tokensUsed: fbRes.tokensUsed,
        latencyMs: Date.now() - start,
      };
    } catch (fbErr) {
      const classifiedFb = classifyProviderError(fallback, fbErr, opts.signal);
      throw new AiProviderError(
        `AI service unavailable. Primary (${primary}): ${primaryErr.message} Fallback (${fallback}): ${classifiedFb.message}`,
        {
          code: classifiedFb.code,
          status: classifiedFb.status,
          provider: fallback,
          retryable: false,
        }
      );
    }
  }
}

export async function routeAiStream(
  opts: AiRouterRequest,
  onChunk: (delta: string) => void
): Promise<AiRouterResult> {
  const chain = getProviderChain(opts.primaryProvider, opts.fallbackProvider);
  if (chain.length === 0) {
    throw new AiProviderError(
      'No AI provider API keys are configured. Configure GEMINI_API_KEY or DEEPSEEK_API_KEY on the server.',
      {
        code: 'AI_NOT_CONFIGURED',
        status: 503,
        provider: 'router',
        retryable: false,
      }
    );
  }

  const runStreamOne = async (p: AiProviderId, emit: (d: string) => void) => {
    if (p === 'gemini') return streamWithGemini(opts, emit);
    if (p === 'deepseek') return streamWithDeepSeek(opts, emit);
    const nonStream = await generateWithOpenAi(opts);
    emit(nonStream.content);
    return nonStream;
  };

  const start = Date.now();
  const primary = chain[0];
  let emittedPrimaryChunks = false;

  try {
    const res = await runStreamOne(primary, (delta) => {
      emittedPrimaryChunks = true;
      onChunk(delta);
    });
    return {
      content: res.content,
      provider: primary,
      model: res.model,
      fallbackUsed: false,
      citations: res.citations,
      tokensUsed: res.tokensUsed,
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    const primaryErr = classifyProviderError(primary, err, opts.signal);
    const fallback = chain[1];
    // Never splice partial primary stream into a fallback stream mid-response
    if (emittedPrimaryChunks || primaryErr.code === 'AI_ABORTED' || !primaryErr.retryable || !fallback) {
      throw primaryErr;
    }

    console.warn(`[KAMPUS AI Stream Router] Primary (${primary}) failed before first chunk [${primaryErr.code}]; streaming with ${fallback}.`);
    try {
      const fbRes = await runStreamOne(fallback, onChunk);
      return {
        content: fbRes.content,
        provider: fallback,
        model: fbRes.model,
        fallbackUsed: true,
        fallbackFrom: primary,
        citations: fbRes.citations,
        tokensUsed: fbRes.tokensUsed,
        latencyMs: Date.now() - start,
      };
    } catch (fbErr) {
      const classifiedFb = classifyProviderError(fallback, fbErr, opts.signal);
      throw new AiProviderError(
        `AI stream unavailable. Primary (${primary}): ${primaryErr.message} Fallback (${fallback}): ${classifiedFb.message}`,
        {
          code: classifiedFb.code,
          status: classifiedFb.status,
          provider: fallback,
          retryable: false,
        }
      );
    }
  }
}

export function getAiRouterDiagnostics() {
  const geminiConfigured = Boolean(getGeminiApiKey());
  const deepseekConfigured = Boolean(getDeepSeekApiKey());
  const openaiConfigured = Boolean(getOpenAiApiKey());
  const primaryProvider = resolveConfiguredProvider(process.env.AI_PRIMARY_PROVIDER, 'gemini');
  const fallbackProvider = resolveConfiguredProvider(process.env.AI_FALLBACK_PROVIDER, 'deepseek');

  return {
    primaryProvider,
    fallbackProvider,
    fallbackEnabled:
      (primaryProvider === 'gemini' && deepseekConfigured) ||
      (primaryProvider === 'deepseek' && geminiConfigured) ||
      (geminiConfigured && deepseekConfigured),
    providers: {
      gemini: { configured: geminiConfigured, model: resolveGeminiModel() },
      deepseek: { configured: deepseekConfigured, model: resolveDeepSeekModel() },
      openai: { configured: openaiConfigured, model: process.env.OPENAI_MODEL || 'gpt-4o-mini' },
    },
  };
}
