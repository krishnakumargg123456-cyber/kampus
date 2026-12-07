import crypto from 'crypto';
import { GoogleGenAI, type Part } from '@google/genai';

export type AiProviderId = 'gemini' | 'deepseek' | 'groq' | 'openai';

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

export interface AiStreamStatusEvent {
  stage: 'connecting' | 'switching' | 'streaming';
  provider: AiProviderId;
  fromProvider?: AiProviderId;
  message: string;
}

export interface AiRouterRequest {
  messages: AiMessageInput[];
  systemInstruction: string;
  webSearch?: boolean;
  attachments?: AiAttachmentInput[];
  primaryProvider?: AiProviderId;
  fallbackProvider?: AiProviderId;
  providerPriority?: AiProviderId[];
  enabledProviders?: Partial<Record<AiProviderId, boolean>>;
  geminiModel?: string;
  deepseekModel?: string;
  groqModel?: string;
  openaiModel?: string;
  timeoutMs?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  jsonMode?: boolean;
  responseSchema?: any;
  bypassCircuitBreaker?: boolean;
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

export type AiErrorCode =
  | 'AI_UNSUPPORTED_REGION'
  | 'AI_INSUFFICIENT_BALANCE'
  | 'AI_AUTH_ERROR'
  | 'AI_RATE_LIMIT'
  | 'AI_TIMEOUT'
  | 'AI_UPSTREAM_ERROR'
  | 'AI_NOT_CONFIGURED'
  | 'AI_ALL_PROVIDERS_UNAVAILABLE'
  | 'AI_ABORTED';

export class AiProviderError extends Error {
  public readonly code: AiErrorCode;
  public readonly status: number;
  public readonly provider: AiProviderId | 'router';
  public readonly retryable: boolean;
  public readonly studentMessage: string;

  constructor(
    message: string,
    opts: {
      code: AiErrorCode;
      status: number;
      provider: AiProviderId | 'router';
      retryable: boolean;
      studentMessage?: string;
    }
  ) {
    super(message);
    this.name = 'AiProviderError';
    this.code = opts.code;
    this.status = opts.status;
    this.provider = opts.provider;
    this.retryable = opts.retryable;
    this.studentMessage = opts.studentMessage || defaultStudentSafeMessage(opts.code);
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

export const SUPPORTED_GROQ_MODELS = [
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
  'mixtral-8x7b-32768',
  'gemma2-9b-it',
] as const;

export const SUPPORTED_OPENAI_MODELS = ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o'] as const;

export const ALL_AI_PROVIDERS: readonly AiProviderId[] = ['gemini', 'deepseek', 'groq', 'openai'];

const DEFAULT_TIMEOUT_MS = 22000;
const CIRCUIT_COOLDOWN_MS: Record<AiErrorCode, number> = {
  AI_UNSUPPORTED_REGION: 10 * 60 * 1000,
  AI_INSUFFICIENT_BALANCE: 10 * 60 * 1000,
  AI_AUTH_ERROR: 5 * 60 * 1000,
  AI_RATE_LIMIT: 60 * 1000,
  AI_TIMEOUT: 30 * 1000,
  AI_UPSTREAM_ERROR: 45 * 1000,
  AI_NOT_CONFIGURED: 0,
  AI_ALL_PROVIDERS_UNAVAILABLE: 0,
  AI_ABORTED: 0,
};

export interface ProviderRuntimeTelemetry {
  provider: AiProviderId;
  requests: number;
  successes: number;
  failures: number;
  totalLatencyMs: number;
  lastLatencyMs: number | null;
  tokensUsed: number;
  circuitOpenUntil: number | null;
  lastErrorCode: AiErrorCode | null;
  lastSafeError: string | null;
  lastFailureAt: string | null;
  lastSuccessAt: string | null;
}

const telemetryMap: Record<AiProviderId, ProviderRuntimeTelemetry> = {
  gemini: createEmptyTelemetry('gemini'),
  deepseek: createEmptyTelemetry('deepseek'),
  groq: createEmptyTelemetry('groq'),
  openai: createEmptyTelemetry('openai'),
};

function createEmptyTelemetry(provider: AiProviderId): ProviderRuntimeTelemetry {
  return {
    provider,
    requests: 0,
    successes: 0,
    failures: 0,
    totalLatencyMs: 0,
    lastLatencyMs: null,
    tokensUsed: 0,
    circuitOpenUntil: null,
    lastErrorCode: null,
    lastSafeError: null,
    lastFailureAt: null,
    lastSuccessAt: null,
  };
}

export function resetAllProviderCircuits(): void {
  for (const id of ALL_AI_PROVIDERS) {
    telemetryMap[id].circuitOpenUntil = null;
  }
}

export function resetProviderTelemetryForTests(): void {
  for (const id of ALL_AI_PROVIDERS) {
    telemetryMap[id] = createEmptyTelemetry(id);
  }
}

export function resetProviderCircuit(provider: AiProviderId): void {
  telemetryMap[provider].circuitOpenUntil = null;
}

export function isProviderCircuitOpen(provider: AiProviderId, now = Date.now()): boolean {
  const until = telemetryMap[provider].circuitOpenUntil;
  if (!until) return false;
  if (now >= until) {
    telemetryMap[provider].circuitOpenUntil = null;
    return false;
  }
  return true;
}

function recordProviderSuccess(provider: AiProviderId, latencyMs: number, tokensUsed?: number): void {
  const entry = telemetryMap[provider];
  entry.requests += 1;
  entry.successes += 1;
  entry.totalLatencyMs += latencyMs;
  entry.lastLatencyMs = latencyMs;
  if (typeof tokensUsed === 'number' && Number.isFinite(tokensUsed)) {
    entry.tokensUsed += tokensUsed;
  }
  entry.circuitOpenUntil = null;
  entry.lastErrorCode = null;
  entry.lastSafeError = null;
  entry.lastSuccessAt = new Date().toISOString();
}

function recordProviderFailure(provider: AiProviderId, err: AiProviderError, latencyMs = 0): void {
  if (err.code === 'AI_ABORTED') return;
  const entry = telemetryMap[provider];
  entry.requests += 1;
  entry.failures += 1;
  if (latencyMs > 0) {
    entry.totalLatencyMs += latencyMs;
    entry.lastLatencyMs = latencyMs;
  }
  entry.lastErrorCode = err.code;
  entry.lastSafeError = err.studentMessage;
  entry.lastFailureAt = new Date().toISOString();

  const cooldown = CIRCUIT_COOLDOWN_MS[err.code] || 0;
  if (cooldown > 0) {
    entry.circuitOpenUntil = Date.now() + cooldown;
  }
}

export function defaultStudentSafeMessage(code: AiErrorCode): string {
  switch (code) {
    case 'AI_UNSUPPORTED_REGION':
      return 'Your primary AI service is temporarily unavailable in this server region. Switching to an alternative AI service...';
    case 'AI_INSUFFICIENT_BALANCE':
      return 'AI service is temporarily unavailable because the configured provider has insufficient credits.';
    case 'AI_RATE_LIMIT':
      return 'KAMPUS AI is experiencing high demand right now. Please try again in a moment.';
    case 'AI_TIMEOUT':
      return 'The AI response took too long. Please try asking again cleanly.';
    case 'AI_AUTH_ERROR':
      return 'KAMPUS AI provider configuration needs attention. Please contact an administrator.';
    case 'AI_NOT_CONFIGURED':
    case 'AI_ALL_PROVIDERS_UNAVAILABLE':
      return 'KAMPUS AI is temporarily unavailable. Please try again shortly.';
    case 'AI_ABORTED':
      return 'Generation stopped.';
    default:
      return 'KAMPUS AI is temporarily unavailable. Please try again shortly.';
  }
}

function isConfiguredSecret(val?: string): string | null {
  const clean = (val || '').trim();
  if (
    !clean ||
    clean.startsWith('your_') ||
    clean === 'MY_GEMINI_API_KEY' ||
    clean === 'MY_OPENAI_API_KEY' ||
    clean === 'MY_DEEPSEEK_API_KEY' ||
    clean === 'MY_GROQ_API_KEY'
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

export function getGroqApiKey(): string | null {
  return isConfiguredSecret(process.env.GROQ_API_KEY);
}

export function getOpenAiApiKey(): string | null {
  return isConfiguredSecret(process.env.OPENAI_API_KEY);
}

export function isProviderConfigured(provider: AiProviderId): boolean {
  if (provider === 'gemini') return Boolean(getGeminiApiKey());
  if (provider === 'deepseek') return Boolean(getDeepSeekApiKey());
  if (provider === 'groq') return Boolean(getGroqApiKey());
  return Boolean(getOpenAiApiKey());
}

export function getProviderDisplayName(provider: AiProviderId): string {
  if (provider === 'gemini') return 'Gemini';
  if (provider === 'deepseek') return 'DeepSeek';
  if (provider === 'groq') return 'Groq';
  return 'OpenAI';
}

export function sanitizeAiErrorText(raw: string): string {
  return String(raw || '')
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]')
    .replace(/gsk_[0-9A-Za-z_-]{12,}/g, '[REDACTED_KEY]')
    .replace(/sk-[0-9A-Za-z_-]{12,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[0-9A-Za-z._-]+/gi, 'Bearer [REDACTED]')
    .trim();
}

export function resolveConfiguredProvider(
  override?: string | null,
  fallbackDefault: AiProviderId = 'gemini'
): AiProviderId {
  const val = String(override || '').trim().toLowerCase();
  if (val === 'gemini' || val === 'deepseek' || val === 'groq' || val === 'openai') {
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

export function resolveDeepSeekModel(preferred?: string): string {
  return String(preferred || process.env.DEEPSEEK_MODEL || 'deepseek-chat').trim() || 'deepseek-chat';
}

export function resolveGroqModel(preferred?: string): string {
  return String(preferred || process.env.GROQ_MODEL || 'llama-3.3-70b-versatile').trim() || 'llama-3.3-70b-versatile';
}

export function resolveOpenAiModel(preferred?: string): string {
  return String(preferred || process.env.OPENAI_MODEL || 'gpt-4o-mini').trim() || 'gpt-4o-mini';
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
      studentMessage: 'Generation stopped.',
    });
  }
  if (err instanceof AiProviderError) {
    return err;
  }

  const rawMsg = sanitizeAiErrorText(err instanceof Error ? err.message : String(err));
  const lower = rawMsg.toLowerCase();
  const statusFromErr = Number((err as any)?.status || (err as any)?.statusCode || 0);

  if (
    lower.includes('user location is not supported') ||
    lower.includes('location is not supported') ||
    (lower.includes('failed_precondition') && (lower.includes('location') || lower.includes('region')))
  ) {
    return new AiProviderError(`${provider.toUpperCase()} region restriction (400 FAILED_PRECONDITION): ${rawMsg}`, {
      code: 'AI_UNSUPPORTED_REGION',
      status: 503,
      provider,
      retryable: true,
      studentMessage: 'Your primary AI service is unavailable in this server region.',
    });
  }

  if (
    statusFromErr === 402 ||
    lower.includes('insufficient balance') ||
    lower.includes('insufficient_quota') ||
    lower.includes('credit balance is too low') ||
    (lower.includes('billing') && (lower.includes('402') || lower.includes('quota') || lower.includes('limit')))
  ) {
    return new AiProviderError(`${provider.toUpperCase()} credit balance exhausted (402): ${rawMsg}`, {
      code: 'AI_INSUFFICIENT_BALANCE',
      status: 402,
      provider,
      retryable: true,
      studentMessage: 'AI service is temporarily unavailable because the configured provider has insufficient credits.',
    });
  }

  if (
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('aborted') ||
    (err as any)?.name === 'TimeoutError' ||
    (err as any)?.name === 'AbortError'
  ) {
    return new AiProviderError(`${provider.toUpperCase()} request timed out.`, {
      code: 'AI_TIMEOUT',
      status: 504,
      provider,
      retryable: true,
      studentMessage: defaultStudentSafeMessage('AI_TIMEOUT'),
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
    lower.includes(' 401') ||
    lower.includes(' 403')
  ) {
    return new AiProviderError(`${provider.toUpperCase()} authentication failed: ${rawMsg}`, {
      code: 'AI_AUTH_ERROR',
      status: 401,
      provider,
      retryable: false,
      studentMessage: defaultStudentSafeMessage('AI_AUTH_ERROR'),
    });
  }

  if (
    statusFromErr === 429 ||
    lower.includes(' 429') ||
    lower.includes('rate limit') ||
    lower.includes('resource_exhausted')
  ) {
    return new AiProviderError(`${provider.toUpperCase()} rate limit reached: ${rawMsg}`, {
      code: 'AI_RATE_LIMIT',
      status: 429,
      provider,
      retryable: true,
      studentMessage: defaultStudentSafeMessage('AI_RATE_LIMIT'),
    });
  }

  return new AiProviderError(
    rawMsg || `${provider.toUpperCase()} provider temporarily unavailable.`,
    {
      code: 'AI_UPSTREAM_ERROR',
      status: statusFromErr >= 400 ? statusFromErr : 502,
      provider,
      retryable: true,
      studentMessage: defaultStudentSafeMessage('AI_UPSTREAM_ERROR'),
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
  if (citations.length === 0 && webSearch) {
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
  if (opts.signal?.aborted) {
    throw classifyProviderError('gemini', new Error('Request aborted'), opts.signal);
  }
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
  const config: any = {
    systemInstruction: opts.systemInstruction,
    ...(opts.signal ? { abortSignal: opts.signal } : {}),
    ...(opts.maxTokens ? { maxOutputTokens: opts.maxTokens } : {}),
  };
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
  if (opts.signal?.aborted) {
    throw classifyProviderError('gemini', new Error('Request aborted'), opts.signal);
  }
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
  const config: any = {
    systemInstruction: opts.systemInstruction,
    ...(opts.signal ? { abortSignal: opts.signal } : {}),
    ...(opts.maxTokens ? { maxOutputTokens: opts.maxTokens } : {}),
  };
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
// 2. OPENAI-COMPATIBLE REST & SSE CORE (DeepSeek, Groq, OpenAI)
// ======================================================================

function buildOpenAiCompatibleMessages(
  messages: AiMessageInput[],
  systemInstruction: string,
  attachments?: AiAttachmentInput[],
  jsonMode?: boolean
) {
  const formatted: Array<{ role: 'system' | 'user' | 'assistant'; content: any }> = [
    {
      role: 'system',
      content: jsonMode
        ? `${systemInstruction}\nCRITICAL: Respond with strictly valid JSON only (no markdown fences).`
        : systemInstruction,
    },
  ];

  messages.forEach((msg, idx) => {
    const isLastUser = idx === messages.length - 1 && msg.role === 'user';
    let textContent = msg.content;
    if (isLastUser && attachments && attachments.length > 0) {
      for (const att of attachments) {
        if (att.extractedText) {
          textContent += `\n\n[Attached Document: ${att.fileName}]\n${att.extractedText.slice(0, 25000)}`;
        }
      }
    }
    formatted.push({
      role: msg.role === 'assistant' ? 'assistant' : 'user',
      content: textContent,
    });
  });

  return formatted;
}

interface OpenAiCompatConfig {
  provider: 'deepseek' | 'groq' | 'openai';
  apiKey: string | null;
  envHint: string;
  baseUrl: string;
  model: string;
}

function getOpenAiCompatConfig(
  provider: 'deepseek' | 'groq' | 'openai',
  opts: AiRouterRequest
): OpenAiCompatConfig {
  if (provider === 'deepseek') {
    return {
      provider,
      apiKey: getDeepSeekApiKey(),
      envHint: 'DEEPSEEK_API_KEY',
      baseUrl: (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, ''),
      model: resolveDeepSeekModel(opts.deepseekModel),
    };
  }
  if (provider === 'groq') {
    return {
      provider,
      apiKey: getGroqApiKey(),
      envHint: 'GROQ_API_KEY',
      baseUrl: (process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/+$/, ''),
      model: resolveGroqModel(opts.groqModel),
    };
  }
  return {
    provider,
    apiKey: getOpenAiApiKey(),
    envHint: 'OPENAI_API_KEY',
    baseUrl: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, ''),
    model: resolveOpenAiModel(opts.openaiModel),
  };
}

async function generateOpenAiCompatible(
  provider: 'deepseek' | 'groq' | 'openai',
  opts: AiRouterRequest
): Promise<{
  content: string;
  model: string;
  citations: AiCitation[];
  tokensUsed?: number;
}> {
  const cfg = getOpenAiCompatConfig(provider, opts);
  if (!cfg.apiKey) {
    throw new AiProviderError(`${cfg.envHint} is not configured.`, {
      code: 'AI_NOT_CONFIGURED',
      status: 503,
      provider,
      retryable: false,
    });
  }

  const timeoutMs = opts.timeoutMs || Number(process.env.AI_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;
  const { signal, cleanup } = buildCombinedSignal(timeoutMs, opts.signal);

  const payload: any = {
    model: cfg.model,
    messages: buildOpenAiCompatibleMessages(opts.messages, opts.systemInstruction, opts.attachments, opts.jsonMode),
    temperature: opts.jsonMode ? 0.2 : 0.7,
    max_tokens: opts.maxTokens || 3500,
    stream: false,
  };
  if (opts.jsonMode) {
    payload.response_format = { type: 'json_object' };
  }

  try {
    const response = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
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
        // keep text
      }
      const err: any = new Error(`${getProviderDisplayName(provider)} API error (${response.status}): ${sanitizeAiErrorText(msg)}`);
      err.status = response.status;
      throw err;
    }

    const json: any = await response.json();
    const content = String(json.choices?.[0]?.message?.content || '').trim();
    if (!content) {
      throw new Error(`${getProviderDisplayName(provider)} returned an empty completion.`);
    }

    return {
      content,
      model: String(json.model || cfg.model),
      citations: opts.webSearch ? extractTextCitations(content) : [],
      tokensUsed: typeof json.usage?.total_tokens === 'number' ? json.usage.total_tokens : undefined,
    };
  } catch (err) {
    throw classifyProviderError(provider, err, opts.signal);
  } finally {
    cleanup();
  }
}

async function streamOpenAiCompatible(
  provider: 'deepseek' | 'groq' | 'openai',
  opts: AiRouterRequest,
  onChunk: (delta: string) => void
): Promise<{
  content: string;
  model: string;
  citations: AiCitation[];
  tokensUsed?: number;
}> {
  const cfg = getOpenAiCompatConfig(provider, opts);
  if (!cfg.apiKey) {
    throw new AiProviderError(`${cfg.envHint} is not configured.`, {
      code: 'AI_NOT_CONFIGURED',
      status: 503,
      provider,
      retryable: false,
    });
  }

  const timeoutMs = opts.timeoutMs || Number(process.env.AI_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;
  const { signal, cleanup } = buildCombinedSignal(timeoutMs, opts.signal);

  const payload = {
    model: cfg.model,
    messages: buildOpenAiCompatibleMessages(opts.messages, opts.systemInstruction, opts.attachments),
    temperature: 0.7,
    max_tokens: opts.maxTokens || 3500,
    stream: true,
  };

  try {
    const response = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!response.ok || !response.body) {
      const errText = await response.text().catch(() => '');
      const err: any = new Error(`${getProviderDisplayName(provider)} stream error (${response.status}): ${sanitizeAiErrorText(errText)}`);
      err.status = response.status || 502;
      throw err;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullText = '';
    let resolvedModel = cfg.model;
    let tokensUsed: number | undefined;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let sepIndex = buffer.indexOf('\n\n');
      while (sepIndex !== -1) {
        const eventBlock = buffer.slice(0, sepIndex).trim();
        buffer = buffer.slice(sepIndex + 2);
        sepIndex = buffer.indexOf('\n\n');

        if (!eventBlock) continue;
        for (const line of eventBlock.split(/\r?\n/)) {
          if (!line.startsWith('data:')) continue;
          const raw = line.slice(5).trim();
          if (!raw || raw === '[DONE]') continue;

          let parsed: any;
          try {
            parsed = JSON.parse(raw);
          } catch {
            continue;
          }

          if (parsed.model) resolvedModel = String(parsed.model);
          if (typeof parsed.usage?.total_tokens === 'number') {
            tokensUsed = parsed.usage.total_tokens;
          }
          const delta = parsed.choices?.[0]?.delta?.content;
          if (typeof delta === 'string' && delta.length > 0) {
            fullText += delta;
            onChunk(delta);
          }
        }
      }
    }

    const trimmed = fullText.trim();
    if (!trimmed) {
      throw new Error(`${getProviderDisplayName(provider)} stream finished with empty response.`);
    }

    return {
      content: trimmed,
      model: resolvedModel,
      citations: opts.webSearch ? extractTextCitations(trimmed) : [],
      tokensUsed,
    };
  } catch (err) {
    throw classifyProviderError(provider, err, opts.signal);
  } finally {
    cleanup();
  }
}

export const generateWithDeepSeek = (opts: AiRouterRequest) => generateOpenAiCompatible('deepseek', opts);
export const streamWithDeepSeek = (opts: AiRouterRequest, onChunk: (d: string) => void) =>
  streamOpenAiCompatible('deepseek', opts, onChunk);

export const generateWithGroq = (opts: AiRouterRequest) => generateOpenAiCompatible('groq', opts);
export const streamWithGroq = (opts: AiRouterRequest, onChunk: (d: string) => void) =>
  streamOpenAiCompatible('groq', opts, onChunk);

export const generateWithOpenAi = (opts: AiRouterRequest) => generateOpenAiCompatible('openai', opts);
export const streamWithOpenAi = (opts: AiRouterRequest, onChunk: (d: string) => void) =>
  streamOpenAiCompatible('openai', opts, onChunk);

// ======================================================================
// 3. SMART MULTI-PROVIDER ROUTER + CIRCUIT BREAKER (No Infinite Retries)
// ======================================================================

export function getProviderChain(
  primaryOverride?: AiProviderId,
  fallbackOverride?: AiProviderId,
  opts?: {
    providerPriority?: AiProviderId[];
    enabledProviders?: Partial<Record<AiProviderId, boolean>>;
    includeCircuitOpen?: boolean;
  }
): AiProviderId[] {
  const ordered: AiProviderId[] = [];
  const pushUnique = (p?: AiProviderId) => {
    if (p && ALL_AI_PROVIDERS.includes(p) && !ordered.includes(p)) {
      ordered.push(p);
    }
  };

  if (Array.isArray(opts?.providerPriority) && opts.providerPriority.length > 0) {
    opts.providerPriority.forEach(pushUnique);
  } else {
    pushUnique(resolveConfiguredProvider(process.env.AI_PRIMARY_PROVIDER || primaryOverride, 'gemini'));
    pushUnique(resolveConfiguredProvider(process.env.AI_FALLBACK_PROVIDER || fallbackOverride, 'deepseek'));
    if (process.env.AI_TERTIARY_PROVIDER) {
      pushUnique(resolveConfiguredProvider(process.env.AI_TERTIARY_PROVIDER, 'groq'));
    }
  }
  for (const extra of ALL_AI_PROVIDERS) pushUnique(extra);

  return ordered.filter((p) => {
    if (!isProviderConfigured(p)) return false;
    if (opts?.enabledProviders && opts.enabledProviders[p] === false) return false;
    if (!opts?.includeCircuitOpen && isProviderCircuitOpen(p)) return false;
    return true;
  });
}

function buildAllUnavailableError(configuredChain: AiProviderId[], lastErr?: AiProviderError): AiProviderError {
  const errorCodes = configuredChain
    .map((p) => telemetryMap[p].lastErrorCode)
    .filter((c): c is AiErrorCode => Boolean(c));

  const hasCreditsError =
    lastErr?.code === 'AI_INSUFFICIENT_BALANCE' ||
    errorCodes.includes('AI_INSUFFICIENT_BALANCE');

  const onlyRegionAndBilling =
    errorCodes.length > 0 &&
    errorCodes.every((c) => c === 'AI_UNSUPPORTED_REGION' || c === 'AI_INSUFFICIENT_BALANCE');

  const studentMessage = hasCreditsError && (onlyRegionAndBilling || errorCodes.length <= 2)
    ? 'AI service is temporarily unavailable because the configured provider has insufficient credits.'
    : 'KAMPUS AI is temporarily unavailable. Please try again shortly.';

  const code: AiErrorCode = lastErr?.code === 'AI_INSUFFICIENT_BALANCE'
    ? 'AI_INSUFFICIENT_BALANCE'
    : 'AI_ALL_PROVIDERS_UNAVAILABLE';

  return new AiProviderError(
    `All configured AI providers unavailable (${configuredChain.join(', ')}).`,
    {
      code,
      status: lastErr?.status || 503,
      provider: lastErr?.provider || 'router',
      retryable: false,
      studentMessage,
    }
  );
}

export async function routeAiGeneration(opts: AiRouterRequest): Promise<AiRouterResult> {
  const configuredChain = getProviderChain(opts.primaryProvider, opts.fallbackProvider, {
    providerPriority: opts.providerPriority,
    enabledProviders: opts.enabledProviders,
    includeCircuitOpen: true,
  });

  if (configuredChain.length === 0) {
    throw new AiProviderError(
      'No enabled AI provider API keys are configured on the server.',
      {
        code: 'AI_NOT_CONFIGURED',
        status: 503,
        provider: 'router',
        retryable: false,
      }
    );
  }

  const healthyChain = opts.bypassCircuitBreaker
    ? configuredChain
    : configuredChain.filter((p) => !isProviderCircuitOpen(p));

  if (healthyChain.length === 0) {
    throw buildAllUnavailableError(configuredChain);
  }

  const runOne = async (p: AiProviderId) => {
    if (p === 'gemini') return generateWithGemini(opts);
    return generateOpenAiCompatible(p, opts);
  };

  const start = Date.now();
  const initialProvider = healthyChain[0];
  let lastError: AiProviderError | undefined;

  for (let i = 0; i < healthyChain.length; i++) {
    const provider = healthyChain[i];
    const attemptStart = Date.now();
    try {
      const res = await runOne(provider);
      const attemptMs = Date.now() - attemptStart;
      recordProviderSuccess(provider, attemptMs, res.tokensUsed);
      return {
        content: res.content,
        provider,
        model: res.model,
        fallbackUsed: i > 0,
        fallbackFrom: i > 0 ? initialProvider : undefined,
        citations: res.citations,
        tokensUsed: res.tokensUsed,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      const classified = classifyProviderError(provider, err, opts.signal);
      recordProviderFailure(provider, classified, Date.now() - attemptStart);
      lastError = classified;

      if (classified.code === 'AI_ABORTED' || !classified.retryable) {
        throw classified;
      }

      if (i + 1 < healthyChain.length) {
        console.warn(
          `[KAMPUS AI Router] ${provider} failed [${classified.code}]; falling back to ${healthyChain[i + 1]}.`
        );
      }
    }
  }

  throw buildAllUnavailableError(configuredChain, lastError);
}

export async function routeAiStream(
  opts: AiRouterRequest,
  onChunk: (delta: string) => void,
  onStatus?: (evt: AiStreamStatusEvent) => void
): Promise<AiRouterResult> {
  const configuredChain = getProviderChain(opts.primaryProvider, opts.fallbackProvider, {
    providerPriority: opts.providerPriority,
    enabledProviders: opts.enabledProviders,
    includeCircuitOpen: true,
  });

  if (configuredChain.length === 0) {
    throw new AiProviderError(
      'No enabled AI provider API keys are configured on the server.',
      {
        code: 'AI_NOT_CONFIGURED',
        status: 503,
        provider: 'router',
        retryable: false,
      }
    );
  }

  const healthyChain = opts.bypassCircuitBreaker
    ? configuredChain
    : configuredChain.filter((p) => !isProviderCircuitOpen(p));

  if (healthyChain.length === 0) {
    throw buildAllUnavailableError(configuredChain);
  }

  const runStreamOne = async (p: AiProviderId, emit: (d: string) => void) => {
    if (p === 'gemini') return streamWithGemini(opts, emit);
    return streamOpenAiCompatible(p, opts, emit);
  };

  const start = Date.now();
  const initialProvider = healthyChain[0];
  let lastError: AiProviderError | undefined;

  for (let i = 0; i < healthyChain.length; i++) {
    const provider = healthyChain[i];
    const attemptStart = Date.now();
    let emittedChunks = false;

    onStatus?.({
      stage: i === 0 ? 'connecting' : 'switching',
      provider,
      fromProvider: i > 0 ? healthyChain[i - 1] : undefined,
      message: i === 0
        ? `Connecting to ${getProviderDisplayName(provider)}...`
        : 'Switching AI provider...',
    });

    try {
      const res = await runStreamOne(provider, (delta) => {
        if (!emittedChunks) {
          emittedChunks = true;
          onStatus?.({
            stage: 'streaming',
            provider,
            message: `${getProviderDisplayName(provider)} is responding...`,
          });
        }
        onChunk(delta);
      });

      const attemptMs = Date.now() - attemptStart;
      recordProviderSuccess(provider, attemptMs, res.tokensUsed);
      return {
        content: res.content,
        provider,
        model: res.model,
        fallbackUsed: i > 0,
        fallbackFrom: i > 0 ? initialProvider : undefined,
        citations: res.citations,
        tokensUsed: res.tokensUsed,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      const classified = classifyProviderError(provider, err, opts.signal);
      recordProviderFailure(provider, classified, Date.now() - attemptStart);
      lastError = classified;

      // Never splice partial primary stream into a fallback stream mid-response
      if (emittedChunks || classified.code === 'AI_ABORTED' || !classified.retryable) {
        throw classified;
      }

      if (i + 1 < healthyChain.length) {
        console.warn(
          `[KAMPUS AI Stream Router] ${provider} failed before first chunk [${classified.code}]; switching to ${healthyChain[i + 1]}.`
        );
        onStatus?.({
          stage: 'switching',
          provider: healthyChain[i + 1],
          fromProvider: provider,
          message: 'Your primary AI service is temporarily unavailable. Connecting to an alternative AI service...',
        });
      }
    }
  }

  throw buildAllUnavailableError(configuredChain, lastError);
}

// ======================================================================
// 4. DIAGNOSTICS & REAL PROVIDER CONNECTIVITY TEST
// ======================================================================

export async function testProviderConnection(
  provider: AiProviderId,
  modelOverride?: string
): Promise<{
  ok: boolean;
  provider: AiProviderId;
  model: string;
  status: 'healthy' | 'degraded' | 'unavailable' | 'unconfigured';
  latencyMs: number;
  errorCode?: AiErrorCode;
  safeMessage: string;
}> {
  const model =
    provider === 'gemini'
      ? resolveGeminiModel(modelOverride)
      : provider === 'deepseek'
        ? resolveDeepSeekModel(modelOverride)
        : provider === 'groq'
          ? resolveGroqModel(modelOverride)
          : resolveOpenAiModel(modelOverride);

  if (!isProviderConfigured(provider)) {
    return {
      ok: false,
      provider,
      model,
      status: 'unconfigured',
      latencyMs: 0,
      errorCode: 'AI_NOT_CONFIGURED',
      safeMessage: `${getProviderDisplayName(provider)} API key is not configured on the server.`,
    };
  }

  resetProviderCircuit(provider);
  const start = Date.now();
  try {
    const req: AiRouterRequest = {
      messages: [{ role: 'user', content: 'Reply with the single word OK.' }],
      systemInstruction: 'Reply concisely with OK.',
      timeoutMs: 12000,
      maxTokens: 16,
      geminiModel: provider === 'gemini' ? model : undefined,
      deepseekModel: provider === 'deepseek' ? model : undefined,
      groqModel: provider === 'groq' ? model : undefined,
      openaiModel: provider === 'openai' ? model : undefined,
    };

    const res =
      provider === 'gemini'
        ? await generateWithGemini(req)
        : await generateOpenAiCompatible(provider, req);

    const latencyMs = Date.now() - start;
    recordProviderSuccess(provider, latencyMs, res.tokensUsed);
    return {
      ok: true,
      provider,
      model: res.model,
      status: 'healthy',
      latencyMs,
      safeMessage: `${getProviderDisplayName(provider)} connected (${res.model}) in ${latencyMs}ms.`,
    };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const classified = classifyProviderError(provider, err);
    recordProviderFailure(provider, classified, latencyMs);
    return {
      ok: false,
      provider,
      model,
      status: classified.code === 'AI_RATE_LIMIT' ? 'degraded' : 'unavailable',
      latencyMs,
      errorCode: classified.code,
      safeMessage: classified.studentMessage,
    };
  }
}

export function getAiRouterDiagnostics(opts?: {
  enabledProviders?: Partial<Record<AiProviderId, boolean>>;
  providerPriority?: AiProviderId[];
  models?: Partial<Record<AiProviderId, string>>;
}) {
  const configuredPriority = getProviderChain(undefined, undefined, {
    providerPriority: opts?.providerPriority,
    enabledProviders: opts?.enabledProviders,
    includeCircuitOpen: true,
  });
  const operationalChain = getProviderChain(undefined, undefined, {
    providerPriority: opts?.providerPriority,
    enabledProviders: opts?.enabledProviders,
    includeCircuitOpen: false,
  });

  const primaryProvider = operationalChain[0] || configuredPriority[0] || resolveConfiguredProvider(process.env.AI_PRIMARY_PROVIDER, 'gemini');
  const fallbackProvider = operationalChain[1] || configuredPriority[1] || resolveConfiguredProvider(process.env.AI_FALLBACK_PROVIDER, 'deepseek');

  const providerDetails = (id: AiProviderId) => {
    const configured = isProviderConfigured(id);
    const enabled = opts?.enabledProviders ? opts.enabledProviders[id] !== false : true;
    const open = isProviderCircuitOpen(id);
    const t = telemetryMap[id];
    const model =
      id === 'gemini'
        ? resolveGeminiModel(opts?.models?.gemini)
        : id === 'deepseek'
          ? resolveDeepSeekModel(opts?.models?.deepseek)
          : id === 'groq'
            ? resolveGroqModel(opts?.models?.groq)
            : resolveOpenAiModel(opts?.models?.openai);

    const status = !configured
      ? 'unconfigured'
      : !enabled
        ? 'disabled'
        : open
          ? t.lastErrorCode === 'AI_RATE_LIMIT'
            ? 'degraded'
            : 'unavailable'
          : 'healthy';

    return {
      id,
      name: getProviderDisplayName(id),
      configured,
      enabled,
      operational: configured && enabled && !open,
      circuitOpen: open,
      circuitOpenUntil: t.circuitOpenUntil ? new Date(t.circuitOpenUntil).toISOString() : null,
      status,
      model,
      stats: {
        requests: t.requests,
        successes: t.successes,
        failures: t.failures,
        avgLatencyMs: t.requests > 0 ? Math.round(t.totalLatencyMs / t.requests) : null,
        lastLatencyMs: t.lastLatencyMs,
        tokensUsed: t.tokensUsed,
      },
      lastErrorCode: t.lastErrorCode,
      lastSafeError: t.lastSafeError,
      lastFailureAt: t.lastFailureAt,
      lastSuccessAt: t.lastSuccessAt,
    };
  };

  return {
    primaryProvider,
    fallbackProvider,
    operationalCount: operationalChain.length,
    configuredCount: configuredPriority.length,
    fallbackEnabled: operationalChain.length > 1 || configuredPriority.length > 1,
    priorityOrder: opts?.providerPriority || [...ALL_AI_PROVIDERS],
    providers: {
      gemini: providerDetails('gemini'),
      deepseek: providerDetails('deepseek'),
      groq: providerDetails('groq'),
      openai: providerDetails('openai'),
    },
  };
}
