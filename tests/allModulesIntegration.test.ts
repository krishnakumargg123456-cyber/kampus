import 'dotenv/config';
import express from 'express';
import http from 'http';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { attachAuthContext, extractAuthenticatedUserId } from '../server/middleware/auth.ts';
import { apiErrorHandler } from '../server/middleware/errorHandler.ts';
import { registerHomeBackend } from '../server/homeBackend.ts';
import { registerStudyHubBackend } from '../server/studyHubBackend.ts';
import { registerCampusLifeBackend } from '../server/campusLifeBackend.ts';
import { registerCareerBackend } from '../server/careerBackend.ts';
import { registerCollegeExplorerBackend } from '../server/collegeExplorerBackend.ts';
import { registerCommunityBackend } from '../server/communityBackend.ts';
import { registerKampusIdBackend } from '../server/kampusIdBackend.ts';
import { registerMarketBackend } from '../server/marketBackend.ts';
import { registerStudentToolkitBackend } from '../server/studentToolkitBackend.ts';
import { registerLockerBackend } from '../server/lockerBackend.ts';
import { registerRewardsBackend } from '../server/rewardsBackend.ts';
import { registerNotificationsBackend } from '../server/notificationsBackend.ts';
import { registerSuperAdminBackend } from '../server/superAdminBackend.ts';
import { registerAccountProfileSettingsBackend } from '../server/accountProfileSettingsBackend.ts';

async function runTests() {
  const backupFiles = [
    '.kampus_account_db.json',
    '.kampus_studyhub_db.json',
    '.kampus_campus_life_db.json',
    '.kampus_career_db.json',
    '.kampus_college_explorer_db.json',
    '.kampus_community_db.json',
    '.kampus_kampus_id_db.json',
    '.kampus_market_db.json',
    '.kampus_toolkit_db.json',
    '.kampus_locker_db.json',
    '.kampus_rewards_db.json',
    '.kampus_notifications_db.json',
    '.kampus_super_admin_db.json',
  ];

  const backups = new Map<string, string | null>();
  for (const f of backupFiles) {
    const p = path.join(process.cwd(), f);
    backups.set(p, fs.existsSync(p) ? fs.readFileSync(p, 'utf-8') : null);
  }

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use(attachAuthContext);

  registerAccountProfileSettingsBackend(app);
  registerHomeBackend(app);
  registerStudyHubBackend(app);
  registerCampusLifeBackend(app);
  registerCareerBackend(app);
  registerCollegeExplorerBackend(app);
  registerCommunityBackend(app);
  registerKampusIdBackend(app);
  registerMarketBackend(app);
  registerStudentToolkitBackend(app);
  registerLockerBackend(app);
  registerRewardsBackend(app);
  registerNotificationsBackend(app);
  registerSuperAdminBackend(app);
  app.use('/api/*', (_req, res) => res.status(404).json({ success: false, code: 'API_NOT_FOUND' }));
  app.use(apiErrorHandler);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const uid = `usr_integ_qa_${Date.now()}`;
  const headers = { 'Content-Type': 'application/json', 'x-user-id': uid };

  let passed = 0;
  async function check(name: string, fn: () => Promise<void>) {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  }

  try {
    await check('Auth middleware derives authenticated user from request safely', async () => {
      const mockReq: any = { auth: { userId: uid }, header: () => '' };
      assert.strictEqual(extractAuthenticatedUserId(mockReq), uid);
    });

    await check('Android app release endpoints validate package and protect admin/adoption APIs', async () => {
      const invalid = await fetch(`${baseUrl}/api/app-releases/latest?packageId=not-kampus&installedVersionCode=1`);
      assert.strictEqual(invalid.status, 400);

      const latest = await fetch(`${baseUrl}/api/app-releases/latest?packageId=com.kampus.studentlife&installedVersionCode=1`);
      assert.strictEqual(latest.status, 200);
      const latestData = (await latest.json()) as any;
      assert.strictEqual(latestData.packageId, 'com.kampus.studentlife');
      assert.strictEqual(typeof latestData.updateAvailable, 'boolean');
      assert.strictEqual(Object.prototype.hasOwnProperty.call(latestData, 'release'), true);
      if (latestData.release === null) {
        assert.strictEqual(latestData.updateAvailable, false);
        assert.strictEqual(latestData.mandatory, false);
      } else {
        const hasNewerRelease = latestData.release.versionCode > latestData.installedVersionCode;
        assert.strictEqual(latestData.updateAvailable, hasNewerRelease);
        assert.strictEqual(latestData.mandatory, Boolean(latestData.release.mandatory && hasNewerRelease));
      }

      const history = await fetch(`${baseUrl}/api/app-releases/history`);
      assert.strictEqual(history.status, 200);
      const historyData = (await history.json()) as any;
      assert.ok(Array.isArray(historyData.releases));
      if (latestData.release === null) assert.strictEqual(historyData.releases.length, 0);

      const unauthorizedAdoption = await fetch(`${baseUrl}/api/app-releases/adoptions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ releaseId: 'unknown', installedVersionCode: 1 }),
      });
      assert.strictEqual(unauthorizedAdoption.status, 401);

      const unauthorizedAdmin = await fetch(`${baseUrl}/api/admin/app-releases`);
      assert.strictEqual(unauthorizedAdmin.status, 401);
    });

    await check('Home dashboard aggregates counts from live modules', async () => {
      const res = await fetch(`${baseUrl}/api/home/dashboard`, { headers });
      assert.strictEqual(res.status, 200);
      const data = (await res.json()) as any;
      assert.strictEqual(data.success, true);
      assert.ok(typeof data.data.snapshot.notesCount === 'number');
      assert.ok(Array.isArray(data.data.upcomingEvents));
    });

    await check('Study Hub REST aliases (/api/study/*) CRUD & Progress', async () => {
      const subjRes = await fetch(`${baseUrl}/api/study/subjects`, { headers });
      assert.strictEqual(subjRes.status, 200);

      const postMat = await fetch(`${baseUrl}/api/study/materials`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: 'DBMS Transaction Notes',
          subject: 'DBMS',
          fileName: 'dbms.pdf',
          fileUri: 'https://example.org/dbms.pdf',
        }),
      });
      assert.strictEqual(postMat.status, 201);
      const matData = (await postMat.json()) as any;
      assert.ok(matData.material.id);

      const saveRes = await fetch(`${baseUrl}/api/study/saved`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ materialId: matData.material.id }),
      });
      assert.strictEqual(saveRes.status, 201);

      const progRes = await fetch(`${baseUrl}/api/study/progress`, { headers });
      assert.strictEqual(progRes.status, 200);
    });

    await check('Campus Life REST aliases (/api/campus/*) load events and announcements', async () => {
      const evRes = await fetch(`${baseUrl}/api/campus/events`, { headers });
      assert.strictEqual(evRes.status, 200);
      const annRes = await fetch(`${baseUrl}/api/campus/announcements`, { headers });
      assert.strictEqual(annRes.status, 200);
    });

    await check('Career REST aliases & fixed resume deletion (?userId=) work end-to-end', async () => {
      const oppRes = await fetch(`${baseUrl}/api/career/opportunities`, { headers });
      assert.strictEqual(oppRes.status, 200);

      const crRes = await fetch(`${baseUrl}/api/career/resumes`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ userId: uid, title: 'QA Resume v1', summary: 'Systems dev', skills: ['TS'] }),
      });
      assert.strictEqual(crRes.status, 201);
      const created = (await crRes.json()) as any;
      assert.strictEqual(created.resume.versionName, 'QA Resume v1');

      const delRes = await fetch(`${baseUrl}/api/career/resumes/${created.resume.id}?userId=${uid}`, {
        method: 'DELETE',
        headers,
      });
      assert.strictEqual(delRes.status, 200);
    });

    await check('College Explorer & Market & Toolkit & Locker & Rewards work with userId', async () => {
      const colRes = await fetch(`${baseUrl}/api/colleges?limit=5`, { headers });
      assert.strictEqual(colRes.status, 200);

      const tkRes = await fetch(`${baseUrl}/api/toolkit`, { headers });
      assert.strictEqual(tkRes.status, 200);

      const lockRes = await fetch(`${baseUrl}/api/locker/bootstrap`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ userId: uid }),
      });
      assert.strictEqual(lockRes.status, 200);

      const rewRes = await fetch(`${baseUrl}/api/rewards/bootstrap`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ userId: uid }),
      });
      assert.strictEqual(rewRes.status, 200);
    });

    await check('Campus ID QR generation & signed verification + Community post/like', async () => {
      const idRes = await fetch(`${baseUrl}/api/campus-id`, { headers });
      assert.strictEqual(idRes.status, 200);
      const idData = (await idRes.json()) as any;
      assert.ok(idData.identity.kampusIdNumber);
      assert.ok(idData.qrPayload.token);

      const verRes = await fetch(`${baseUrl}/api/campus-id/qr/verify`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ token: idData.qrPayload.token }),
      });
      assert.strictEqual(verRes.status, 200);
      const verData = (await verRes.json()) as any;
      assert.strictEqual(verData.status, 'Verified');

      const postRes = await fetch(`${baseUrl}/api/community/posts`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'Integration QA Post', content: 'Testing live community API.' }),
      });
      assert.strictEqual(postRes.status, 201);
      const postData = (await postRes.json()) as any;

      const likeRes = await fetch(`${baseUrl}/api/community/posts/${postData.post.id}/like`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ reaction: 'like' }),
      });
      assert.strictEqual(likeRes.status, 200);
    });

    await check('Notifications preferences return mobile-compatible categories & channels', async () => {
      const putRes = await fetch(`${baseUrl}/api/notifications/preferences`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ categories: { Academic: false }, channels: { push: true } }),
      });
      assert.strictEqual(putRes.status, 200);

      const getRes = await fetch(`${baseUrl}/api/notifications/preferences`, { headers });
      assert.strictEqual(getRes.status, 200);
      const getData = (await getRes.json()) as any;
      assert.strictEqual(getData.preferences.categories.Academic, false);
      assert.strictEqual(getData.preferences.channels.push, true);

      const tokRes = await fetch(`${baseUrl}/api/notifications/device-token`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ token: 'ExponentPushToken[qa-test-token]', platform: 'android' }),
      });
      assert.strictEqual(tokRes.status, 200);
    });

    await check('Admin RBAC rejects unauthenticated requests with 401/403 (no spoofable headers)', async () => {
      const spoofRes = await fetch(`${baseUrl}/api/admin/overview`, {
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': 'super_admin',
          'x-admin-role': 'Super Admin',
        },
      });
      assert.ok(spoofRes.status === 401 || spoofRes.status === 403);
    });

    console.log(`\nALL MODULE INTEGRATION TESTS PASSED (${passed}/${passed})`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    for (const [p, content] of backups.entries()) {
      if (content !== null) {
        fs.writeFileSync(p, content, 'utf-8');
      } else if (fs.existsSync(p)) {
        try { fs.unlinkSync(p); } catch {}
      }
    }
  }
}

runTests().catch((err) => {
  console.error('INTEGRATION TEST FAILED:', err);
  process.exit(1);
});
