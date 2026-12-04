import 'dotenv/config';
import express from 'express';
import http from 'http';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { registerAccountProfileSettingsBackend } from '../server/accountProfileSettingsBackend.ts';

async function runTests() {
  const accountDbPath = path.join(process.cwd(), '.kampus_account_db.json');
  const notifDbPath = path.join(process.cwd(), '.kampus_notifications_db.json');
  const accountBackup = fs.existsSync(accountDbPath) ? fs.readFileSync(accountDbPath, 'utf-8') : null;
  const notifBackup = fs.existsSync(notifDbPath) ? fs.readFileSync(notifDbPath, 'utf-8') : null;

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  registerAccountProfileSettingsBackend(app);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const testUserId = `usr_settings_qa_${Date.now()}`;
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
    await check('GET /api/settings initializes defaults cleanly', async () => {
      const res = await fetch(`${baseUrl}/api/settings`, { headers });
      assert.strictEqual(res.status, 200);
      const data = (await res.json()) as any;
      assert.strictEqual(data.success, true);
      assert.strictEqual(data.settings.appearance.reduceMotion, false);
      assert.strictEqual(data.settings.languageRegion.language, 'en');
      assert.strictEqual(data.settings.notifications.studyReminders, true);
    });

    await check('PATCH /api/settings deep-merges appearance, reduceMotion & language without clobbering sibling fields', async () => {
      const res1 = await fetch(`${baseUrl}/api/settings`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          appearance: { theme: 'dark', reduceMotion: true },
          languageRegion: { language: 'hi' },
        }),
      });
      assert.strictEqual(res1.status, 200);
      const d1 = (await res1.json()) as any;
      assert.strictEqual(d1.settings.appearance.theme, 'dark');
      assert.strictEqual(d1.settings.appearance.reduceMotion, true);
      assert.strictEqual(d1.settings.appearance.density, 'comfortable');
      assert.strictEqual(d1.settings.languageRegion.language, 'hi');
      assert.strictEqual(d1.settings.languageRegion.timezone, 'Asia/Kolkata');

      // Re-fetch verifies persistence
      const res2 = await fetch(`${baseUrl}/api/settings`, { headers });
      const d2 = (await res2.json()) as any;
      assert.strictEqual(d2.settings.appearance.reduceMotion, true);
      assert.strictEqual(d2.settings.languageRegion.language, 'hi');
    });

    await check('PATCH /api/settings/notifications safely handles notificationsBackend.ts pre-seeded schema (regression)', async () => {
      // Simulate notificationsBackend.ts creating preferencesByUser[testUserId] without study/system keys
      const notifDb = fs.existsSync(notifDbPath)
        ? JSON.parse(fs.readFileSync(notifDbPath, 'utf-8'))
        : { preferencesByUser: {} };
      notifDb.preferencesByUser = notifDb.preferencesByUser || {};
      notifDb.preferencesByUser[testUserId] = {
        userId: testUserId,
        modules: {
          academic: { studyReminders: true, examAlerts: true, assignmentUpdates: true, goalReminders: true },
          community: { mentions: true, replies: true, comments: true, announcements: true },
          events: { eventReminders: true, registrationUpdates: true, clubAnnouncements: true },
        },
      };
      fs.writeFileSync(notifDbPath, JSON.stringify(notifDb, null, 2), 'utf-8');

      // Toggling all 5 settings must succeed with HTTP 200 instead of TypeError HTTP 500
      const patchRes = await fetch(`${baseUrl}/api/settings/notifications`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          studyReminders: false,
          assignmentDeadlines: false,
          campusEvents: false,
          communityAlerts: false,
          announcements: false,
        }),
      });
      assert.strictEqual(patchRes.status, 200);
      const patched = (await patchRes.json()) as any;
      assert.strictEqual(patched.success, true);
      assert.strictEqual(patched.preferences.studyReminders, false);
      assert.strictEqual(patched.preferences.assignmentDeadlines, false);
      assert.strictEqual(patched.preferences.campusEvents, false);
      assert.strictEqual(patched.preferences.communityAlerts, false);
      assert.strictEqual(patched.preferences.announcements, false);

      // Re-reading returns updated state
      const getRes = await fetch(`${baseUrl}/api/settings/notifications`, { headers });
      assert.strictEqual(getRes.status, 200);
      const got = (await getRes.json()) as any;
      assert.strictEqual(got.preferences.studyReminders, false);
      assert.strictEqual(got.preferences.announcements, false);
    });

    await check('PATCH /api/settings/privacy updates visibility, activityVisibility (notes/achievements/events) & discovery', async () => {
      const res = await fetch(`${baseUrl}/api/settings/privacy`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          profileVisibility: 'Private',
          activityVisibility: { notes: false, achievements: false, events: false },
          discovery: { searchableByStudents: false },
        }),
      });
      assert.strictEqual(res.status, 200);
      const data = (await res.json()) as any;
      assert.strictEqual(data.privacy.profileVisibility, 'Private');
      assert.strictEqual(data.privacy.activityVisibility.notes, false);
      assert.strictEqual(data.privacy.activityVisibility.achievements, false);
      assert.strictEqual(data.privacy.activityVisibility.events, false);
      assert.strictEqual(data.privacy.discovery.searchableByStudents, false);
    });

    await check('POST /api/settings/support-tickets logs ticket and accepts authenticated header fallback', async () => {
      const res = await fetch(`${baseUrl}/api/settings/support-tickets`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          category: 'Bug Report',
          subject: 'Unable to toggle announcements',
          description: 'Verifying real support ticket submission from Settings screen.',
        }),
      });
      assert.strictEqual(res.status, 201);
      const data = (await res.json()) as any;
      assert.strictEqual(data.success, true);
      assert.ok(String(data.ticket.id).startsWith('TKT-'));
      assert.strictEqual(data.ticket.category, 'Bug Report');
      assert.strictEqual(data.ticket.userId, testUserId);

      // Empty subject returns HTTP 400 cleanly
      const bad = await fetch(`${baseUrl}/api/settings/support-tickets`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ subject: '   ', description: 'missing subject' }),
      });
      assert.strictEqual(bad.status, 400);
    });

    await check('POST /api/account/export and GET /api/account return expected payload', async () => {
      const accRes = await fetch(`${baseUrl}/api/account`, { headers });
      assert.strictEqual(accRes.status, 200);
      const acc = (await accRes.json()) as any;
      assert.strictEqual(acc.account.userId, testUserId);

      const expRes = await fetch(`${baseUrl}/api/account/export`, {
        method: 'POST',
        headers,
      });
      assert.strictEqual(expRes.status, 200);
      const exp = (await expRes.json()) as any;
      assert.strictEqual(exp.success, true);
      assert.strictEqual(exp.data.userId, testUserId);
      assert.strictEqual(exp.data.settings.privacy.profileVisibility, 'Private');
    });

    console.log(`\nALL SETTINGS TESTS PASSED (${passed} checks).`);
  } finally {
    server.close();
    if (accountBackup !== null) {
      fs.writeFileSync(accountDbPath, accountBackup, 'utf-8');
    } else if (fs.existsSync(accountDbPath)) {
      fs.unlinkSync(accountDbPath);
    }
    if (notifBackup !== null) {
      fs.writeFileSync(notifDbPath, notifBackup, 'utf-8');
    } else if (fs.existsSync(notifDbPath)) {
      fs.unlinkSync(notifDbPath);
    }
  }
}

runTests().catch((err) => {
  console.error('SETTINGS TEST FAILED:', err);
  process.exit(1);
});
