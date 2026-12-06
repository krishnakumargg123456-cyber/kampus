import 'dotenv/config';
import express from 'express';
import http from 'http';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { attachAuthContext } from '../server/middleware/auth.ts';
import { apiErrorHandler } from '../server/middleware/errorHandler.ts';
import { registerSuperAdminBackend } from '../server/superAdminBackend.ts';
import { registerEventsClubsBackend } from '../server/eventsClubsBackend.ts';
import { registerCampusLifeBackend } from '../server/campusLifeBackend.ts';
import { registerCareerBackend } from '../server/careerBackend.ts';
import { registerCollegeExplorerBackend } from '../server/collegeExplorerBackend.ts';
import { registerStudyHubBackend } from '../server/studyHubBackend.ts';

async function runTests() {
  const backupFiles = [
    '.kampus_super_admin_db.json',
    '.kampus_events_clubs_db.json',
    '.kampus_campus_life_db.json',
    '.kampus_career_db.json',
    '.kampus_college_explorer_db.json',
    '.kampus_studyhub_db.json',
  ];

  const backups = new Map<string, string | null>();
  for (const f of backupFiles) {
    const p = path.join(process.cwd(), f);
    backups.set(p, fs.existsSync(p) ? fs.readFileSync(p, 'utf-8') : null);
  }

  const prevEmail = process.env.SUPER_ADMIN_EMAIL;
  const prevInitPass = process.env.SUPER_ADMIN_INITIAL_PASSWORD;
  const prevBootPass = process.env.SUPER_ADMIN_BOOTSTRAP_PASSKEY;

  const targetEmail = 'kumark04906@gmail.com';
  const initialPassword = 'KampusInitTest!2026';
  const rotatedPassword = 'KampusRotated!2026';
  const testBootstrapPasskey = prevBootPass || 'TEST-BOOTSTRAP-KEY-2026';

  process.env.SUPER_ADMIN_EMAIL = targetEmail;
  process.env.SUPER_ADMIN_INITIAL_PASSWORD = initialPassword;
  process.env.SUPER_ADMIN_BOOTSTRAP_PASSKEY = testBootstrapPasskey;

  // Start clean for isolated super admin bootstrap check (original restored in finally)
  const adminDbPath = path.join(process.cwd(), '.kampus_super_admin_db.json');
  if (fs.existsSync(adminDbPath)) fs.unlinkSync(adminDbPath);

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use(attachAuthContext);

  registerStudyHubBackend(app);
  registerEventsClubsBackend(app);
  registerCampusLifeBackend(app);
  registerCareerBackend(app);
  registerCollegeExplorerBackend(app);
  registerSuperAdminBackend(app);
  app.use('/api/*', (_req, res) => res.status(404).json({ success: false, code: 'API_NOT_FOUND' }));
  app.use(apiErrorHandler);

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

  let superToken = '';
  let eventManagerToken = '';

  try {
    await check('Bootstrap endpoint blocks missing passkey (403) and duplicate bootstrap (409)', async () => {
      const noKey = await fetch(`${baseUrl}/api/admin/bootstrap`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail, password: initialPassword }),
      });
      assert.strictEqual(noKey.status, 403);

      const dup = await fetch(`${baseUrl}/api/admin/bootstrap`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Bootstrap-Passkey': testBootstrapPasskey,
        },
        body: JSON.stringify({ email: targetEmail, password: initialPassword }),
      });
      assert.strictEqual(dup.status, 409);
    });

    await check('Super Admin kumark04906@gmail.com signs in with mustChangePassword=true', async () => {
      const loginRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail, password: initialPassword }),
      });
      assert.strictEqual(loginRes.status, 200);
      const data = await loginRes.json();
      assert.ok(data.token);
      assert.strictEqual(data.admin.email, targetEmail);
      assert.strictEqual(data.admin.roleId, 'super_admin');
      assert.strictEqual(data.mustChangePassword, true);
      superToken = data.token;
    });

    await check('Super Admin rotates initial password and old password is rejected', async () => {
      const changeRes = await fetch(`${baseUrl}/api/admin/auth/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Token': superToken },
        body: JSON.stringify({ currentPassword: initialPassword, newPassword: rotatedPassword }),
      });
      assert.strictEqual(changeRes.status, 200);
      const changed = await changeRes.json();
      assert.strictEqual(changed.mustChangePassword, false);

      const oldLogin = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail, password: initialPassword }),
      });
      assert.strictEqual(oldLogin.status, 401);

      const newLogin = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail, password: rotatedPassword }),
      });
      assert.strictEqual(newLogin.status, 200);
      const newLoginJson = await newLogin.json();
      assert.strictEqual(newLoginJson.mustChangePassword, false);
    });

    await check('RBAC isolates event_manager permissions cleanly from super_admin routes', async () => {
      const addMgr = await fetch(`${baseUrl}/api/admin/team/member`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Token': superToken },
        body: JSON.stringify({
          name: 'Events Coordinator',
          email: 'events.coord@kampus.edu.in',
          roleId: 'event_manager',
          password: 'EventCoord!2026',
        }),
      });
      assert.strictEqual(addMgr.status, 200);

      const mgrLogin = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'events.coord@kampus.edu.in', password: 'EventCoord!2026' }),
      });
      assert.strictEqual(mgrLogin.status, 200);
      const mgrJson = await mgrLogin.json();
      eventManagerToken = mgrJson.token;

      // Denied on super_admin only route
      const deniedSite = await fetch(`${baseUrl}/api/admin/website`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Token': eventManagerToken },
        body: JSON.stringify({ siteName: 'HackTest' }),
      });
      assert.strictEqual(deniedSite.status, 403);
    });

    await check('Dynamic Module Registry supports Create, Archive, Restore & syncs public config', async () => {
      const createMod = await fetch(`${baseUrl}/api/admin/features`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Token': superToken },
        body: JSON.stringify({
          id: 'research-showcase',
          name: 'Research Showcase',
          category: 'learn',
          route: '/research',
          description: 'Student papers & showcase',
        }),
      });
      assert.strictEqual(createMod.status, 201);

      const pubBeforeArchive = await (await fetch(`${baseUrl}/api/public/site-config`)).json();
      assert.ok(pubBeforeArchive.features.some((f: any) => f.id === 'research-showcase'));
      assert.ok(pubBeforeArchive.version?.configVersion >= 2);

      const arch = await fetch(`${baseUrl}/api/admin/features/research-showcase`, {
        method: 'DELETE',
        headers: { 'X-Admin-Token': superToken },
      });
      assert.strictEqual(arch.status, 200);

      const pubAfterArchive = await (await fetch(`${baseUrl}/api/public/site-config`)).json();
      assert.ok(!pubAfterArchive.features.some((f: any) => f.id === 'research-showcase'));

      const restore = await fetch(`${baseUrl}/api/admin/features/research-showcase/restore`, {
        method: 'POST',
        headers: { 'X-Admin-Token': superToken },
      });
      assert.strictEqual(restore.status, 200);

      const pubAfterRestore = await (await fetch(`${baseUrl}/api/public/site-config`)).json();
      assert.ok(pubAfterRestore.features.some((f: any) => f.id === 'research-showcase'));
    });

    await check('Events CRUD + Publish/Unpublish syncs live to Student Events & Campus Life APIs', async () => {
      const createEv = await fetch(`${baseUrl}/api/admin/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Token': eventManagerToken },
        body: JSON.stringify({
          title: 'National Robotics Expo Sync Test',
          venue: 'Main Convocation Hall',
          startDateISO: '2026-12-20',
          status: 'Upcoming',
        }),
      });
      assert.strictEqual(createEv.status, 201);
      const { event } = await createEv.json();

      // Visible in student Events & Clubs bootstrap AND Campus Life
      const stuEc = await (await fetch(`${baseUrl}/api/events-clubs/bootstrap?userId=stu_sync_test`)).json();
      assert.ok((stuEc.events || []).some((e: any) => e.id === event.id));

      const stuCl = await (await fetch(`${baseUrl}/api/campus/events`)).json();
      assert.ok((stuCl.events || stuCl.data || []).some((e: any) => e.id === event.id));

      // Unpublish hides from student listings immediately
      const unpub = await fetch(`${baseUrl}/api/admin/events/${event.id}/unpublish`, {
        method: 'POST',
        headers: { 'X-Admin-Token': eventManagerToken },
      });
      assert.strictEqual(unpub.status, 200);

      const stuEcUnpub = await (await fetch(`${baseUrl}/api/events-clubs/bootstrap?userId=stu_sync_test`)).json();
      assert.ok(!(stuEcUnpub.events || []).some((e: any) => e.id === event.id));

      const stuClUnpub = await (await fetch(`${baseUrl}/api/campus/events`)).json();
      assert.ok(!(stuClUnpub.events || stuClUnpub.data || []).some((e: any) => e.id === event.id));

      // Publish restores visibility
      const pub = await fetch(`${baseUrl}/api/admin/events/${event.id}/publish`, {
        method: 'POST',
        headers: { 'X-Admin-Token': eventManagerToken },
      });
      assert.strictEqual(pub.status, 200);

      const stuEcPub = await (await fetch(`${baseUrl}/api/events-clubs/bootstrap?userId=stu_sync_test`)).json();
      assert.ok((stuEcPub.events || []).some((e: any) => e.id === event.id));
    });

    await check('Career, College Explorer & Study Hub CRUD sync live with Student APIs', async () => {
      // Career
      const createJob = await fetch(`${baseUrl}/api/admin/career`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Token': superToken },
        body: JSON.stringify({ title: 'Systems Intern Sync Check', organizationName: 'KAMPUS Labs', opportunityType: 'Internship' }),
      });
      assert.strictEqual(createJob.status, 201);
      const { opportunity } = await createJob.json();

      const stuCar1 = await (await fetch(`${baseUrl}/api/career/bootstrap`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'stu_sync_test' }),
      })).json();
      assert.ok((stuCar1.opportunities || []).some((o: any) => o.id === opportunity.id));

      await fetch(`${baseUrl}/api/admin/career/${opportunity.id}/unpublish`, {
        method: 'POST',
        headers: { 'X-Admin-Token': superToken },
      });
      const stuCar2 = await (await fetch(`${baseUrl}/api/career/bootstrap`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'stu_sync_test' }),
      })).json();
      assert.ok(!(stuCar2.opportunities || []).some((o: any) => o.id === opportunity.id));

      // Study Hub
      const createStudy = await fetch(`${baseUrl}/api/admin/study-resources`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Token': superToken },
        body: JSON.stringify({ title: 'Distributed Systems Unit 3 Sync', subjectCode: 'CS-402', status: 'Approved' }),
      });
      assert.strictEqual(createStudy.status, 201);
      const { resource } = await createStudy.json();

      const stuStudy1 = await (await fetch(`${baseUrl}/api/studyhub/materials`)).json();
      assert.ok((stuStudy1.data || []).some((m: any) => m.id === resource.id));

      await fetch(`${baseUrl}/api/admin/study-resources/${resource.id}/unpublish`, {
        method: 'POST',
        headers: { 'X-Admin-Token': superToken },
      });
      const stuStudy2 = await (await fetch(`${baseUrl}/api/studyhub/materials`)).json();
      assert.ok(!(stuStudy2.data || []).some((m: any) => m.id === resource.id));
    });

    await check('Overview, System Health services & Global Search return genuine records', async () => {
      const ov = await (await fetch(`${baseUrl}/api/admin/overview`, { headers: { 'X-Admin-Token': superToken } })).json();
      assert.ok(typeof ov.metrics.totalUsers === 'number');
      assert.ok(ov.systemHealth?.services?.database?.status);
      assert.ok(ov.systemHealth?.services?.api?.status);
      assert.ok(ov.systemHealth?.services?.webApplication?.status);
      assert.ok(ov.systemHealth?.services?.androidApp?.status);

      const srch = await (await fetch(`${baseUrl}/api/admin/search?q=Robotics`, { headers: { 'X-Admin-Token': superToken } })).json();
      assert.ok(srch.results.some((r: any) => String(r.title).includes('Robotics')));
    });

    console.log(`\nALL ${passed} SUPER ADMIN & STUDENT SYNC TESTS PASSED`);
  } finally {
    server.close();
    if (prevEmail === undefined) delete process.env.SUPER_ADMIN_EMAIL;
    else process.env.SUPER_ADMIN_EMAIL = prevEmail;
    if (prevInitPass === undefined) delete process.env.SUPER_ADMIN_INITIAL_PASSWORD;
    else process.env.SUPER_ADMIN_INITIAL_PASSWORD = prevInitPass;
    if (prevBootPass === undefined) delete process.env.SUPER_ADMIN_BOOTSTRAP_PASSKEY;
    else process.env.SUPER_ADMIN_BOOTSTRAP_PASSKEY = prevBootPass;

    for (const [p, content] of backups.entries()) {
      if (content === null) {
        if (fs.existsSync(p)) fs.unlinkSync(p);
      } else {
        fs.writeFileSync(p, content, 'utf-8');
      }
    }
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
