import express from 'express';
import { registerAuthBackend } from '../server/authBackend.ts';

async function runAuthTests() {
  console.log('--- Running KAMPUS Authentication Backend Unit Tests ---');
  const app = express();
  app.use(express.json());
  registerAuthBackend(app);

  // We test the endpoints by calling them using fetch against a local test server
  const server = app.listen(0);
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Test Send OTP
    console.log('[Test 1] POST /api/auth/send-otp for student login...');
    const sendOtpRes = await fetch(`${baseUrl}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'rahul.verma@kampus.edu.in', purpose: 'login' }),
    });
    const sendOtpData = await sendOtpRes.json();
    console.log('Result:', sendOtpData);
    if (!sendOtpData.success) throw new Error('Send OTP failed: ' + JSON.stringify(sendOtpData));

    // 2. Test Invalid OTP rejection
    console.log('[Test 2] POST /api/auth/verify-otp with incorrect OTP...');
    const failOtpRes = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'rahul.verma@kampus.edu.in', code: '000000', purpose: 'login' }),
    });
    const failOtpData = await failOtpRes.json();
    console.log('Result (expected failure):', failOtpData);
    if (failOtpData.success) throw new Error('Expected invalid OTP rejection!');

    // 3. Verify unverified POST /api/auth/register is blocked without verified OTP token (security hardening)
    console.log('[Test 3] POST /api/auth/register blocks unverified attempt...');
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Aarav Gupta',
        email: `aarav.${Date.now()}@iitb.ac.in`,
        password: 'securePassword2026!',
        mobile: '+91 98765 12345',
        college: 'IIT Bombay',
        course: 'B.Tech AI',
        branch: 'Computer Science',
        semester: '4',
        interests: ['Artificial Intelligence', 'Competitive Programming'],
        skills: ['Python', 'PyTorch', 'TypeScript'],
      }),
    });
    const regData = (await regRes.json()) as any;
    console.log('Result:', { status: regRes.status, success: regData.success, error: regData.error });
    if (regRes.status !== 403 || regData.success) {
      throw new Error('Expected unverified registration to be rejected with 403!');
    }

    // 4. Verify invalid password login returns 401 cleanly
    console.log('[Test 4] POST /api/auth/login-password rejects unknown/bad credentials...');
    const loginRes = await fetch(`${baseUrl}/api/auth/login-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `nonexistent.${Date.now()}@iitb.ac.in`,
        password: 'WrongPassword123!',
      }),
    });
    const loginData = (await loginRes.json()) as any;
    console.log('Result:', { status: loginRes.status, success: loginData.success });
    if (loginData.success || loginRes.status < 400) {
      throw new Error('Expected invalid credentials rejection!');
    }

    console.log('>>> ALL AUTHENTICATION BACKEND TESTS PASSED SUCCESSFULLY! <<<');
  } finally {
    server.close();
  }
}

runAuthTests().catch((err) => {
  console.error('Test Suite Failed:', err);
  process.exit(1);
});
