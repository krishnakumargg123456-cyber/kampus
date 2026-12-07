import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import {
  AiProviderError,
  generateWithDeepSeek,
  generateWithGemini,
  routeAiGeneration,
  routeAiStream,
  sanitizeAiErrorText,
  streamWithDeepSeek,
} from '../server/aiProviderRouter.ts';
import { registerKampusAiBackend } from '../server/kampusAiBackend.ts';
import { attachAuthContext } from '../server/middleware/auth.ts';

const DB_FILE = path.join(process.cwd(), '.kampus_ai_db.json');

function makeSseStream(events: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const evt of events) {
        controller.enqueue(encoder.encode(evt));
      }
      controller.close();
    },
  });
}

async function runTests() {
  console.log('=== KAMPUS AI PROVIDER ROUTER & API SUITE ===');

  const hadDbBefore = fs.existsSync(DB_FILE);
  const originalDbContent = hadDbBefore ? fs.readFileSync(DB_FILE, 'utf8') : null;
  const originalFetch = globalThis.fetch;

  const savedEnv = {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY,
    AI_PRIMARY_PROVIDER: process.env.AI_PRIMARY_PROVIDER,
    AI_FALLBACK_PROVIDER: process.env.AI_FALLBACK_PROVIDER,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    DEEPSEEK_MODEL: process.env.DEEPSEEK_MODEL,
    STRICT_AUTH: process.env.STRICT_AUTH,
  };

  let server: http.Server | null = null;

  try {
    // ------------------------------------------------------------------
    // PART A: Router & Provider Unit/HTTP Protocol Verification
    // ------------------------------------------------------------------
    process.env.GEMINI_API_KEY = 'AIzaTestFakeGeminiKey12345678901234567890';
    process.env.DEEPSEEK_API_KEY = 'sk-test-fake-deepseek-key-12345678901234567890';
    process.env.AI_PRIMARY_PROVIDER = 'gemini';
    process.env.AI_FALLBACK_PROVIDER = 'deepseek';
    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    process.env.DEEPSEEK_MODEL = 'deepseek-chat';
    process.env.STRICT_AUTH = 'false';

    // 1. Key Sanitization Check (Zero secret leakage)
    const dirtyError = `Upstream failed using key ${process.env.GEMINI_API_KEY} and ${process.env.DEEPSEEK_API_KEY}`;
    const cleanedError = sanitizeAiErrorText(dirtyError);
    assert.ok(!cleanedError.includes('AIzaTestFake'), 'Gemini key leaked in sanitized text');
    assert.ok(!cleanedError.includes('sk-test-fake'), 'DeepSeek key leaked in sanitized text');
    console.log('[PASS] Secret sanitization masks Gemini & DeepSeek API keys');

    // 2. Gemini Primary + Conversation Context
    let capturedGeminiBody: any = null;
    globalThis.fetch = async (input: any, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.includes('generativelanguage.googleapis.com')) {
        capturedGeminiBody = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  role: 'model',
                  parts: [{ text: 'Binary search divides a sorted array in half each step: O(log n).' }],
                },
              },
            ],
            usageMetadata: { totalTokenCount: 42 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL called: ${url}`);
    };

    const geminiDirect = await routeAiGeneration({
      messages: [
        { role: 'user', content: 'Hi' },
        { role: 'assistant', content: 'Hello! How can I help with your studies?' },
        { role: 'user', content: 'What is binary search time complexity?' },
      ],
      systemInstruction: 'You are KAMPUS AI.',
    });
    assert.equal(geminiDirect.provider, 'gemini');
    assert.equal(geminiDirect.model, 'gemini-3.5-flash-lite');
    assert.equal(geminiDirect.fallbackUsed, false);
    assert.ok(geminiDirect.content.includes('O(log n)'));
    assert.equal(capturedGeminiBody.contents.length, 3);
    assert.equal(capturedGeminiBody.contents[1].role, 'model');
    console.log('[PASS] Gemini primary generation & multi-turn conversation context');

    // 2b. Deprecated Gemini 404 model fallback to gemini-3.5-flash-lite
    const modelUrlsCalled: string[] = [];
    globalThis.fetch = async (input: any) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      modelUrlsCalled.push(url);
      if (url.includes('gemini-2.5-flash')) {
        return new Response(
          JSON.stringify({
            error: {
              code: 404,
              message: 'This model models/gemini-2.5-flash is no longer available to new users.',
              status: 'NOT_FOUND',
            },
          }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Upgraded model OK' }] } }],
          usageMetadata: { totalTokenCount: 15 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };
    const modelRecovery = await generateWithGemini({
      messages: [{ role: 'user', content: 'Test model fallback' }],
      systemInstruction: 'System',
      geminiModel: 'gemini-2.5-flash',
    });
    assert.equal(modelRecovery.model, 'gemini-3.5-flash-lite');
    assert.equal(modelUrlsCalled.length, 2);
    console.log('[PASS] Deprecated Gemini 404 model automatically recovers with gemini-3.5-flash-lite');

    // 3. DeepSeek Direct + SSE Streaming
    let capturedDeepSeekStreamBody: any = null;
    globalThis.fetch = async (input: any, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.includes('api.deepseek.com/chat/completions')) {
        const parsed = JSON.parse(String(init?.body || '{}'));
        if (parsed.stream) {
          capturedDeepSeekStreamBody = parsed;
          const sse = makeSseStream([
            'data: {"choices":[{"delta":{"content":"DeepSeek "}}],"model":"deepseek-chat"}\n\n',
            'data: {"choices":[{"delta":{"content":"works!"}}],"usage":{"total_tokens":18}}\n\n',
            'data: [DONE]\n\n',
          ]);
          return new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
        }
        return new Response(
          JSON.stringify({
            model: 'deepseek-chat',
            choices: [{ message: { role: 'assistant', content: 'DeepSeek non-stream OK' } }],
            usage: { total_tokens: 21 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL called: ${url}`);
    };

    const dsDirect = await generateWithDeepSeek({
      messages: [{ role: 'user', content: 'Ping DeepSeek' }],
      systemInstruction: 'Be brief.',
    });
    assert.equal(dsDirect.model, 'deepseek-chat');
    assert.equal(dsDirect.content, 'DeepSeek non-stream OK');

    const chunks: string[] = [];
    const dsStream = await streamWithDeepSeek(
      {
        messages: [{ role: 'user', content: 'Stream DeepSeek' }],
        systemInstruction: 'Be brief.',
      },
      (delta) => chunks.push(delta)
    );
    assert.deepEqual(chunks, ['DeepSeek ', 'works!']);
    assert.equal(dsStream.content, 'DeepSeek works!');
    assert.equal(dsStream.tokensUsed, 18);
    assert.equal(capturedDeepSeekStreamBody.stream, true);
    console.log('[PASS] DeepSeek direct completion & SSE streaming');

    // 4. Automatic Fallback: Gemini 429 Rate Limit -> DeepSeek (Single fallback, zero infinite retries)
    let geminiCalls = 0;
    let deepseekCalls = 0;
    globalThis.fetch = async (input: any, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.includes('generativelanguage.googleapis.com')) {
        geminiCalls += 1;
        return new Response(
          JSON.stringify({ error: { code: 429, message: 'RESOURCE_EXHAUSTED: Quota exceeded' } }),
          { status: 429, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('api.deepseek.com/chat/completions')) {
        deepseekCalls += 1;
        const parsed = JSON.parse(String(init?.body || '{}'));
        if (parsed.stream) {
          return new Response(
            makeSseStream([
              'data: {"choices":[{"delta":{"content":"Fallback stream reply"}}],"model":"deepseek-chat"}\n\n',
              'data: [DONE]\n\n',
            ]),
            { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
          );
        }
        return new Response(
          JSON.stringify({
            model: 'deepseek-chat',
            choices: [{ message: { content: 'Recovered via DeepSeek fallback' } }],
            usage: { total_tokens: 30 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const fbResult = await routeAiGeneration({
      messages: [{ role: 'user', content: 'Explain ACID properties' }],
      systemInstruction: 'You are KAMPUS AI.',
    });
    assert.equal(fbResult.provider, 'deepseek');
    assert.equal(fbResult.fallbackUsed, true);
    assert.equal(fbResult.fallbackFrom, 'gemini');
    assert.equal(geminiCalls, 1);
    assert.equal(deepseekCalls, 1);

    const streamFbChunks: string[] = [];
    const fbStreamResult = await routeAiStream(
      {
        messages: [{ role: 'user', content: 'Stream fallback' }],
        systemInstruction: 'You are KAMPUS AI.',
      },
      (d) => streamFbChunks.push(d)
    );
    assert.equal(fbStreamResult.provider, 'deepseek');
    assert.equal(fbStreamResult.fallbackUsed, true);
    assert.equal(streamFbChunks.join(''), 'Fallback stream reply');
    console.log('[PASS] Gemini 429 -> DeepSeek fallback (generation & streaming, zero retry loop)');

    // 5. Invalid API Key Handling (Non-retryable AI_AUTH_ERROR, sanitized)
    let authAttempts = 0;
    globalThis.fetch = async (input: any) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.includes('generativelanguage.googleapis.com')) {
        authAttempts += 1;
        return new Response(
          JSON.stringify({
            error: {
              code: 400,
              message: `API_KEY_INVALID for ${process.env.GEMINI_API_KEY}`,
            },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error('Should not invoke fallback on AI_AUTH_ERROR');
    };

    await assert.rejects(
      () =>
        routeAiGeneration({
          messages: [{ role: 'user', content: 'Test auth fail' }],
          systemInstruction: 'System',
        }),
      (err: any) => {
        assert.ok(err instanceof AiProviderError);
        assert.equal(err.code, 'AI_AUTH_ERROR');
        assert.equal(err.status, 401);
        assert.ok(!err.message.includes('AIzaTestFake'));
        return true;
      }
    );
    assert.equal(authAttempts, 1);
    console.log('[PASS] Invalid API key returns AI_AUTH_ERROR cleanly without retrying or leaking keys');

    // 6. Timeout Handling (AI_TIMEOUT) + Timeout Fallback
    process.env.DEEPSEEK_API_KEY = '';
    globalThis.fetch = (_input: any, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const abortErr: any = new Error('The operation was aborted due to timeout');
          abortErr.name = 'AbortError';
          reject(abortErr);
        });
      });

    await assert.rejects(
      () =>
        generateWithGemini({
          messages: [{ role: 'user', content: 'Hang please' }],
          systemInstruction: 'System',
          timeoutMs: 60,
        }),
      (err: any) => {
        assert.ok(err instanceof AiProviderError);
        assert.equal(err.code, 'AI_TIMEOUT');
        assert.equal(err.status, 504);
        return true;
      }
    );
    console.log('[PASS] Provider timeout throws 504 AI_TIMEOUT');

    // ------------------------------------------------------------------
    // PART B: Authenticated Express API Endpoints (/api/ai/*)
    // ------------------------------------------------------------------
    process.env.DEEPSEEK_API_KEY = 'sk-test-fake-deepseek-key-12345678901234567890';
    if (fs.existsSync(DB_FILE)) fs.unlinkSync(DB_FILE);

    const app = express();
    app.use(express.json({ limit: '5mb' }));
    app.use(attachAuthContext);
    registerKampusAiBackend(app);

    server = app.listen(0);
    const address = server.address() as any;
    const baseUrl = `http://127.0.0.1:${address.port}`;

    // Route real local requests to Express while mocking upstream Google/DeepSeek fetch calls
    globalThis.fetch = async (input: any, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.startsWith(baseUrl)) {
        return originalFetch(input, init);
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        if (url.includes('streamGenerateContent')) {
          const sse = makeSseStream([
            'data: {"candidates":[{"content":{"parts":[{"text":"Streamed "}]}}]}\n\n',
            'data: {"candidates":[{"content":{"parts":[{"text":"Gemini Answer"}]},"groundingMetadata":{}}],"usageMetadata":{"totalTokenCount":25}}\n\n',
          ]);
          return new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
        }
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: 'Gemini REST Reply OK' }] } }],
            usageMetadata: { totalTokenCount: 22 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('api.deepseek.com')) {
        return new Response(
          JSON.stringify({
            model: 'deepseek-chat',
            choices: [{ message: { content: 'DeepSeek REST Fallback OK' } }],
            usage: { total_tokens: 19 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return originalFetch(input, init);
    };

    // Unauthenticated access must fail with 401
    const unauthChat = await originalFetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Hello' }),
    });
    assert.equal(unauthChat.status, 401);

    const unauthHistory = await originalFetch(`${baseUrl}/api/ai/history`);
    assert.equal(unauthHistory.status, 401);
    console.log('[PASS] Unauthenticated /api/ai/chat and /api/ai/history blocked with 401');

    // Status Check (Zero API Key Leak)
    const statusRes = await originalFetch(`${baseUrl}/api/ai/status`, {
      headers: { 'x-user-id': 'student_test_1' },
    });
    assert.equal(statusRes.status, 200);
    const statusJson: any = await statusRes.json();
    assert.equal(statusJson.available, true);
    assert.equal(statusJson.primaryProvider, 'gemini');
    assert.equal(statusJson.fallbackProvider, 'deepseek');
    const statusStr = JSON.stringify(statusJson);
    assert.ok(!statusStr.includes('AIzaTestFake') && !statusStr.includes('sk-test-fake'));
    console.log('[PASS] /api/ai/status returns provider diagnostics with zero secret leaks');

    // Authenticated POST /api/ai/chat + Conversation History Persistence + Cross-user 403
    const chatRes = await originalFetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'student_test_1' },
      body: JSON.stringify({ message: 'Explain OSI model layers', mode: 'study' }),
    });
    assert.equal(chatRes.status, 200);
    const chatJson: any = await chatRes.json();
    assert.equal(chatJson.success, true);
    assert.equal(chatJson.provider, 'gemini');
    assert.equal(chatJson.reply, 'Gemini REST Reply OK');
    const convId = chatJson.conversationId;
    assert.ok(convId);

    const historyRes = await originalFetch(
      `${baseUrl}/api/ai/history?conversationId=${encodeURIComponent(convId)}`,
      { headers: { 'x-user-id': 'student_test_1' } }
    );
    assert.equal(historyRes.status, 200);
    const historyJson: any = await historyRes.json();
    assert.equal(historyJson.messages.length, 2);
    assert.equal(historyJson.messages[1].content, 'Gemini REST Reply OK');

    const otherUserHistory = await originalFetch(
      `${baseUrl}/api/ai/history?conversationId=${encodeURIComponent(convId)}`,
      { headers: { 'x-user-id': 'student_attacker_2' } }
    );
    assert.equal(otherUserHistory.status, 403);
    console.log('[PASS] /api/ai/chat saves conversation history and enforces 403 user isolation');

    // Authenticated POST /api/ai/chat/stream
    const streamRes = await originalFetch(`${baseUrl}/api/ai/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'student_test_1' },
      body: JSON.stringify({ conversationId: convId, message: 'Follow up question' }),
    });
    assert.equal(streamRes.status, 200);
    const sseBody = await streamRes.text();
    assert.ok(sseBody.includes('"type":"delta"'), 'Expected SSE delta events');
    assert.ok(sseBody.includes('"type":"done"'), 'Expected SSE done event');
    console.log('[PASS] /api/ai/chat/stream emits genuine SSE delta and done events');

    // ------------------------------------------------------------------
    // PART C: Live Real API Check (only if non-placeholder keys exist on disk)
    // ------------------------------------------------------------------
    const realGemini = savedEnv.GEMINI_API_KEY;
    const realDeepSeek = savedEnv.DEEPSEEK_API_KEY;
    if (realGemini && !realGemini.startsWith('your_') && realGemini !== 'MY_GEMINI_API_KEY') {
      process.env.GEMINI_API_KEY = realGemini;
      globalThis.fetch = originalFetch;
      const liveGem = await generateWithGemini({
        messages: [{ role: 'user', content: 'Reply with exactly the single word READY.' }],
        systemInstruction: 'Reply concisely.',
      });
      assert.ok(liveGem.content.length > 0);
      console.log(`[PASS] LIVE Gemini API responded (${liveGem.model})`);
    } else {
      console.log('[SKIP] LIVE Gemini API probe: GEMINI_API_KEY is not present in local environment (configured on Render).');
    }

    if (realDeepSeek && !realDeepSeek.startsWith('your_')) {
      process.env.DEEPSEEK_API_KEY = realDeepSeek;
      globalThis.fetch = originalFetch;
      const liveDs = await generateWithDeepSeek({
        messages: [{ role: 'user', content: 'Reply with exactly the single word READY.' }],
        systemInstruction: 'Reply concisely.',
      });
      assert.ok(liveDs.content.length > 0);
      console.log(`[PASS] LIVE DeepSeek API responded (${liveDs.model})`);
    } else {
      console.log('[SKIP] LIVE DeepSeek API probe: DEEPSEEK_API_KEY is not present in local environment (configured on Render).');
    }

    console.log('=== ALL KAMPUS AI PROVIDER ROUTER & API CHECKS PASSED ===');
  } finally {
    globalThis.fetch = originalFetch;
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    if (hadDbBefore && originalDbContent !== null) {
      fs.writeFileSync(DB_FILE, originalDbContent, 'utf8');
    } else if (fs.existsSync(DB_FILE)) {
      fs.unlinkSync(DB_FILE);
    }
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
