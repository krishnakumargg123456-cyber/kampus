import type { Express, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import JSZip from 'jszip';
import { extractAuthenticatedUserId, requireVerifiedAdmin } from './middleware/auth.ts';
import { isDatabaseConnected, query } from '../database/db.ts';
import {
  ALL_AI_PROVIDERS,
  AiProviderError,
  getAiRouterDiagnostics,
  getDeepSeekApiKey,
  getGeminiApiKey,
  getGroqApiKey,
  getOpenAiApiKey,
  resetAllProviderCircuits,
  resetProviderCircuit,
  resolveConfiguredProvider,
  resolveDeepSeekModel,
  resolveGeminiModel,
  resolveGroqModel,
  resolveOpenAiModel,
  routeAiGeneration,
  routeAiStream,
  sanitizeAiErrorText,
  testProviderConnection,
  type AiCitation,
  type AiProviderId,
} from './aiProviderRouter.ts';

export type { AiCitation };

export interface AiAttachmentRecord {
  id: string;
  fileName: string;
  kind: 'pdf' | 'docx' | 'pptx' | 'text' | 'image' | 'studyhub';
  mimeType: string;
  sizeBytes?: number;
  extractedText?: string;
  base64Data?: string;
}

export interface AiMessageRecord {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  provider?: AiProviderId | 'system';
  model?: string;
  fallbackUsed?: boolean;
  fallbackFrom?: AiProviderId;
  mode?: 'normal' | 'study';
  webSearch?: boolean;
  citations?: AiCitation[];
  attachments?: AiAttachmentRecord[];
  tokensUsed?: number;
  createdAt: string;
}

export interface AiConversationRecord {
  id: string;
  userId: string;
  title: string;
  mode: 'normal' | 'study';
  webSearchEnabled: boolean;
  modelPreference?: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  lastMessageSnippet?: string;
}

export interface AiDatabase {
  conversations: Record<string, AiConversationRecord>;
  messages: Record<string, AiMessageRecord[]>; // keyed by conversationId
  usageByUser: Record<string, { requestsToday: number; tokensToday: number; lastDate: string }>;
  feedback: Array<{
    id: string;
    messageId: string;
    userId: string;
    rating: 'up' | 'down';
    comment?: string;
    createdAt: string;
  }>;
  settings: {
    aiEnabled: boolean;
    defaultProvider: AiProviderId;
    fallbackProvider: AiProviderId;
    providerPriority: AiProviderId[];
    enabledProviders: Record<AiProviderId, boolean>;
    openaiModel: string;
    geminiModel: string;
    deepseekModel: string;
    groqModel: string;
    timeoutMs: number;
    webSearchEnabled: boolean;
    studyModeEnabled: boolean;
    dailyLimitPerUser: number;
    emergencyShutdown: boolean;
  };
}

const DB_PATH = path.join(process.cwd(), '.kampus_ai_db.json');
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_CONTEXT_MESSAGES = 24;
const MAX_PROMPT_CHARS = 32000;

function normalizePriorityOrder(raw?: unknown, fallbackPrimary: AiProviderId = 'gemini', fallbackSecondary: AiProviderId = 'deepseek'): AiProviderId[] {
  const ordered: AiProviderId[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const p = String(item || '').trim().toLowerCase() as AiProviderId;
      if (ALL_AI_PROVIDERS.includes(p) && !ordered.includes(p)) ordered.push(p);
    }
  }
  if (!ordered.includes(fallbackPrimary)) ordered.unshift(fallbackPrimary);
  if (fallbackSecondary !== fallbackPrimary && !ordered.includes(fallbackSecondary)) ordered.push(fallbackSecondary);
  for (const p of ALL_AI_PROVIDERS) {
    if (!ordered.includes(p)) ordered.push(p);
  }
  return ordered;
}

// ----------------------------------------------------------------------
// DATABASE PERSISTENCE HELPERS
// ----------------------------------------------------------------------

function defaultAiDatabase(): AiDatabase {
  const defaultProvider = resolveConfiguredProvider(process.env.AI_PRIMARY_PROVIDER, 'gemini');
  const fallbackProvider = resolveConfiguredProvider(process.env.AI_FALLBACK_PROVIDER, 'deepseek');
  return {
    conversations: {},
    messages: {},
    usageByUser: {},
    feedback: [],
    settings: {
      aiEnabled: true,
      defaultProvider,
      fallbackProvider,
      providerPriority: normalizePriorityOrder(undefined, defaultProvider, fallbackProvider),
      enabledProviders: {
        gemini: true,
        deepseek: true,
        groq: true,
        openai: true,
      },
      openaiModel: resolveOpenAiModel(),
      geminiModel: resolveGeminiModel(),
      deepseekModel: resolveDeepSeekModel(),
      groqModel: resolveGroqModel(),
      timeoutMs: Number(process.env.AI_TIMEOUT_MS) || 22000,
      webSearchEnabled: true,
      studyModeEnabled: true,
      dailyLimitPerUser: 100,
      emergencyShutdown: false,
    },
  };
}

function loadAiDatabase(): AiDatabase {
  const base = defaultAiDatabase();
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      const defaultProvider = process.env.AI_PRIMARY_PROVIDER
        ? resolveConfiguredProvider(process.env.AI_PRIMARY_PROVIDER, 'gemini')
        : resolveConfiguredProvider(parsed.settings?.defaultProvider, 'gemini');
      const fallbackProvider = process.env.AI_FALLBACK_PROVIDER
        ? resolveConfiguredProvider(process.env.AI_FALLBACK_PROVIDER, 'deepseek')
        : resolveConfiguredProvider(parsed.settings?.fallbackProvider, 'deepseek');
      return {
        conversations: parsed.conversations || {},
        messages: parsed.messages || {},
        usageByUser: parsed.usageByUser || {},
        feedback: parsed.feedback || [],
        settings: {
          aiEnabled: parsed.settings?.aiEnabled ?? true,
          defaultProvider,
          fallbackProvider,
          providerPriority: normalizePriorityOrder(parsed.settings?.providerPriority, defaultProvider, fallbackProvider),
          enabledProviders: {
            gemini: parsed.settings?.enabledProviders?.gemini ?? true,
            deepseek: parsed.settings?.enabledProviders?.deepseek ?? true,
            groq: parsed.settings?.enabledProviders?.groq ?? true,
            openai: parsed.settings?.enabledProviders?.openai ?? true,
          },
          openaiModel: resolveOpenAiModel(parsed.settings?.openaiModel),
          geminiModel: process.env.GEMINI_MODEL
            ? resolveGeminiModel(process.env.GEMINI_MODEL)
            : resolveGeminiModel(parsed.settings?.geminiModel === 'gemini-2.5-flash' ? undefined : parsed.settings?.geminiModel),
          deepseekModel: resolveDeepSeekModel(parsed.settings?.deepseekModel),
          groqModel: resolveGroqModel(parsed.settings?.groqModel),
          timeoutMs: Math.min(60000, Math.max(5000, Number(parsed.settings?.timeoutMs || base.settings.timeoutMs))),
          webSearchEnabled: parsed.settings?.webSearchEnabled ?? true,
          studyModeEnabled: parsed.settings?.studyModeEnabled ?? true,
          dailyLimitPerUser: parsed.settings?.dailyLimitPerUser || 100,
          emergencyShutdown: parsed.settings?.emergencyShutdown ?? false,
        },
      };
    }
  } catch (err) {
    console.warn('[KAMPUS AI DB] Failed to parse database, initializing fresh store:', err);
  }

  saveAiDatabase(base);
  return base;
}

function saveAiDatabase(db: AiDatabase): void {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
    if (isDatabaseConnected()) {
      const serialized = JSON.stringify(db);
      const checksum = crypto.createHash('sha256').update(serialized).digest('hex');
      const count = Object.keys(db.conversations).length;
      void query(
        `INSERT INTO module_state (module_key, state, version, checksum, record_count, updated_at)
         VALUES ('kampus_ai', $1::jsonb, 1, $2, $3, NOW())
         ON CONFLICT (module_key) DO UPDATE SET
           state = EXCLUDED.state,
           version = module_state.version + 1,
           checksum = EXCLUDED.checksum,
           record_count = EXCLUDED.record_count,
           updated_at = NOW()`,
        [serialized, checksum, count]
      ).catch(() => {});
    }
  } catch (err) {
    console.error('[KAMPUS AI DB] Error saving database:', err);
  }
}

// ----------------------------------------------------------------------
// USER AUTHENTICATION & USAGE TRACKING
// ----------------------------------------------------------------------

export function getAuthenticatedUserId(req: Request): string {
  return extractAuthenticatedUserId(req, '');
}

function requireAiUserId(req: Request, res: Response): string | null {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    res.status(401).json({
      success: false,
      code: 'AUTH_REQUIRED',
      message: 'Authentication required. Please sign in to use KAMPUS AI.',
    });
    return null;
  }
  return userId;
}

function checkAndIncrementUsage(db: AiDatabase, userId: string, limit: number): { allowed: boolean; remaining: number } {
  const today = new Date().toISOString().split('T')[0];
  if (!db.usageByUser[userId] || db.usageByUser[userId].lastDate !== today) {
    db.usageByUser[userId] = {
      requestsToday: 0,
      tokensToday: 0,
      lastDate: today,
    };
  }

  const usage = db.usageByUser[userId];
  if (usage.requestsToday >= limit) {
    return { allowed: false, remaining: 0 };
  }

  usage.requestsToday += 1;
  return { allowed: true, remaining: limit - usage.requestsToday };
}

// ----------------------------------------------------------------------
// PROMPT & ADAPTER HELPERS
// ----------------------------------------------------------------------

function buildAdminDiagnosticsPayload(db: AiDatabase) {
  return getAiRouterDiagnostics({
    enabledProviders: db.settings.enabledProviders,
    providerPriority: db.settings.providerPriority,
    models: {
      gemini: db.settings.geminiModel,
      deepseek: db.settings.deepseekModel,
      groq: db.settings.groqModel,
      openai: db.settings.openaiModel,
    },
  });
}

export function getKampusAiAdminSnapshot() {
  const db = loadAiDatabase();
  const diagnostics = buildAdminDiagnosticsPayload(db);
  return {
    settings: db.settings,
    diagnostics,
    stats: {
      totalConversations: Object.keys(db.conversations).length,
      totalMessages: Object.values(db.messages).reduce((acc, curr) => acc + curr.length, 0),
      feedbackCount: db.feedback.length,
    },
  };
}

export function updateKampusAiAdminSettings(patch: Record<string, any>) {
  const db = loadAiDatabase();
  if (patch.aiEnabled !== undefined) db.settings.aiEnabled = Boolean(patch.aiEnabled);
  if (patch.defaultProvider && ALL_AI_PROVIDERS.includes(patch.defaultProvider)) {
    db.settings.defaultProvider = patch.defaultProvider;
  }
  if (patch.fallbackProvider && ALL_AI_PROVIDERS.includes(patch.fallbackProvider)) {
    db.settings.fallbackProvider = patch.fallbackProvider;
  }
  if (Array.isArray(patch.providerPriority)) {
    db.settings.providerPriority = normalizePriorityOrder(
      patch.providerPriority,
      db.settings.defaultProvider,
      db.settings.fallbackProvider
    );
    db.settings.defaultProvider = db.settings.providerPriority[0] || db.settings.defaultProvider;
    db.settings.fallbackProvider = db.settings.providerPriority[1] || db.settings.fallbackProvider;
  }
  if (patch.enabledProviders && typeof patch.enabledProviders === 'object') {
    for (const p of ALL_AI_PROVIDERS) {
      if (patch.enabledProviders[p] !== undefined) {
        const nextEnabled = Boolean(patch.enabledProviders[p]);
        db.settings.enabledProviders[p] = nextEnabled;
        if (nextEnabled) resetProviderCircuit(p);
      }
    }
  }
  if (patch.openaiModel) db.settings.openaiModel = String(patch.openaiModel).trim();
  if (patch.geminiModel) db.settings.geminiModel = String(patch.geminiModel).trim();
  if (patch.deepseekModel) db.settings.deepseekModel = String(patch.deepseekModel).trim();
  if (patch.groqModel) db.settings.groqModel = String(patch.groqModel).trim();
  if (patch.timeoutMs !== undefined) {
    db.settings.timeoutMs = Math.min(60000, Math.max(5000, Number(patch.timeoutMs)));
  }
  if (patch.webSearchEnabled !== undefined) db.settings.webSearchEnabled = Boolean(patch.webSearchEnabled);
  if (patch.studyModeEnabled !== undefined) db.settings.studyModeEnabled = Boolean(patch.studyModeEnabled);
  if (patch.dailyLimitPerUser !== undefined) {
    db.settings.dailyLimitPerUser = Math.min(1000, Math.max(1, Number(patch.dailyLimitPerUser)));
  }
  if (patch.emergencyShutdown !== undefined) db.settings.emergencyShutdown = Boolean(patch.emergencyShutdown);

  saveAiDatabase(db);
  return getKampusAiAdminSnapshot();
}

export async function testKampusAiAdminProvider(providerId: AiProviderId, modelOverride?: string) {
  const db = loadAiDatabase();
  const configuredModel =
    modelOverride ||
    (providerId === 'gemini'
      ? db.settings.geminiModel
      : providerId === 'deepseek'
        ? db.settings.deepseekModel
        : providerId === 'groq'
          ? db.settings.groqModel
          : db.settings.openaiModel);

  const check = await testProviderConnection(providerId, configuredModel);
  return {
    check,
    snapshot: getKampusAiAdminSnapshot(),
  };
}

export function resetKampusAiCircuits(providerId?: AiProviderId) {
  if (providerId && ALL_AI_PROVIDERS.includes(providerId)) {
    resetProviderCircuit(providerId);
  } else {
    resetAllProviderCircuits();
  }
  return getKampusAiAdminSnapshot();
}

function getOpenAiKey(): string | null {
  return getOpenAiApiKey();
}

// ----------------------------------------------------------------------
// DOCUMENT EXTRACTION UTILITIES
// ----------------------------------------------------------------------

function stripXmlTags(xml: string): string {
  return xml
    .replace(/<w:p[^>]*>/g, '\n')
    .replace(/<a:p[^>]*>/g, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function validateFileHeader(buffer: Buffer, ext: string): boolean {
  if (buffer.length === 0) return false;
  if (ext === '.pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (ext === '.docx' || ext === '.pptx') {
    return buffer[0] === 0x50 && buffer[1] === 0x4b;
  }
  if (ext === '.png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8;
  }
  if (ext === '.webp') {
    return buffer.subarray(0, 4).toString('ascii') === 'RIFF';
  }
  return true;
}

// ----------------------------------------------------------------------
// PROMPT BUILDER FOR NORMAL & STUDY MODES
// ----------------------------------------------------------------------

function buildSystemInstruction(mode: 'normal' | 'study', webSearch: boolean, studentContext?: string): string {
  const base = [
    'You are KAMPUS AI, a world-class academic intelligence workspace for Indian college, university, and competitive exam students.',
    `Student Context: ${studentContext || 'Dedicated university scholar'}.`,
    'Always format answers beautifully with Markdown: clear headings (##, ###), bullet lists, bold highlights, LaTeX formulas where appropriate ($formula$), and code blocks with syntax highlighting.',
  ];

  if (webSearch) {
    base.push(
      'Live Web Search is active for this inquiry. Verify current data, statistics, syllabus revisions, or recent developments.',
      'Explicitly cite your sources with domain names or titles so the student can verify findings.'
    );
  }

  if (mode === 'study') {
    base.push(
      '=== STUDY MODE ACTIVE ===',
      'Adopt the role of an elite academic mentor and university professor:',
      '1. Step-by-Step Clarity: Break down complex topics into intuitive, bite-sized stages.',
      '2. Real-World Student Analogy: Provide a relatable physical or engineering intuition before diving into technical details.',
      '3. Core Formulations & Derivations: Explain the "why" and "how", not just final results.',
      '4. Common Exam Traps: Point out common misconceptions, edge-cases, or calculation pitfalls students frequently lose marks on.',
      '5. Active Recall Check: Conclude with 2 brief self-assessment questions or MCQs to test comprehension.'
    );
  } else {
    base.push(
      'Provide concise, accurate, and direct responses. Emphasize clarity and academic rigor without unnecessary verbosity.'
    );
  }

  return base.join('\n\n');
}

// ----------------------------------------------------------------------
// MAIN BACKEND REGISTRATION FUNCTION
// ----------------------------------------------------------------------

export function registerKampusAiBackend(app: Express): void {
  // Hydrate from PostgreSQL once at boot if local JSON file is not yet initialized
  if (isDatabaseConnected() && !fs.existsSync(DB_PATH)) {
    void query(`SELECT state FROM module_state WHERE module_key = 'kampus_ai'`)
      .then((res) => {
        if (res.rows[0]?.state) {
          fs.writeFileSync(DB_PATH, JSON.stringify(res.rows[0].state, null, 2), 'utf8');
        }
      })
      .catch(() => {});
  }

  // 1. AI STATUS & HEALTH CHECK
  app.get('/api/ai/status', (req: Request, res: Response) => {
    const db = loadAiDatabase();
    const userId = getAuthenticatedUserId(req);
    const today = new Date().toISOString().split('T')[0];
    const userUsage = userId && db.usageByUser[userId]?.lastDate === today ? db.usageByUser[userId].requestsToday : 0;
    const limit = db.settings.dailyLimitPerUser || 100;

    const diag = buildAdminDiagnosticsPayload(db);
    const activeProvider = diag.primaryProvider;
    const isAvailable =
      diag.operationalCount > 0 && db.settings.aiEnabled && !db.settings.emergencyShutdown;

    const activeModel =
      activeProvider === 'gemini'
        ? resolveGeminiModel(db.settings.geminiModel)
        : activeProvider === 'deepseek'
          ? resolveDeepSeekModel(db.settings.deepseekModel)
          : activeProvider === 'groq'
            ? resolveGroqModel(db.settings.groqModel)
            : resolveOpenAiModel(db.settings.openaiModel);

    return res.json({
      success: true,
      available: isAvailable,
      provider: activeProvider,
      model: activeModel,
      primaryProvider: diag.primaryProvider,
      fallbackProvider: diag.fallbackProvider,
      fallbackEnabled: diag.fallbackEnabled,
      priorityOrder: diag.priorityOrder,
      operationalCount: diag.operationalCount,
      configuredCount: diag.configuredCount,
      providers: diag.providers,
      webSearchEnabled: db.settings.webSearchEnabled,
      studyModeEnabled: db.settings.studyModeEnabled,
      maxUploadBytes: MAX_UPLOAD_BYTES,
      supportedFormats: ['.pdf', '.docx', '.pptx', '.txt', '.png', '.jpg', '.jpeg', '.webp'],
      userQuota: {
        requestsToday: userUsage,
        dailyLimit: limit,
        remaining: Math.max(0, limit - userUsage),
      },
      message: isAvailable
        ? `KAMPUS AI online (${activeProvider} active${diag.fallbackEnabled ? `, ${diag.fallbackProvider} fallback` : ''}).`
        : diag.configuredCount === 0
          ? 'AI service credentials pending configuration.'
          : 'KAMPUS AI is temporarily unavailable. Please try again shortly.',
    });
  });

  // 2. CONVERSATIONS & UNIFIED HISTORY (Authenticated)
  app.get('/api/ai/history', (req: Request, res: Response) => {
    const userId = requireAiUserId(req, res);
    if (!userId) return;

    const db = loadAiDatabase();
    const convId = String(req.query.conversationId || '').trim();
    if (convId) {
      const conv = db.conversations[convId];
      if (!conv) {
        return res.status(404).json({ success: false, code: 'CONVERSATION_NOT_FOUND', message: 'Conversation not found.' });
      }
      if (conv.userId !== userId) {
        return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Unauthorized conversation access.' });
      }
      return res.json({
        success: true,
        conversation: conv,
        messages: db.messages[convId] || [],
      });
    }

    const conversations = Object.values(db.conversations)
      .filter((c) => c.userId === userId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    const history = conversations.map((c) => ({
      id: c.id,
      conversationId: c.id,
      title: c.title,
      mode: c.mode,
      messageCount: c.messageCount,
      lastMessageSnippet: c.lastMessageSnippet || '',
      updatedAt: c.updatedAt,
      createdAt: c.createdAt,
    }));

    return res.json({
      success: true,
      conversations,
      history,
    });
  });

  app.get('/api/ai/conversations', (req: Request, res: Response) => {
    const userId = requireAiUserId(req, res);
    if (!userId) return;

    const db = loadAiDatabase();
    const userConvs = Object.values(db.conversations)
      .filter((c) => c.userId === userId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    return res.json({
      success: true,
      conversations: userConvs,
    });
  });

  // 3. CONVERSATIONS: CREATE NEW CONVERSATION
  app.post('/api/ai/conversations', (req: Request, res: Response) => {
    const userId = requireAiUserId(req, res);
    if (!userId) return;

    const db = loadAiDatabase();
    const { title, mode = 'normal', webSearchEnabled = false } = req.body || {};

    const id = 'conv_' + Date.now() + '_' + crypto.randomUUID().slice(0, 6);
    const now = new Date().toISOString();

    const newConv: AiConversationRecord = {
      id,
      userId,
      title: (title || 'New Workspace Chat').trim(),
      mode: mode === 'study' ? 'study' : 'normal',
      webSearchEnabled: Boolean(webSearchEnabled),
      createdAt: now,
      updatedAt: now,
      messageCount: 0,
      lastMessageSnippet: '',
    };

    db.conversations[id] = newConv;
    db.messages[id] = [];
    saveAiDatabase(db);

    return res.json({
      success: true,
      conversation: newConv,
    });
  });

  // 4. CONVERSATIONS: GET SINGLE CONVERSATION WITH FULL MESSAGES
  app.get('/api/ai/conversations/:id', (req: Request, res: Response) => {
    const userId = requireAiUserId(req, res);
    if (!userId) return;

    const db = loadAiDatabase();
    const convId = req.params.id;
    const conv = db.conversations[convId];

    if (!conv) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }
    if (conv.userId !== userId) {
      return res.status(403).json({ success: false, message: 'Unauthorized conversation access.' });
    }

    const messages = db.messages[convId] || [];
    return res.json({
      success: true,
      conversation: conv,
      messages,
    });
  });

  // 5. CONVERSATIONS: UPDATE CONVERSATION METADATA
  app.patch('/api/ai/conversations/:id', (req: Request, res: Response) => {
    const userId = requireAiUserId(req, res);
    if (!userId) return;

    const db = loadAiDatabase();
    const convId = req.params.id;
    const conv = db.conversations[convId];

    if (!conv) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }
    if (conv.userId !== userId) {
      return res.status(403).json({ success: false, message: 'Unauthorized conversation access.' });
    }

    const { title, mode, webSearchEnabled } = req.body || {};
    if (title !== undefined) conv.title = String(title).trim();
    if (mode === 'normal' || mode === 'study') conv.mode = mode;
    if (webSearchEnabled !== undefined) conv.webSearchEnabled = Boolean(webSearchEnabled);
    conv.updatedAt = new Date().toISOString();

    saveAiDatabase(db);
    return res.json({ success: true, conversation: conv });
  });

  // 6. CONVERSATIONS: DELETE CONVERSATION
  app.delete('/api/ai/conversations/:id', (req: Request, res: Response) => {
    const userId = requireAiUserId(req, res);
    if (!userId) return;

    const db = loadAiDatabase();
    const convId = req.params.id;
    const conv = db.conversations[convId];

    if (!conv) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }
    if (conv.userId !== userId) {
      return res.status(403).json({ success: false, message: 'Unauthorized conversation access.' });
    }

    delete db.conversations[convId];
    delete db.messages[convId];
    saveAiDatabase(db);

    return res.json({ success: true, message: 'Conversation deleted successfully.' });
  });

  // 7. MULTI-TURN AI CHAT (PERSISTENT + GEMINI PRIMARY + DEEPSEEK FALLBACK)
  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    const userId = requireAiUserId(req, res);
    if (!userId) return;

    const db = loadAiDatabase();
    const {
      conversationId,
      message,
      messages: clientMessages,
      mode = 'normal',
      webSearch = false,
      attachments = [],
      studentContext = '',
    } = req.body || {};

    if (!db.settings.aiEnabled || db.settings.emergencyShutdown) {
      return res.status(503).json({
        success: false,
        code: 'AI_DISABLED',
        message: 'KAMPUS AI is temporarily disabled for maintenance by administrators.',
      });
    }

    const limit = db.settings.dailyLimitPerUser || 100;
    const usageCheck = checkAndIncrementUsage(db, userId, limit);
    if (!usageCheck.allowed) {
      return res.status(429).json({
        success: false,
        code: 'DAILY_QUOTA_REACHED',
        message: `You have reached your daily quota of ${limit} AI queries. Quota resets at midnight.`,
      });
    }

    let convId = conversationId;
    let conv = convId ? db.conversations[convId] : null;

    if (conv && conv.userId !== userId) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Unauthorized conversation access.' });
    }

    if (!conv) {
      convId = 'conv_' + Date.now() + '_' + crypto.randomUUID().slice(0, 6);
      const now = new Date().toISOString();
      const seedText =
        message ||
        (Array.isArray(clientMessages) && clientMessages.length > 0
          ? String(clientMessages[clientMessages.length - 1]?.content || '')
          : '');
      const initialTitle = seedText ? (seedText.length > 36 ? seedText.slice(0, 36) + '...' : seedText) : 'Workspace Session';
      conv = {
        id: convId,
        userId,
        title: initialTitle,
        mode: mode === 'study' ? 'study' : 'normal',
        webSearchEnabled: Boolean(webSearch),
        createdAt: now,
        updatedAt: now,
        messageCount: 0,
        lastMessageSnippet: '',
      };
      db.conversations[convId] = conv;
      db.messages[convId] = [];
    }

    const existingMessages = db.messages[convId] || [];
    let chatHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [];

    if (Array.isArray(clientMessages) && clientMessages.length > 0) {
      chatHistory = clientMessages.map((m: any) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.content || m.text || ''),
      }));
    } else {
      chatHistory = existingMessages.map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content,
      }));
      if (message) {
        chatHistory.push({ role: 'user', content: String(message) });
      }
    }

    if (chatHistory.length === 0 || !chatHistory[chatHistory.length - 1].content.trim()) {
      return res.status(400).json({ success: false, code: 'EMPTY_PROMPT', message: 'No message prompt provided.' });
    }

    const lastUserPrompt = chatHistory[chatHistory.length - 1].content;
    const now = new Date().toISOString();
    const userMsgRecord: AiMessageRecord = {
      id: 'msg_' + Date.now() + '_u',
      conversationId: convId,
      role: 'user',
      content: lastUserPrompt,
      mode: conv.mode,
      webSearch: Boolean(webSearch),
      attachments,
      createdAt: now,
    };
    db.messages[convId].push(userMsgRecord);

    const systemInstruction = buildSystemInstruction(conv.mode, Boolean(webSearch), studentContext);
    const abortCtrl = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) abortCtrl.abort();
    });

    try {
      const boundedHistory = chatHistory.slice(-MAX_CONTEXT_MESSAGES).map((m) => ({
        role: m.role,
        content: m.content.slice(0, MAX_PROMPT_CHARS),
      }));
      const result = await routeAiGeneration({
        messages: boundedHistory,
        systemInstruction,
        webSearch: Boolean(webSearch),
        attachments,
        primaryProvider: db.settings.defaultProvider,
        fallbackProvider: db.settings.fallbackProvider,
        providerPriority: db.settings.providerPriority,
        enabledProviders: db.settings.enabledProviders,
        geminiModel: db.settings.geminiModel,
        deepseekModel: db.settings.deepseekModel,
        groqModel: db.settings.groqModel,
        openaiModel: db.settings.openaiModel,
        timeoutMs: db.settings.timeoutMs,
        signal: abortCtrl.signal,
      });

      const aiMsgRecord: AiMessageRecord = {
        id: 'msg_' + Date.now() + '_a',
        conversationId: convId,
        role: 'assistant',
        content: result.content,
        provider: result.provider,
        model: result.model,
        fallbackUsed: result.fallbackUsed,
        fallbackFrom: result.fallbackFrom,
        mode: conv.mode,
        webSearch: Boolean(webSearch),
        citations: result.citations,
        tokensUsed: result.tokensUsed,
        createdAt: new Date().toISOString(),
      };

      db.messages[convId].push(aiMsgRecord);
      if (typeof result.tokensUsed === 'number' && db.usageByUser[userId]) {
        db.usageByUser[userId].tokensToday += result.tokensUsed;
      }
      conv.updatedAt = new Date().toISOString();
      conv.messageCount = db.messages[convId].length;
      conv.lastMessageSnippet = result.content.slice(0, 80);
      saveAiDatabase(db);

      return res.json({
        success: true,
        conversationId: convId,
        reply: result.content,
        content: result.content,
        provider: result.provider,
        model: result.model,
        fallbackUsed: result.fallbackUsed,
        fallbackFrom: result.fallbackFrom,
        citations: result.citations,
        tokensUsed: result.tokensUsed,
        latencyMs: result.latencyMs,
        remainingDailyQuota: usageCheck.remaining,
        message: aiMsgRecord,
      });
    } catch (err: any) {
      const status = err instanceof AiProviderError ? err.status : 500;
      const code = err instanceof AiProviderError ? err.code : 'GENERATION_FAILED';
      const internalSafeLog = sanitizeAiErrorText(err?.message || 'Failed to generate AI response.');
      const studentSafeMsg =
        err instanceof AiProviderError
          ? err.studentMessage
          : 'KAMPUS AI is temporarily unavailable. Please try again shortly.';
      console.error(`[KAMPUS AI CHAT ERROR] (${code}):`, internalSafeLog);
      return res.status(status >= 400 && status < 600 ? status : 500).json({
        success: false,
        code,
        message: studentSafeMsg,
      });
    }
  });

  // 8. REAL SSE STREAMING CHAT (/api/ai/chat/stream)
  app.post('/api/ai/chat/stream', async (req: Request, res: Response) => {
    const userId = requireAiUserId(req, res);
    if (!userId) return;

    const db = loadAiDatabase();
    const {
      conversationId,
      message,
      messages: clientMessages,
      mode = 'normal',
      webSearch = false,
      attachments = [],
      studentContext = '',
    } = req.body || {};

    if (!db.settings.aiEnabled || db.settings.emergencyShutdown) {
      return res.status(503).json({
        success: false,
        code: 'AI_DISABLED',
        message: 'KAMPUS AI is temporarily disabled for maintenance.',
      });
    }

    const limit = db.settings.dailyLimitPerUser || 100;
    const usageCheck = checkAndIncrementUsage(db, userId, limit);
    if (!usageCheck.allowed) {
      return res.status(429).json({
        success: false,
        code: 'DAILY_QUOTA_REACHED',
        message: `You have reached your daily quota of ${limit} AI queries. Quota resets at midnight.`,
      });
    }

    let convId = conversationId;
    let conv = convId ? db.conversations[convId] : null;
    if (conv && conv.userId !== userId) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Unauthorized conversation access.' });
    }

    if (!conv) {
      convId = 'conv_' + Date.now() + '_' + crypto.randomUUID().slice(0, 6);
      const now = new Date().toISOString();
      const seedText =
        message ||
        (Array.isArray(clientMessages) && clientMessages.length > 0
          ? String(clientMessages[clientMessages.length - 1]?.content || '')
          : '');
      conv = {
        id: convId,
        userId,
        title: seedText ? (seedText.length > 36 ? seedText.slice(0, 36) + '...' : seedText) : 'Workspace Session',
        mode: mode === 'study' ? 'study' : 'normal',
        webSearchEnabled: Boolean(webSearch),
        createdAt: now,
        updatedAt: now,
        messageCount: 0,
        lastMessageSnippet: '',
      };
      db.conversations[convId] = conv;
      db.messages[convId] = [];
    }

    let chatHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    if (Array.isArray(clientMessages) && clientMessages.length > 0) {
      chatHistory = clientMessages.map((m: any) => ({
        role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
        content: String(m.content || m.text || ''),
      }));
    } else {
      chatHistory = (db.messages[convId] || []).map((m) => ({
        role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
        content: m.content,
      }));
      if (message) {
        chatHistory.push({ role: 'user', content: String(message) });
      }
    }

    if (chatHistory.length === 0 || !chatHistory[chatHistory.length - 1].content.trim()) {
      return res.status(400).json({ success: false, code: 'EMPTY_PROMPT', message: 'No message prompt provided.' });
    }

    const lastPrompt = chatHistory[chatHistory.length - 1].content;
    db.messages[convId].push({
      id: 'msg_' + Date.now() + '_u',
      conversationId: convId,
      role: 'user',
      content: lastPrompt,
      mode: conv.mode,
      webSearch: Boolean(webSearch),
      attachments,
      createdAt: new Date().toISOString(),
    });

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders?.();

    const systemInstruction = buildSystemInstruction(conv.mode, Boolean(webSearch), studentContext);
    const abortCtrl = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) abortCtrl.abort();
    });

    res.write(
      `data: ${JSON.stringify({
        type: 'start',
        conversationId: convId,
        mode: conv.mode,
        webSearch: Boolean(webSearch),
      })}\n\n`
    );

    try {
      const boundedHistory = chatHistory.slice(-MAX_CONTEXT_MESSAGES).map((m) => ({
        role: m.role,
        content: m.content.slice(0, MAX_PROMPT_CHARS),
      }));
      const result = await routeAiStream(
        {
          messages: boundedHistory,
          systemInstruction,
          webSearch: Boolean(webSearch),
          attachments,
          primaryProvider: db.settings.defaultProvider,
          fallbackProvider: db.settings.fallbackProvider,
          providerPriority: db.settings.providerPriority,
          enabledProviders: db.settings.enabledProviders,
          geminiModel: db.settings.geminiModel,
          deepseekModel: db.settings.deepseekModel,
          groqModel: db.settings.groqModel,
          openaiModel: db.settings.openaiModel,
          timeoutMs: db.settings.timeoutMs,
          signal: abortCtrl.signal,
        },
        (chunk) => {
          if (!res.writableEnded) {
            res.write(`data: ${JSON.stringify({ type: 'delta', delta: chunk })}\n\n`);
          }
        },
        (statusEvt) => {
          if (!res.writableEnded) {
            res.write(`data: ${JSON.stringify({ type: 'status', ...statusEvt })}\n\n`);
          }
        }
      );

      if (result.citations && result.citations.length > 0 && !res.writableEnded) {
        res.write(`data: ${JSON.stringify({ type: 'citations', citations: result.citations })}\n\n`);
      }

      const aiMsgRecord: AiMessageRecord = {
        id: 'msg_' + Date.now() + '_a',
        conversationId: convId,
        role: 'assistant',
        content: result.content,
        provider: result.provider,
        model: result.model,
        fallbackUsed: result.fallbackUsed,
        fallbackFrom: result.fallbackFrom,
        mode: conv.mode,
        webSearch: Boolean(webSearch),
        citations: result.citations,
        tokensUsed: result.tokensUsed,
        createdAt: new Date().toISOString(),
      };
      db.messages[convId].push(aiMsgRecord);
      if (typeof result.tokensUsed === 'number' && db.usageByUser[userId]) {
        db.usageByUser[userId].tokensToday += result.tokensUsed;
      }
      conv.updatedAt = new Date().toISOString();
      conv.messageCount = db.messages[convId].length;
      conv.lastMessageSnippet = result.content.slice(0, 80);
      saveAiDatabase(db);

      if (!res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({
            type: 'done',
            conversationId: convId,
            content: result.content,
            provider: result.provider,
            model: result.model,
            fallbackUsed: result.fallbackUsed,
            fallbackFrom: result.fallbackFrom,
            citations: result.citations,
            tokensUsed: result.tokensUsed,
            remainingDailyQuota: usageCheck.remaining,
            message: aiMsgRecord,
          })}\n\n`
        );
        res.end();
      }
    } catch (streamErr: any) {
      const code = streamErr instanceof AiProviderError ? streamErr.code : 'STREAM_FAILED';
      const status = streamErr instanceof AiProviderError ? streamErr.status : 502;
      const internalSafeLog = sanitizeAiErrorText(streamErr?.message || 'Stream generation failed.');
      const studentSafeMsg =
        streamErr instanceof AiProviderError
          ? streamErr.studentMessage
          : 'KAMPUS AI is temporarily unavailable. Please try again shortly.';
      console.error(`[KAMPUS AI STREAM ERROR] (${code}):`, internalSafeLog);
      if (!res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({
            type: 'error',
            code,
            status,
            message: studentSafeMsg,
          })}\n\n`
        );
        res.end();
      }
    }
  });

  // 9. DOCUMENT EXTRACTION & MULTIMODAL PARSING
  app.post('/api/ai/extract-document', async (req: Request, res: Response) => {
    try {
      const { fileName, mimeType, base64Data } = req.body as {
        fileName?: string;
        mimeType?: string;
        base64Data?: string;
      };

      if (!fileName || !base64Data) {
        return res.status(400).json({ error: 'INVALID_FILE', message: 'File name and data are required.' });
      }

      const ext = path.extname(fileName).toLowerCase();
      const allowedExts = ['.pdf', '.docx', '.pptx', '.txt', '.md', '.png', '.jpg', '.jpeg', '.webp'];
      if (!allowedExts.includes(ext)) {
        return res.status(400).json({
          error: 'UNSUPPORTED_FORMAT',
          message: `Unsupported file type "${ext}". Supported: PDF, DOCX, PPTX, TXT, PNG, JPG, WEBP.`,
        });
      }

      const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      const buffer = Buffer.from(cleanBase64, 'base64');

      if (buffer.length === 0) {
        return res.status(400).json({ error: 'EMPTY_FILE', message: 'The uploaded file is empty.' });
      }
      if (buffer.length > MAX_UPLOAD_BYTES) {
        return res.status(400).json({
          error: 'FILE_TOO_LARGE',
          message: 'File exceeds the 10 MB upload limit.',
        });
      }

      if (!validateFileHeader(buffer, ext)) {
        return res.status(400).json({
          error: 'CORRUPTED_FILE',
          message: `The uploaded ${ext.toUpperCase()} file appears corrupted or invalid.`,
        });
      }

      if (ext === '.txt' || ext === '.md') {
        const text = buffer.toString('utf8').trim();
        return res.json({
          ok: true,
          fileName,
          kind: 'text',
          mimeType: mimeType || 'text/plain',
          extractedText: text.slice(0, 60000),
          pageOrSlideCount: Math.max(1, Math.ceil(text.length / 2200)),
        });
      }

      if (ext === '.docx') {
        const zip = await JSZip.loadAsync(buffer);
        const docXml = await zip.file('word/document.xml')?.async('string');
        const extracted = docXml ? stripXmlTags(docXml) : '';
        return res.json({
          ok: true,
          fileName,
          kind: 'docx',
          mimeType: 'text/plain',
          extractedText: extracted.slice(0, 60000),
          pageOrSlideCount: Math.max(1, Math.ceil(extracted.length / 2200)),
        });
      }

      if (ext === '.pptx') {
        const zip = await JSZip.loadAsync(buffer);
        const slideFiles = Object.keys(zip.files)
          .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
          .sort((a, b) => {
            const na = parseInt(a.match(/\d+/)?.[0] || '0', 10);
            const nb = parseInt(b.match(/\d+/)?.[0] || '0', 10);
            return na - nb;
          });

        const slidesText: string[] = [];
        for (let i = 0; i < slideFiles.length; i++) {
          const xml = await zip.file(slideFiles[i])?.async('string');
          const txt = xml ? stripXmlTags(xml) : '';
          if (txt) slidesText.push(`[Slide ${i + 1}]\n${txt}`);
        }
        return res.json({
          ok: true,
          fileName,
          kind: 'pptx',
          mimeType: 'text/plain',
          extractedText: slidesText.join('\n\n').slice(0, 60000),
          pageOrSlideCount: slideFiles.length,
        });
      }

      // PDF or Image
      const resolvedMime =
        ext === '.pdf'
          ? 'application/pdf'
          : ext === '.png'
          ? 'image/png'
          : ext === '.webp'
          ? 'image/webp'
          : 'image/jpeg';

      return res.json({
        ok: true,
        fileName,
        kind: ext === '.pdf' ? 'pdf' : 'image',
        mimeType: resolvedMime,
        base64Data: cleanBase64,
        pageOrSlideCount: ext === '.pdf' ? undefined : 1,
      });
    } catch (err: any) {
      return res.status(400).json({
        error: 'DOCUMENT_PARSE_FAILED',
        message: err.message || 'Unable to process uploaded file.',
      });
    }
  });

  // 10. USER FEEDBACK (THUMBS UP / DOWN)
  app.post('/api/ai/feedback', (req: Request, res: Response) => {
    const userId = requireAiUserId(req, res);
    if (!userId) return;
    const db = loadAiDatabase();
    const { messageId, rating, comment } = req.body || {};

    if (!messageId || (rating !== 'up' && rating !== 'down')) {
      return res.status(400).json({ success: false, message: 'Invalid feedback data.' });
    }

    db.feedback.push({
      id: 'fb_' + Date.now(),
      messageId,
      userId,
      rating,
      comment: comment ? String(comment).slice(0, 500) : undefined,
      createdAt: new Date().toISOString(),
    });
    saveAiDatabase(db);

    return res.json({ success: true, message: 'Feedback recorded. Thank you!' });
  });

  // 11. ADMIN CONFIGURATION (GET & PATCH — Protected by verified Admin auth)
  app.get('/api/ai/admin/config', requireVerifiedAdmin, (_req: Request, res: Response) => {
    return res.json({
      success: true,
      ...getKampusAiAdminSnapshot(),
    });
  });

  app.patch('/api/ai/admin/config', requireVerifiedAdmin, (req: Request, res: Response) => {
    const updated = updateKampusAiAdminSettings(req.body || {});
    return res.json({ success: true, ...updated });
  });

  app.post('/api/ai/admin/test-provider', requireVerifiedAdmin, async (req: Request, res: Response) => {
    const provider = String(req.body?.provider || '').trim().toLowerCase() as AiProviderId;
    if (!ALL_AI_PROVIDERS.includes(provider)) {
      return res.status(400).json({ success: false, message: 'Unsupported AI provider id.' });
    }
    const result = await testKampusAiAdminProvider(provider, req.body?.model ? String(req.body.model) : undefined);
    return res.json({ success: true, ...result });
  });

  app.post('/api/ai/admin/reset-circuit', requireVerifiedAdmin, (req: Request, res: Response) => {
    const provider = req.body?.provider ? (String(req.body.provider).trim().toLowerCase() as AiProviderId) : undefined;
    const snapshot = resetKampusAiCircuits(provider);
    return res.json({ success: true, ...snapshot });
  });
}
