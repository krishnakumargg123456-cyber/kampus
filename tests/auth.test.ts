import 'dotenv/config';
import express from 'express';
import http from 'http';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { registerAuthBackend } from '../server/authBackend.ts';

async function runTests() {
  const dbPath = path.join(process.cwd(), '.kampus_account_db.json');
  const backup = fs.existsSync(dbPath) ? fs.readFileSync(dbPath, 'utf-8') : null;

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  registerAuthBackend(app);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let passed = 0;
  async function check(name: string, fn: () => Promise<void>) {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  }

  const testEmail = `auth_qa_${Date.now()}@kampus.edu.in`;
  let syncedUserId = '';

  try {
    await check('OTP send validates email, enforces 60s duplicate cooldown & rejects bad OTP', async () => {
      const badEmail = await fetch(`${baseUrl}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'not-an-email', purpose: 'login' }),
      });
      assert.strictEqual(badEmail.status, 400);

      const okOtp = await fetch(`${baseUrl}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testEmail, purpose: 'login' }),
      });
      assert.strictEqual(okOtp.status, 200);

      // Immediate duplicate request triggers 429 cooldown
      const dupOtp = await fetch(`${baseUrl}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testEmail, purpose: 'login' }),
      });
      assert.strictEqual(dupOtp.status, 429);

      // Incorrect OTP returns 400
      const wrongVerify = await fetch(`${baseUrl}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testEmail, code: '000000', purpose: 'login' }),
      });
      assert.strictEqual(wrongVerify.status, 400);
    });

    await check('Registration blocks unverified requests without verificationToken (403)', async () => {
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Aarav Test',
          email: testEmail,
          password: 'Password123',
        }),
      });
      assert.strictEqual(res.status, 403);
    });

    await check('Sync-profile provisions Clerk student & honors hasCompletedOnboarding=false', async () => {
      const res = await fetch(`${baseUrl}/api/auth/sync-profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clerkId: `user_qa_${Date.now()}`,
          email: testEmail,
          fullName: 'Aarav Test',
          college: 'IIT Bombay',
          course: 'B.Tech',
          branch: 'CSE',
          semester: '3',
          hasCompletedOnboarding: false,
        }),
      });
      assert.strictEqual(res.status, 201);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.strictEqual(data.hasCompletedOnboarding, false);
      syncedUserId = data.user.userId;
      assert(syncedUserId);
    });

    await check('Complete-onboarding persists interests & skills and transitions to completed state', async () => {
      const res = await fetch(`${baseUrl}/api/auth/complete-onboarding`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: syncedUserId,
          fullName: 'Aarav Test',
          email: testEmail,
          onboardingData: {
            college: 'IIT Bombay',
            course: 'B.Tech',
            semester: '3',
            interests: ['Artificial Intelligence', 'Internships & Placements'],
            skills: ['TypeScript', 'React Native'],
          },
        }),
      });
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.strictEqual(data.user.hasCompletedOnboarding, true);
      assert(data.user.interests.includes('Artificial Intelligence'));
    });

    await check('Reset-password rejects invalid/expired tokens and /api/auth/me requires valid auth', async () => {
      const badReset = await fetch(`${baseUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testEmail, code: '999999', newPassword: 'NewPassword99' }),
      });
      assert.strictEqual(badReset.status, 400);

      const unauthMe = await fetch(`${baseUrl}/api/auth/me`);
      assert.strictEqual(unauthMe.status, 401);
    });

    console.log(`\nALL ${passed} AUTH & ONBOARDING TEST SUITES PASSED.`);
  } finally {
    server.close();
    if (backup !== null) {
      fs.writeFileSync(dbPath, backup, 'utf-8');
    } else if (fs.existsSync(dbPath)) {
      fs.unlinkSync(dbPath);
    }
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
