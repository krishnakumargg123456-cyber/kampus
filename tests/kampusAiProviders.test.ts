import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import {
  AiProviderError,
  generateWithDeepSeek,
  generateWithGemini,
  generateWithGroq,
  resetAllProviderCircuits,
  resetProviderTelemetryForTests,
  routeAiGeneration,
  routeAiStream,
  sanitizeAiErrorText,
  streamWithDeepSeek,
} from '../server/aiProviderRouter.ts';
import { registerKampusAiBackend } from '../server/kampusAiBackend.ts';
import { registerSuperAdminBackend } from '../server/superAdminBackend.ts';
import { attachAuthContext } from '../server/middleware/auth.ts';

const DB_FILE = path.join(process.cwd(), '.kampus_ai_db.json');
const ADMIN_DB_FILE = path.join(process.cwd(), '.kampus_superadmin_db.json');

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
  console.log('=== KAMPUS AI 15-CASE COMPREHENSIVE SUITE ===');

  const hadDbBefore = fs.existsSync(DB_FILE);
  const originalDbContent = hadDbBefore ? fs.readFileSync(DB_FILE, 'utf8') : null;
  const hadAdminDbBefore = fs.existsSync(ADMIN_DB_FILE);
  const originalAdminDbContent = hadAdminDbBefore ? fs.readFileSync(ADMIN_DB_FILE, 'utf8') : null;
  const originalFetch = globalThis.fetch;

  const savedEnv = {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    AI_PRIMARY_PROVIDER: process.env.AI_PRIMARY_PROVIDER,
    AI_FALLBACK_PROVIDER: process.env.AI_FALLBACK_PROVIDER,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    DEEPSEEK_MODEL: process.env.DEEPSEEK_MODEL,
    GROQ_MODEL: process.env.GROQ_MODEL,
    STRICT_AUTH: process.env.STRICT_AUTH,
  };

  let server: http.Server | null = null;
  let server2: http.Server | null = null;

  try {
    resetProviderTelemetryForTests();
    process.env.GEMINI_API_KEY = 'AIzaTestFakeGeminiKey12345678901234567890';
    process.env.DEEPSEEK_API_KEY = 'sk-test-fake-deepseek-key-12345678901234567890';
    process.env.GROQ_API_KEY = 'gsk_test_fake_groq_key_12345678901234567890';
    process.env.OPENAI_API_KEY = '';
    process.env.AI_PRIMARY_PROVIDER = 'gemini';
    process.env.AI_FALLBACK_PROVIDER = 'deepseek';
    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    process.env.DEEPSEEK_MODEL = 'deepseek-chat';
    process.env.GROQ_MODEL = 'llama-3.3-70b-versatile';
    process.env.STRICT_AUTH = 'false';

    // 0. Key & token sanitization
    const dirty = `Err ${process.env.GEMINI_API_KEY} ${process.env.DEEPSEEK_API_KEY} ${process.env.GROQ_API_KEY} Bearer secret123`;
    const cleaned = sanitizeAiErrorText(dirty);
    assert.ok(!cleaned.includes('AIzaTestFake') && !cleaned.includes('sk-test-fake') && !cleaned.includes('gsk_test_fake') && !cleaned.includes('secret123'));

    // Test 1: Gemini working successfully + 404 model upgrade
    let capturedGeminiBody: any = null;
    globalThis.fetch = async (input: any, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.includes('generativelanguage.googleapis.com')) {
        capturedGeminiBody = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({
            candidates: [{ content: { role: 'model', parts: [{ text: 'Binary search complexity is O(log n).' }] } }],
            usageMetadata: { totalTokenCount: 42 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    };
    const geminiOk = await routeAiGeneration({
      messages: [
        { role: 'user', content: 'Hi' },
        { role: 'assistant', content: 'Hello!' },
        { role: 'user', content: 'Time complexity?' },
      ],
      systemInstruction: 'Be concise.',
    });
    assert.equal(geminiOk.provider, 'gemini');
    assert.equal(geminiOk.model, 'gemini-3.5-flash-lite');
    assert.equal(geminiOk.fallbackUsed, false);
    assert.equal(capturedGeminiBody.contents.length, 3);
    console.log('[PASS 1] Gemini working successfully with multi-turn context');

    // Test 2: Gemini unsupported-region error (400 FAILED_PRECONDITION) + Circuit Breaker skips repeat call
    resetProviderTelemetryForTests();
    let regionGeminiCalls = 0;
    let regionGroqCalls = 0;
    process.env.DEEPSEEK_API_KEY = '';
    globalThis.fetch = async (input: any) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.includes('generativelanguage.googleapis.com')) {
        regionGeminiCalls += 1;
        return new Response(
          JSON.stringify({
            error: { code: 400, message: 'User location is not supported for the API use.', status: 'FAILED_PRECONDITION' },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('api.groq.com')) {
        regionGroqCalls += 1;
        return new Response(
          JSON.stringify({ model: 'llama-3.3-70b-versatile', choices: [{ message: { content: 'Groq answered cleanly!' } }], usage: { total_tokens: 12 } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const r1 = await routeAiGeneration({ messages: [{ role: 'user', content: 'First msg' }], systemInstruction: 'S' });
    const r2 = await routeAiGeneration({ messages: [{ role: 'user', content: 'Second msg' }], systemInstruction: 'S' });
    assert.equal(r1.provider, 'groq');
    assert.equal(r1.fallbackUsed, true);
    assert.equal(r2.provider, 'groq');
    assert.equal(regionGeminiCalls, 1, 'Circuit breaker should NOT retry region-blocked Gemini on 2nd request');
    assert.equal(regionGroqCalls, 2);
    console.log('[PASS 2] Gemini unsupported-region (400 FAILED_PRECONDITION) trips circuit breaker & avoids repeat region calls');

    // Test 3: DeepSeek working successfully (direct completion + SSE streaming)
    resetProviderTelemetryForTests();
    process.env.DEEPSEEK_API_KEY = 'sk-test-fake-deepseek-key-12345678901234567890';
    globalThis.fetch = async (input: any, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.includes('api.deepseek.com')) {
        const body = JSON.parse(String(init?.body || '{}'));
        if (body.stream) {
          return new Response(
            makeSseStream([
              'data: {"choices":[{"delta":{"content":"DeepSeek "}}],"model":"deepseek-chat"}\n\n',
              'data: {"choices":[{"delta":{"content":"stream OK"}}],"usage":{"total_tokens":19}}\n\n',
              'data: [DONE]\n\n',
            ]),
            { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
          );
        }
        return new Response(
          JSON.stringify({ model: 'deepseek-chat', choices: [{ message: { content: 'DeepSeek reply OK' } }], usage: { total_tokens: 15 } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    };
    const dsRes = await generateWithDeepSeek({ messages: [{ role: 'user', content: 'Hi' }], systemInstruction: 'S' });
    assert.equal(dsRes.content, 'DeepSeek reply OK');
    const dsChunks: string[] = [];
    const dsStream = await streamWithDeepSeek({ messages: [{ role: 'user', content: 'Hi' }], systemInstruction: 'S' }, (d) => dsChunks.push(d));
    assert.equal(dsStream.content, 'DeepSeek stream OK');
    assert.deepEqual(dsChunks, ['DeepSeek ', 'stream OK']);
    console.log('[PASS 3] DeepSeek completion & streaming working cleanly');

    // Test 4, 5, 6: Gemini fails -> DeepSeek fallback; DeepSeek 402 Insufficient Balance -> Groq fallback!
    resetProviderTelemetryForTests();
    globalThis.fetch = async (input: any) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.includes('generativelanguage.googleapis.com')) {
        return new Response(JSON.stringify({ error: { code: 429, message: 'RESOURCE_EXHAUSTED' } }), { status: 429 });
      }
      if (url.includes('api.deepseek.com')) {
        return new Response(JSON.stringify({ model: 'deepseek-chat', choices: [{ message: { content: 'From DeepSeek' } }] }), { status: 200 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };
    const fbDeepSeek = await routeAiGeneration({ messages: [{ role: 'user', content: 'Hi' }], systemInstruction: 'S' });
    assert.equal(fbDeepSeek.provider, 'deepseek');
    assert.equal(fbDeepSeek.fallbackUsed, true);
    console.log('[PASS 5] Gemini failure with successful DeepSeek fallback');

    // Now DeepSeek returns 402 Insufficient Balance -> falls back to Groq, AND trips DeepSeek circuit breaker
    resetProviderTelemetryForTests();
    let ds402Calls = 0;
    globalThis.fetch = async (input: any) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.includes('generativelanguage.googleapis.com')) {
        return new Response(
          JSON.stringify({ error: { code: 400, message: 'User location is not supported for the API use.', status: 'FAILED_PRECONDITION' } }),
          { status: 400 }
        );
      }
      if (url.includes('api.deepseek.com')) {
        ds402Calls += 1;
        return new Response(JSON.stringify({ error: { message: 'Insufficient Balance (request_id: secret-req-123)' } }), { status: 402 });
      }
      if (url.includes('api.groq.com')) {
        return new Response(
          JSON.stringify({ model: 'llama-3.3-70b-versatile', choices: [{ message: { content: 'Groq alternative ready' } }] }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    };
    const fbGroq1 = await routeAiGeneration({ messages: [{ role: 'user', content: 'Hi 1' }], systemInstruction: 'S' });
    const fbGroq2 = await routeAiGeneration({ messages: [{ role: 'user', content: 'Hi 2' }], systemInstruction: 'S' });
    assert.equal(fbGroq1.provider, 'groq');
    assert.equal(fbGroq2.provider, 'groq');
    assert.equal(ds402Calls, 1, 'Circuit breaker skips DeepSeek after 402 Insufficient Balance');
    console.log('[PASS 4 & 6] DeepSeek 402 Insufficient Balance trips circuit breaker & falls back cleanly to Groq');

    // Test 7: All providers unavailable -> safe student error (NO raw JSON, NO request_id)
    resetProviderTelemetryForTests();
    process.env.GROQ_API_KEY = '';
    globalThis.fetch = async (input: any) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.includes('generativelanguage.googleapis.com')) {
        return new Response(
          JSON.stringify({ error: { code: 400, message: 'User location is not supported for the API use.', status: 'FAILED_PRECONDITION' } }),
          { status: 400 }
        );
      }
      if (url.includes('api.deepseek.com')) {
        return new Response(JSON.stringify({ error: { message: 'Insufficient Balance (request_id: trace-leak-999)' } }), { status: 402 });
      }
      throw new Error('Unexpected URL');
    };
    await assert.rejects(
      () => routeAiGeneration({ messages: [{ role: 'user', content: 'Hi' }], systemInstruction: 'S' }),
      (err: any) => {
        assert.ok(err instanceof AiProviderError);
        assert.ok(!err.studentMessage.includes('{') && !err.studentMessage.includes('FAILED_PRECONDITION') && !err.studentMessage.includes('trace-leak-999'));
        assert.ok(err.studentMessage.includes('insufficient credits'));
        return true;
      }
    );
    console.log('[PASS 7] All providers unavailable returns safe student message without raw JSON or request IDs');

    // Test 11 & 12: Stop generation (AbortController) + Network interruption fallback
    resetProviderTelemetryForTests();
    process.env.GROQ_API_KEY = 'gsk_test_fake_groq_key_12345678901234567890';
    globalThis.fetch = async (input: any) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.includes('generativelanguage.googleapis.com') || url.includes('api.deepseek.com')) {
        throw new TypeError('fetch failed: ECONNRESET');
      }
      if (url.includes('api.groq.com')) {
        return new Response(
          JSON.stringify({ model: 'llama-3.3-70b-versatile', choices: [{ message: { content: 'Survived network drop' } }] }),
          { status: 200 }
        );
      }
      throw new Error('Unexpected URL');
    };
    const netFallback = await routeAiGeneration({ messages: [{ role: 'user', content: 'Hi' }], systemInstruction: 'S' });
    assert.equal(netFallback.provider, 'groq');

    resetProviderTelemetryForTests();
    const stopController = new AbortController();
    stopController.abort();
    await assert.rejects(
      () => routeAiStream({ messages: [{ role: 'user', content: 'Hi' }], systemInstruction: 'S', signal: stopController.signal }, () => {}),
      (err: any) => err?.code === 'AI_ABORTED'
    );
    console.log('[PASS 11 & 12] Stop generation aborts cleanly & network interruptions trigger fallback');

    // Test 13: Invalid API Key -> AI_AUTH_ERROR, safe student message, no retries
    resetProviderTelemetryForTests();
    let invalidKeyTries = 0;
    globalThis.fetch = async (input: any) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.includes('generativelanguage.googleapis.com')) {
        invalidKeyTries += 1;
        return new Response(JSON.stringify({ error: { code: 400, message: `API_KEY_INVALID ${process.env.GEMINI_API_KEY}` } }), { status: 400 });
      }
      throw new Error('Should not retry AI_AUTH_ERROR');
    };
    await assert.rejects(
      () => routeAiGeneration({ messages: [{ role: 'user', content: 'Hi' }], systemInstruction: 'S' }),
      (err: any) => err.code === 'AI_AUTH_ERROR' && err.status === 401 && !err.studentMessage.includes('AIzaTestFake')
    );
    assert.equal(invalidKeyTries, 1);
    console.log('[PASS 13] Invalid API key handled safely without retry loop or key exposure');

    // ------------------------------------------------------------------
    // PART B: Full Express API + Streaming + History + Persistence + Admin RBAC
    // ------------------------------------------------------------------
    resetProviderTelemetryForTests();
    if (fs.existsSync(DB_FILE)) fs.unlinkSync(DB_FILE);
    if (fs.existsSync(ADMIN_DB_FILE)) fs.unlinkSync(ADMIN_DB_FILE);

    const buildApp = () => {
      const a = express();
      a.use(express.json({ limit: '5mb' }));
      a.use(attachAuthContext);
      registerSuperAdminBackend(a);
      registerKampusAiBackend(a);
      return a;
    };

    const app1 = buildApp();
    server = app1.listen(0);
    const port1 = (server.address() as any).port;
    const base1 = `http://127.0.0.1:${port1}`;

    let turnCounter = 0;
    globalThis.fetch = async (input: any, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.startsWith('http://127.0.0.1:')) return originalFetch(input, init);
      if (url.includes('generativelanguage.googleapis.com')) {
        turnCounter += 1;
        if (url.includes('streamGenerateContent')) {
          return new Response(
            makeSseStream([
              'data: {"candidates":[{"content":{"parts":[{"text":"Stream chunk 1 "}]}}]}\n\n',
              'data: {"candidates":[{"content":{"parts":[{"text":"Stream chunk 2"}]}}],"usageMetadata":{"totalTokenCount":24}}\n\n',
            ]),
            { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
          );
        }
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: `Turn ${turnCounter} AI Reply` }] } }],
            usageMetadata: { totalTokenCount: 18 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('api.groq.com')) {
        return new Response(
          JSON.stringify({ model: 'llama-3.3-70b-versatile', choices: [{ message: { content: 'OK' } }], usage: { total_tokens: 5 } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected external call: ${url}`);
    };

    // Test 8, 9, 10: Real-time SSE Streaming + 3 Consecutive Chat Messages + History & Isolation
    const streamRes = await originalFetch(`${base1}/api/ai/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'stu_stream_1' },
      body: JSON.stringify({ message: 'Explain CPU cache', mode: 'study' }),
    });
    assert.equal(streamRes.status, 200);
    const sseText = await streamRes.text();
    assert.ok(sseText.includes('"type":"status"'));
    assert.ok(sseText.includes('"type":"delta"'));
    assert.ok(sseText.includes('"type":"done"'));
    const doneMatch = sseText.match(/data:\s*(\{"type":"done".*\})/);
    assert.ok(doneMatch);
    const doneJson = JSON.parse(doneMatch[1]);
    const convId = doneJson.conversationId;

    const c2 = await originalFetch(`${base1}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'stu_stream_1' },
      body: JSON.stringify({ conversationId: convId, message: 'Follow-up 2: L1 vs L2?' }),
    });
    assert.equal(c2.status, 200);
    const c3 = await originalFetch(`${base1}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'stu_stream_1' },
      body: JSON.stringify({ conversationId: convId, message: 'Follow-up 3: Hit ratio?' }),
    });
    assert.equal(c3.status, 200);

    const hist1 = await originalFetch(`${base1}/api/ai/history?conversationId=${encodeURIComponent(convId)}`, {
      headers: { 'x-user-id': 'stu_stream_1' },
    });
    const hist1Json: any = await hist1.json();
    assert.equal(hist1Json.messages.length, 6);
    console.log('[PASS 8, 9, 10] Real-time SSE streaming, 3 consecutive messages & conversation history');

    // Test 15: Admin RBAC + Super Admin AI Provider Controls
    const studentDenied = await originalFetch(`${base1}/api/admin/ai/providers`, {
      headers: { 'x-user-id': 'stu_stream_1' },
    });
    assert.equal(studentDenied.status, 401);

    const loginRes = await originalFetch(`${base1}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'kumark04906@gmail.com', password: 'krishna@123' }),
    });
    assert.equal(loginRes.status, 200);
    const loginJson: any = await loginRes.json();
    const adminTok = loginJson.token;

    const patchAdmin = await originalFetch(`${base1}/api/admin/ai/providers`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Token': adminTok },
      body: JSON.stringify({
        providerPriority: ['groq', 'gemini', 'deepseek', 'openai'],
        enabledProviders: { deepseek: false },
        groqModel: 'llama-3.1-8b-instant',
      }),
    });
    assert.equal(patchAdmin.status, 200);

    const testAdminProv = await originalFetch(`${base1}/api/admin/ai/providers/groq/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Token': adminTok },
      body: JSON.stringify({}),
    });
    assert.equal(testAdminProv.status, 200);
    const testAdminJson: any = await testAdminProv.json();
    assert.equal(testAdminJson.check.ok, true);
    assert.ok(!JSON.stringify(testAdminJson).includes('gsk_test_fake'));
    console.log('[PASS 15] Super Admin AI provider config, RBAC protection, & connectivity test');

    // Test 14: Backend restart reloads persisted history & Admin AI settings cleanly
    await new Promise<void>((r) => server!.close(() => r()));
    server = null;

    const app2 = buildApp();
    server2 = app2.listen(0);
    const base2 = `http://127.0.0.1:${(server2.address() as any).port}`;

    const reloadedHist = await originalFetch(`${base2}/api/ai/history?conversationId=${encodeURIComponent(convId)}`, {
      headers: { 'x-user-id': 'stu_stream_1' },
    });
    assert.equal(reloadedHist.status, 200);
    const reloadedHistJson: any = await reloadedHist.json();
    assert.equal(reloadedHistJson.messages.length, 6);

    const reloadedStatus = await originalFetch(`${base2}/api/ai/status`);
    const reloadedStatusJson: any = await reloadedStatus.json();
    assert.equal(reloadedStatusJson.primaryProvider, 'groq');
    assert.equal(reloadedStatusJson.model, 'llama-3.1-8b-instant');
    console.log('[PASS 14] Backend restart preserves AI provider settings & student conversation history');

    // Optional real Groq / Gemini / DeepSeek live API check if real keys exist locally
    for (const [label, key, fn] of [
      ['Gemini', savedEnv.GEMINI_API_KEY, () => generateWithGemini({ messages: [{ role: 'user', content: 'Say OK' }], systemInstruction: 'Brief.' })],
      ['DeepSeek', savedEnv.DEEPSEEK_API_KEY, () => generateWithDeepSeek({ messages: [{ role: 'user', content: 'Say OK' }], systemInstruction: 'Brief.' })],
      ['Groq', savedEnv.GROQ_API_KEY, () => generateWithGroq({ messages: [{ role: 'user', content: 'Say OK' }], systemInstruction: 'Brief.' })],
    ] as const) {
      if (key && !key.startsWith('your_') && !key.startsWith('MY_')) {
        process.env.GEMINI_API_KEY = savedEnv.GEMINI_API_KEY || '';
        process.env.DEEPSEEK_API_KEY = savedEnv.DEEPSEEK_API_KEY || '';
        process.env.GROQ_API_KEY = savedEnv.GROQ_API_KEY || '';
        globalThis.fetch = originalFetch;
        try {
          const live = await fn();
          console.log(`[PASS LIVE] ${label} responded (${live.model})`);
        } catch (err: any) {
          console.log(`[INFO LIVE] ${label} live call error: ${err?.code || 'ERR'} - ${err?.studentMessage || err?.message}`);
        }
      } else {
        console.log(`[SKIP LIVE] ${label}: API key not present in local .env`);
      }
    }

    console.log('=== ALL 15 KAMPUS AI SUITE CHECKS PASSED ===');
  } finally {
    globalThis.fetch = originalFetch;
    resetAllProviderCircuits();
    if (server) await new Promise<void>((r) => server!.close(() => r()));
    if (server2) await new Promise<void>((r) => server2!.close(() => r()));
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    if (hadDbBefore && originalDbContent !== null) fs.writeFileSync(DB_FILE, originalDbContent, 'utf8');
    else if (fs.existsSync(DB_FILE)) fs.unlinkSync(DB_FILE);

    if (hadAdminDbBefore && originalAdminDbContent !== null) fs.writeFileSync(ADMIN_DB_FILE, originalAdminDbContent, 'utf8');
    else if (fs.existsSync(ADMIN_DB_FILE)) fs.unlinkSync(ADMIN_DB_FILE);
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
