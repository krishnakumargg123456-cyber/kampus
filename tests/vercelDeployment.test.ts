import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isCorsOriginAllowed } from '../server/middleware/corsPolicy.ts';

function runVercelTests() {
  console.log('=== KAMPUS VERCEL CONFIGURATION & CORS SUITE ===');

  // 1. Validate vercel.json
  const vercelPath = path.join(process.cwd(), 'vercel.json');
  assert.ok(fs.existsSync(vercelPath), 'vercel.json must exist');
  const vercel = JSON.parse(fs.readFileSync(vercelPath, 'utf8'));
  assert.equal(vercel.framework, 'vite');
  assert.equal(vercel.buildCommand, 'npm run build:web');
  assert.equal(vercel.outputDirectory, 'dist');
  assert.ok(Array.isArray(vercel.rewrites) && vercel.rewrites.length >= 1);
  assert.equal(vercel.rewrites[0].destination, '/index.html');
  const spaRegex = new RegExp(`^${vercel.rewrites[0].source}$`);
  assert.ok(spaRegex.test('/learn/kampus-ai'), 'SPA rewrite must match /learn/kampus-ai');
  assert.ok(spaRegex.test('/admin'), 'SPA rewrite must match /admin');
  assert.ok(spaRegex.test('/verify/KMP-2026-001'), 'SPA rewrite must match /verify/:id');
  assert.ok(!spaRegex.test('/assets/index-123.js'), 'SPA rewrite must NOT swallow /assets/*.js');
  assert.ok(!spaRegex.test('/favicon.ico'), 'SPA rewrite must NOT swallow static .ico files');
  console.log('[PASS] vercel.json SPA routing and asset exclusion verified');

  // 2. Validate CORS wildcard & security boundaries
  const allowed = new Set(['https://kampus-web.vercel.app', 'https://*.vercel.app']);
  assert.equal(isCorsOriginAllowed('https://kampus-web.vercel.app', true, allowed), true);
  assert.equal(isCorsOriginAllowed('https://kampus-preview-123.vercel.app', true, allowed), true);
  assert.equal(isCorsOriginAllowed('http://kampus-preview-123.vercel.app', true, allowed), false, 'Protocol mismatch blocked');
  assert.equal(isCorsOriginAllowed('https://kampus.vercel.app.evil.com', true, allowed), false, 'Suffix attack blocked');
  assert.equal(isCorsOriginAllowed('https://unauthorized-domain.com', true, allowed), false, 'Unknown origin blocked');
  console.log('[PASS] CORS exact + *.vercel.app wildcard & security boundary checks passed');

  // 3. Verify dist/ output exists and contains zero secret leaks
  const distIndex = path.join(process.cwd(), 'dist', 'index.html');
  assert.ok(fs.existsSync(distIndex), 'dist/index.html must exist after npm run build:web');
  const assetsDir = path.join(process.cwd(), 'dist', 'assets');
  const jsFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
  assert.ok(jsFiles.length > 0, 'Expected Vite JS bundles in dist/assets');
  for (const file of jsFiles) {
    const content = fs.readFileSync(path.join(assetsDir, file), 'utf8');
    assert.ok(!/AIza[0-9A-Za-z_-]{20,}/.test(content), `Real Gemini API key pattern found in ${file}`);
    assert.ok(!/gsk_[0-9A-Za-z_-]{20,}/.test(content), `Real Groq API key pattern found in ${file}`);
    assert.ok(!/sk_live_[0-9A-Za-z_-]{16,}/.test(content), `Real live Clerk secret found in ${file}`);
    assert.ok(!/sk-[0-9A-Za-z]{24,}/.test(content), `Real DeepSeek/OpenAI key pattern found in ${file}`);
  }
  console.log(`[PASS] dist/ verified (${jsFiles.length} JS bundles scanned, zero secrets exposed)`);
  console.log('=== ALL VERCEL DEPLOYMENT TESTS PASSED ===');
}

runVercelTests();
