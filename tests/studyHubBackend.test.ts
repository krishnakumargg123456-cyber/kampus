import express from 'express';
import fs from 'fs';
import path from 'path';
import { registerStudyHubBackend } from '../server/studyHubBackend.ts';

async function runStudyHubTests() {
  console.log('--- Running KAMPUS Study Hub Backend Unit Tests ---');
  const dbPath = path.join(process.cwd(), '.kampus_studyhub_db.json');
  const backup = fs.existsSync(dbPath) ? fs.readFileSync(dbPath, 'utf8') : null;

  const app = express();
  app.use(express.json());
  registerStudyHubBackend(app);

  // Directly test through Express app routing logic
  const mockReq = (body: any = {}, params: any = {}, query: any = {}) => ({
    headers: { 'x-user-id': 'usr_studyhub_qa' },
    body,
    params,
    query,
  }) as any;

  const mockRes = () => {
    const res: any = {};
    res.statusCode = 200;
    res.status = (code: number) => {
      res.statusCode = code;
      return res;
    };
    res.json = (data: any) => {
      res.data = data;
      return res;
    };
    return res;
  };

  try {
    // 1. Test Bootstrap
    console.log('[Test 1] Testing /api/studyhub/bootstrap...');
    const bootstrapHandler = (app._router.stack as any[])
      .find((r) => r.route?.path === '/api/studyhub/bootstrap')?.route.stack[0].handle;

    if (!bootstrapHandler) throw new Error('Bootstrap handler not registered');

    const res1 = mockRes();
    bootstrapHandler(mockReq(), res1);
    console.log('Bootstrap success:', res1.data?.success, 'Subjects loaded:', res1.data?.data?.subjects?.length);
    if (!res1.data?.success || !res1.data?.data?.subjects) {
      throw new Error('Bootstrap failed to return valid data');
    }

    // 2. Test Adding a Note on POST /api/studyhub/notes
    console.log('[Test 2] Testing /api/studyhub/notes creation...');
    const noteHandler = (app._router.stack as any[])
      .find((r) => r.route?.path === '/api/studyhub/notes' && r.route?.methods?.post)?.route.stack[0].handle;

    if (!noteHandler) throw new Error('Note handler not registered');

    const res2 = mockRes();
    noteHandler(
      mockReq({
        title: 'Master Theorem Test Note',
        content: '# Test Content\n\nTesting live note persistence.',
        subject: 'Computer Science',
        pinned: true,
      }),
      res2
    );
    console.log('Note creation status:', res2.statusCode, 'Created Note ID:', res2.data?.data?.id);
    if (res2.statusCode !== 201 || !res2.data?.data?.id) {
      throw new Error('Failed to create note');
    }

    // 3. Test Updating Study Progress on PATCH /api/study/progress
    console.log('[Test 3] Testing PATCH /api/study/progress...');
    const progHandler = (app._router.stack as any[])
      .find((r) => r.route?.path === '/api/study/progress' && r.route?.methods?.patch)?.route.stack[0].handle;

    if (!progHandler) throw new Error('Study progress handler not registered');

    const res3 = mockRes();
    progHandler(mockReq({ minutesLogged: 30, streakDays: 4 }), res3);
    console.log('Study progress success:', res3.data?.success, 'Minutes:', res3.data?.progress?.minutesLogged);
    if (!res3.data?.success || res3.data?.progress?.minutesLogged !== 30) {
      throw new Error('Failed to update study progress');
    }

    console.log('>>> ALL STUDY HUB BACKEND TESTS PASSED SUCCESSFULLY! <<<');
  } catch (err: any) {
    console.error('Study Hub Test Failed:', err.message);
    process.exit(1);
  } finally {
    if (backup !== null) fs.writeFileSync(dbPath, backup, 'utf8');
  }
}

runStudyHubTests();
