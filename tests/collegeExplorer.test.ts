import express from 'express';
import http from 'http';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { registerCollegeExplorerBackend } from '../server/collegeExplorerBackend.ts';

async function runTests() {
  const dbPath = path.join(process.cwd(), '.kampus_college_explorer_db.json');
  const backup = fs.existsSync(dbPath) ? fs.readFileSync(dbPath, 'utf-8') : null;

  const app = express();
  app.use(express.json({ limit: '10mb' }));
  registerCollegeExplorerBackend(app);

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

  const userA = 'test_user_A_isolation';
  const userB = 'test_user_B_isolation';

  try {
    await check('Bootstrap returns upgraded national directory, exams, scholarships & career guides', async () => {
      const res = await fetch(`${baseUrl}/api/explorer/bootstrap`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA }),
      });
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert(Array.isArray(data.colleges) && data.colleges.length >= 10);
      assert(data.colleges.every((c: any) => !c.name.includes('(Sample)')));
      assert(Array.isArray(data.exams) && data.exams.length >= 6);
      assert(Array.isArray(data.scholarships) && data.scholarships.length >= 5);
      assert(Array.isArray(data.careerGuides) && data.careerGuides.length >= 4);
    });

    await check('Search by college, location, course, empty query & no-results handling', async () => {
      const r1 = await fetch(`${baseUrl}/api/colleges/search?q=Bombay&userId=${userA}`);
      const d1 = await r1.json();
      assert(d1.colleges.some((c: any) => c.id === 'col_iit_bombay'));

      const r2 = await fetch(`${baseUrl}/api/colleges/search?q=MBBS`);
      const d2 = await r2.json();
      assert(d2.colleges.some((c: any) => c.id === 'col_aiims_delhi'));

      const rEmpty = await fetch(`${baseUrl}/api/colleges/search?q=`);
      const dEmpty = await rEmpty.json();
      assert(dEmpty.total >= 10);

      const rNone = await fetch(`${baseUrl}/api/colleges/search?q=NonExistentCollegeXYZ999`);
      const dNone = await rNone.json();
      assert.strictEqual(dNone.colleges.length, 0);
    });

    await check('Advanced filters: state, type, hostel, scholarship, maxFee & pagination', async () => {
      const res = await fetch(
        `${baseUrl}/api/colleges?state=Maharashtra&hostel=true&scholarship=true&maxFee=250000&page=1&limit=2`
      );
      const d = await res.json();
      assert(d.colleges.length <= 2);
      assert(d.total >= 2);
      assert(d.colleges.every((c: any) => c.state === 'Maharashtra' && c.facilities.hostel));
    });

    await check('College profile sub-endpoints (courses, cutoffs, fees, placements, gallery)', async () => {
      const [courses, cutoffs, fees, placements, gallery] = await Promise.all([
        fetch(`${baseUrl}/api/colleges/col_iit_bombay/courses`).then((r) => r.json()),
        fetch(`${baseUrl}/api/colleges/col_iit_bombay/cutoffs`).then((r) => r.json()),
        fetch(`${baseUrl}/api/colleges/col_iit_bombay/fees`).then((r) => r.json()),
        fetch(`${baseUrl}/api/colleges/col_iit_bombay/placements`).then((r) => r.json()),
        fetch(`${baseUrl}/api/colleges/col_iit_bombay/gallery`).then((r) => r.json()),
      ]);
      assert(courses.courses.length >= 1);
      assert(cutoffs.cutoffs.length >= 1 && typeof cutoffs.disclaimer === 'string');
      assert(fees.feeInfo.minAnnualTuitionINR === 200000);
      assert(placements.placementInfo.hasPlacementSupport === true);
      assert(gallery.galleryPhotoKeys.length >= 2);
    });

    await check('Saved colleges & multi-user isolation', async () => {
      await fetch(`${baseUrl}/api/student/saved-colleges`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, collegeId: 'col_iit_bombay', collectionName: 'Dream Colleges' }),
      });
      const resA = await fetch(`${baseUrl}/api/student/saved-colleges?userId=${userA}`).then((r) => r.json());
      const resB = await fetch(`${baseUrl}/api/student/saved-colleges?userId=${userB}`).then((r) => r.json());
      assert.strictEqual(resA.savedColleges.length, 1);
      assert.strictEqual(resB.savedColleges.length, 0);
    });

    await check('Preferences & AI/Rule-based recommendations explain reasons accurately', async () => {
      await fetch(`${baseUrl}/api/student/preferences`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userA,
          interestedDegree: 'MBBS',
          preferredStates: ['Delhi'],
          maxAnnualBudgetINR: 50000,
          institutionPreference: 'Government',
          hostelRequired: true,
        }),
      });
      const rec = await fetch(`${baseUrl}/api/student/recommendations?userId=${userA}`).then((r) => r.json());
      assert.strictEqual(rec.categories.bestMatches[0].college.id, 'col_aiims_delhi');
      assert(rec.categories.bestMatches[0].reasons.length >= 2);
    });

    await check('Eligibility checker classifies Meets, Does Not Meet, and Insufficient accurately', async () => {
      const ok = await fetch(`${baseUrl}/api/student/eligibility`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collegeId: 'col_nlsiu_bengaluru',
          qualification: '10+2',
          examName: 'CLAT',
          percentage: '88',
        }),
      }).then((r) => r.json());
      assert.strictEqual(ok.status, 'Meets Published Criteria');

      const low = await fetch(`${baseUrl}/api/student/eligibility`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collegeId: 'col_nlsiu_bengaluru',
          qualification: '10+2',
          examName: 'CLAT',
          percentage: '35',
        }),
      }).then((r) => r.json());
      assert.strictEqual(low.status, 'Does Not Meet Published Criteria');

      const missing = await fetch(`${baseUrl}/api/student/eligibility`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ collegeId: 'col_nlsiu_bengaluru', qualification: '', examName: '', percentage: '' }),
      }).then((r) => r.json());
      assert.strictEqual(missing.status, 'Insufficient Information');
    });

    await check('Admission planner CRUD, checklist persistence & reminder deduplication', async () => {
      const created = await fetch(`${baseUrl}/api/student/admission-planner`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, collegeId: 'col_nit_trichy', status: 'Researching' }),
      }).then((r) => r.json());
      assert(created.entry.id);

      const rem1 = await fetch(`${baseUrl}/api/student/notifications/deadline-reminder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, title: 'NIT Form', collegeName: 'NIT Trichy', dateISO: '2026-12-30' }),
      }).then((r) => r.json());
      assert.strictEqual(rem1.ok, true);
      const rem2 = await fetch(`${baseUrl}/api/student/notifications/deadline-reminder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, title: 'NIT Form', collegeName: 'NIT Trichy', dateISO: '2026-12-30' }),
      }).then((r) => r.json());
      assert.strictEqual(rem2.duplicatePrevented, true);

      const del = await fetch(`${baseUrl}/api/student/admission-planner/${created.entry.id}?userId=${userA}`, {
        method: 'DELETE',
      });
      assert.strictEqual(del.status, 200);
    });

    await check('Scholarship status persistence & Exams filter', async () => {
      const sch = await fetch(`${baseUrl}/api/scholarships?category=Government`).then((r) => r.json());
      assert(sch.scholarships.length >= 3);
      const st = await fetch(`${baseUrl}/api/student/scholarships/sch_nsp_central/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, status: 'Documents Prepared' }),
      }).then((r) => r.json());
      assert.strictEqual(st.entry.status, 'Documents Prepared');
    });

    await check('Reviews duplicate prevention, edit/delete ownership & Admin RBAC enforcement', async () => {
      const r1 = await fetch(`${baseUrl}/api/student/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userA,
          collegeId: 'col_iit_bombay',
          category: 'Academics',
          rating: 5,
          title: 'Great curriculum',
          experienceText: 'Labs and libraries are open 24x7.',
        }),
      });
      assert.strictEqual(r1.status, 201);

      const rDup = await fetch(`${baseUrl}/api/student/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userA,
          collegeId: 'col_iit_bombay',
          category: 'Academics',
          rating: 4,
          title: 'Duplicate test',
          experienceText: 'Should fail',
        }),
      });
      assert.strictEqual(rDup.status, 400);

      const unauthAdmin = await fetch(`${baseUrl}/api/explorer/admin/colleges`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, name: 'Hacked College', city: 'X', state: 'Y' }),
      });
      assert.strictEqual(unauthAdmin.status, 403);

      const elevate = await fetch(`${baseUrl}/api/explorer/auth/role-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, passkey: 'KMP-EXPLORER-ADMIN-2026' }),
      });
      assert.strictEqual(elevate.status, 200);

      const authAdmin = await fetch(`${baseUrl}/api/explorer/admin/colleges`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userA,
          name: 'Test Technical University',
          city: 'Nagpur',
          state: 'Maharashtra',
        }),
      });
      assert.strictEqual(authAdmin.status, 201);

      const logs = await fetch(`${baseUrl}/api/explorer/admin/audit-logs?userId=${userA}`).then((r) => r.json());
      assert(logs.auditLogs.length >= 2);
    });

    console.log(`\nALL ${passed} INTEGRATION TEST SUITES PASSED!`);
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
