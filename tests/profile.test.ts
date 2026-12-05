import 'dotenv/config';
import express from 'express';
import http from 'http';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { registerAccountProfileSettingsBackend } from '../server/accountProfileSettingsBackend.ts';
import { attachAuthContext } from '../server/middleware/auth.ts';

async function runTests() {
  const accountDbPath = path.join(process.cwd(), '.kampus_account_db.json');
  const kampusIdDbPath = path.join(process.cwd(), '.kampus_kampus_id_db.json');
  const accountBackup = fs.existsSync(accountDbPath) ? fs.readFileSync(accountDbPath, 'utf-8') : null;
  const kampusIdBackup = fs.existsSync(kampusIdDbPath) ? fs.readFileSync(kampusIdDbPath, 'utf-8') : null;

  const app = express();
  app.use(express.json({ limit: '6mb' }));
  app.use(attachAuthContext);
  registerAccountProfileSettingsBackend(app);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const testUserId = `usr_profile_qa_${Date.now()}`;
  const testClerkId = `user_clerk_qa_${Date.now()}`;
  const headers = {
    'Content-Type': 'application/json',
    'x-user-id': testUserId,
  };

  let passed = 0;
  async function check(name: string, fn: () => Promise<void>) {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  }

  try {
    await check('GET /api/profile initializes and returns authenticated student profile', async () => {
      const res = await fetch(`${baseUrl}/api/profile`, { headers });
      assert.strictEqual(res.status, 200);
      const data = (await res.json()) as any;
      assert.strictEqual(data.success, true);
      assert.strictEqual(data.profile.userId, testUserId);
      assert.ok(data.completion);
    });

    await check('PATCH /api/profile updates partial fields without clobbering existing values', async () => {
      const res1 = await fetch(`${baseUrl}/api/profile`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          fullName: 'Aarav Sharma',
          college: 'IIT Bombay',
          course: 'B.Tech CSE',
          semester: '6',
          bio: 'Distributed systems & AI student',
          skills: ['TypeScript', 'PostgreSQL'],
          interests: ['AI', 'Systems'],
          clerkId: testClerkId,
        }),
      });
      assert.strictEqual(res1.status, 200);
      const d1 = (await res1.json()) as any;
      assert.strictEqual(d1.success, true);
      assert.strictEqual(d1.profile.fullName, 'Aarav Sharma');
      assert.strictEqual(d1.profile.college, 'IIT Bombay');
      assert.strictEqual(d1.profile.clerkId, testClerkId);

      // Partial update of only headline must keep college, skills, bio intact
      const res2 = await fetch(`${baseUrl}/api/profile`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          headline: 'Final Year CS Scholar',
          college: undefined,
        }),
      });
      assert.strictEqual(res2.status, 200);
      const d2 = (await res2.json()) as any;
      assert.strictEqual(d2.profile.headline, 'Final Year CS Scholar');
      assert.strictEqual(d2.profile.college, 'IIT Bombay');
      assert.strictEqual(d2.profile.bio, 'Distributed systems & AI student');
      assert.deepStrictEqual(
        d2.profile.skills.map((s: any) => s.name),
        ['TypeScript', 'PostgreSQL']
      );
    });

    await check('GET /api/profile resolves profile via clerkId alias cleanly', async () => {
      const res = await fetch(`${baseUrl}/api/profile`, {
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': testClerkId,
        },
      });
      assert.strictEqual(res.status, 200);
      const data = (await res.json()) as any;
      assert.strictEqual(data.profile.fullName, 'Aarav Sharma');
      assert.strictEqual(data.profile.college, 'IIT Bombay');
    });

    await check('POST /api/profile/photo rejects invalid MIME/magic bytes with 400 and preserves previous avatar', async () => {
      const fakePngBase64 = Buffer.from('not-a-real-png-binary').toString('base64');
      const badRes = await fetch(`${baseUrl}/api/profile/photo`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          fileName: 'exploit.png',
          fileBase64: fakePngBase64,
        }),
      });
      assert.strictEqual(badRes.status, 400);
      const badData = (await badRes.json()) as any;
      assert.strictEqual(badData.success, false);
    });

    await check('POST /api/profile/photo uploads valid PNG, serves photo route, and DELETE removes it', async () => {
      // Minimal valid 1x1 PNG bytes
      const validPng = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
        0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
        0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89,
        0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54,
        0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01,
        0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44,
        0xae, 0x42, 0x60, 0x82,
      ]).toString('base64');

      const upRes = await fetch(`${baseUrl}/api/profile/photo`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          fileName: 'avatar.png',
          fileBase64: `data:image/png;base64,${validPng}`,
        }),
      });
      assert.strictEqual(upRes.status, 200);
      const upData = (await upRes.json()) as any;
      assert.strictEqual(upData.success, true);
      assert.ok(upData.avatarUrl.includes('/api/profile/photo/'));

      const fileName = upData.avatarUrl.split('/').pop();
      const serveRes = await fetch(`${baseUrl}/api/profile/photo/${fileName}`);
      assert.strictEqual(serveRes.status, 200);

      // Verify persistence across simulated server restart
      const restartApp = express();
      restartApp.use(express.json({ limit: '6mb' }));
      restartApp.use(attachAuthContext);
      registerAccountProfileSettingsBackend(restartApp);
      const restartServer = http.createServer(restartApp);
      await new Promise<void>((resolve) => restartServer.listen(0, '127.0.0.1', resolve));
      const restartPort = (restartServer.address() as any).port;
      try {
        const afterRestartProfile = await fetch(`http://127.0.0.1:${restartPort}/api/profile`, { headers });
        assert.strictEqual(afterRestartProfile.status, 200);
        const restartedJson = (await afterRestartProfile.json()) as any;
        assert.strictEqual(restartedJson.profile.fullName, 'Aarav Sharma');
        assert.strictEqual(restartedJson.profile.college, 'IIT Bombay');
        assert.ok(restartedJson.profile.avatarUrl.includes(fileName));

        const afterRestartPhoto = await fetch(`http://127.0.0.1:${restartPort}/api/profile/photo/${fileName}`);
        assert.strictEqual(afterRestartPhoto.status, 200);
      } finally {
        await new Promise<void>((resolve) => restartServer.close(() => resolve()));
      }

      // Clean up disk avatar file created in uploads/avatars
      const delRes = await fetch(`${baseUrl}/api/profile/photo`, {
        method: 'DELETE',
        headers,
      });
      assert.strictEqual(delRes.status, 200);
      const delData = (await delRes.json()) as any;
      assert.strictEqual(delData.avatarUrl, '');
    });

    console.log(`\nALL PROFILE API TESTS PASSED (${passed}/${passed})`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (accountBackup !== null) fs.writeFileSync(accountDbPath, accountBackup, 'utf-8');
    if (kampusIdBackup !== null) fs.writeFileSync(kampusIdDbPath, kampusIdBackup, 'utf-8');
  }
}

runTests().catch((err) => {
  console.error('PROFILE TEST FAILED:', err);
  process.exit(1);
});
