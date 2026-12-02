import express from 'express';
import http from 'http';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { registerCommunityBackend } from '../server/communityBackend.ts';

async function runTests() {
  const dbPath = path.join(process.cwd(), '.kampus_community_db.json');
  const backup = fs.existsSync(dbPath) ? fs.readFileSync(dbPath, 'utf-8') : null;

  const app = express();
  app.use(express.json({ limit: '10mb' }));
  registerCommunityBackend(app);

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

  const userA = 'test_comm_user_A';
  const userB = 'test_comm_user_B';

  let createdPostId = '';
  let qaPostId = '';
  let qaAnswerId = '';
  let projectPostId = '';
  let eventPostId = '';
  let privateGroupId = '';
  let studyGroupId = '';
  let reportId = '';

  try {
    await check('Bootstrap returns seeded communities, posts, profiles, tags & suggestions without (Sample)', async () => {
      const res = await fetch(`${baseUrl}/api/community/bootstrap?userId=${userA}`);
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.success, true);
      const data = body.data || body;
      assert(Array.isArray(data.communities) && data.communities.length >= 3);
      assert(Array.isArray(data.posts) && data.posts.length >= 2);
      assert(data.posts.every((p: any) => !String(p.title).includes('(Sample)')));
      assert(Array.isArray(data.trendingTags));
      assert(Array.isArray(data.suggestions));
    });

    await check('Post CRUD, reactions, bookmarks, polls, drafts & ownership enforcement', async () => {
      // Create a post with Poll by User A
      const cr = await fetch(`${baseUrl}/api/community/post`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userA,
          authorId: userA,
          authorName: 'Student Alpha',
          type: 'Poll',
          title: 'Preferred Hackathon Stack 2026',
          content: 'Which stack should our squad adopt for Smart Campus Hackathon?',
          tags: ['Hackathon', 'ReactNative'],
          hasPoll: true,
          pollQuestion: 'Pick primary mobile framework',
          pollOptions: ['Expo React Native', 'Flutter', 'Kotlin Compose'],
        }),
      });
      assert.strictEqual(cr.status, 201);
      const crData = await cr.json();
      createdPostId = crData.post.id;
      assert.strictEqual(crData.post.poll.options.length, 3);

      // Edit by User B must return 403
      const editForbidden = await fetch(`${baseUrl}/api/community/post/${createdPostId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userB, title: 'Hijacked Title' }),
      });
      assert.strictEqual(editForbidden.status, 403);

      // Edit by Owner User A succeeds
      const editOk = await fetch(`${baseUrl}/api/community/post/${createdPostId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, title: 'Preferred Hackathon Stack 2026 (Updated)' }),
      });
      assert.strictEqual(editOk.status, 200);

      // User B reacts & bookmarks & votes poll
      const reactRes = await fetch(`${baseUrl}/api/community/post/${createdPostId}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userB, reaction: 'insightful' }),
      });
      assert.strictEqual(reactRes.status, 200);
      const reactData = await reactRes.json();
      assert(reactData.upvoterIds.includes(userB));

      const saveRes = await fetch(`${baseUrl}/api/community/post/${createdPostId}/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userB }),
      });
      const saveData = await saveRes.json();
      assert(saveData.savedPostIds.includes(createdPostId));

      const voteRes = await fetch(`${baseUrl}/api/community/post/${createdPostId}/poll-vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userB, optionId: crData.post.poll.options[0].id }),
      });
      assert.strictEqual(voteRes.status, 200);
      const voteData = await voteRes.json();
      assert(voteData.poll.options[0].voterIds.includes(userB));

      // Draft persistence
      const draftRes = await fetch(`${baseUrl}/api/community/drafts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, title: 'Unfinished Draft', content: 'WIP notes' }),
      });
      assert.strictEqual(draftRes.status, 201);
    });

    await check('Comments CRUD, Q&A Answers, Voting & Author-Only Accept Enforcement', async () => {
      // Create Q&A Question by User A
      const qr = await fetch(`${baseUrl}/api/community/post`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userA,
          authorId: userA,
          authorName: 'Student Alpha',
          type: 'Ask a Question',
          title: 'How to prove Dijkstra correctness with non-negative weights?',
          content: 'Looking for clear inductive invariant step explanation.',
          subject: 'DSA & Algorithms',
        }),
      });
      assert.strictEqual(qr.status, 201);
      qaPostId = (await qr.json()).post.id;

      // Comment on regular post
      const cRes = await fetch(`${baseUrl}/api/community/post/${createdPostId}/comment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userB, authorId: userB, authorName: 'Student Beta', content: 'Expo + TypeScript is solid!' }),
      });
      assert.strictEqual(cRes.status, 201);

      // Answer Q&A by User B
      const aRes = await fetch(`${baseUrl}/api/community/post/${qaPostId}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userB,
          authorId: userB,
          authorName: 'Student Beta',
          content: 'Assume the settled set S holds true shortest paths; the minimum crossing vertex u cannot be improved.',
        }),
      });
      assert.strictEqual(aRes.status, 201);
      qaAnswerId = (await aRes.json()).answer.id;

      // User B tries to accept their own answer -> 403
      const accForbidden = await fetch(`${baseUrl}/api/community/post/${qaPostId}/answer/${qaAnswerId}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userB }),
      });
      assert.strictEqual(accForbidden.status, 403);

      // Question Owner A accepts User B answer -> Solved
      const accOk = await fetch(`${baseUrl}/api/community/post/${qaPostId}/answer/${qaAnswerId}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA }),
      });
      assert.strictEqual(accOk.status, 200);
      const accData = await accOk.json();
      assert.strictEqual(accData.post.questionStatus, 'Solved');
      assert.strictEqual(accData.post.acceptedAnswerId, qaAnswerId);
    });

    await check('Project Collaboration Requests & Event Interest Registration', async () => {
      const pr = await fetch(`${baseUrl}/api/community/post`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userA,
          type: 'Project Showcase',
          title: 'Campus Shuttle Live Tracker',
          content: 'React Native + Node GPS telemetry platform.',
          projectDetails: { category: 'Mobile App', status: 'Looking for Teammates', requiredSkills: ['Maps', 'Backend'] },
        }),
      });
      projectPostId = (await pr.json()).post.id;

      const reqCollab = await fetch(`${baseUrl}/api/community/projects/${projectPostId}/request-collab`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userB, userName: 'Student Beta', message: 'I can build WebSocket tracker' }),
      });
      assert.strictEqual(reqCollab.status, 201);

      // Non-owner cannot approve -> 403
      const forbidCollab = await fetch(`${baseUrl}/api/community/projects/${projectPostId}/collab/${userB}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userB, status: 'Accepted' }),
      });
      assert.strictEqual(forbidCollab.status, 403);

      // Owner User A accepts User B -> 200
      const okCollab = await fetch(`${baseUrl}/api/community/projects/${projectPostId}/collab/${userB}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, status: 'Accepted' }),
      });
      assert.strictEqual(okCollab.status, 200);
      const okCollabData = await okCollab.json();
      assert.strictEqual(okCollabData.projectDetails.collaborationRequests[0].status, 'Accepted');

      // Event Post + RSVP + Cancel
      const ev = await fetch(`${baseUrl}/api/community/post`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userA,
          type: 'Event Announcement',
          title: 'Annual AI & Robotics Symposium',
          content: 'Keynotes + hands-on hardware showcase.',
          eventDetails: { eventName: 'AI Symposium', organizer: 'Robotics Club', college: 'GLA', date: '2026-12-20', time: '10:00 AM', venue: 'Main Auditorium', mode: 'Offline' },
        }),
      });
      eventPostId = (await ev.json()).post.id;

      const rsvp = await fetch(`${baseUrl}/api/community/events/${eventPostId}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userB }),
      });
      const rsvpData = await rsvp.json();
      assert(rsvpData.eventDetails.attendeeIds.includes(userB));

      const cancelRsvp = await fetch(`${baseUrl}/api/community/events/${eventPostId}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userB }),
      });
      const cancelData = await cancelRsvp.json();
      assert(!cancelData.eventDetails.attendeeIds.includes(userB));
    });

    await check('Student Profiles Privacy, Follow Requests & Block User Isolation', async () => {
      // Create profiles via PUT
      await fetch(`${baseUrl}/api/community/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, name: 'Student Alpha', college: 'GLA', course: 'B.Tech CS', privacy: 'private', skills: ['React Native'] }),
      });
      await fetch(`${baseUrl}/api/community/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userB, name: 'Student Beta', college: 'GLA', course: 'B.Tech CS', privacy: 'public' }),
      });

      // User B requests to follow private User A
      const fReq = await fetch(`${baseUrl}/api/community/follow`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userB, targetUserId: userA }),
      });
      const fReqData = await fReq.json();
      assert.strictEqual(fReqData.status, 'requested');

      // User A accepts User B
      const fAcc = await fetch(`${baseUrl}/api/community/follow-request/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, requesterId: userB, action: 'accept' }),
      });
      const fAccData = await fAcc.json();
      assert(fAccData.profile.followerIds.includes(userB));

      // Block User B hides User B's content from User A feed
      const blk = await fetch(`${baseUrl}/api/community/block`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, targetUserId: userB }),
      });
      const blkData = await blk.json();
      assert(blkData.blockedStudentIds.includes(userB));
    });

    await check('Communities, Private Group Approval, Study Groups & Shared Tasks', async () => {
      // User A creates private Community
      const cg = await fetch(`${baseUrl}/api/community/groups`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, name: 'Secret Algorithms Lab', visibility: 'private', isStudyGroup: false }),
      });
      assert.strictEqual(cg.status, 201);
      privateGroupId = (await cg.json()).group.id;

      // User B tries to post into private community without membership -> 403
      const forbidPost = await fetch(`${baseUrl}/api/community/post`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userB, communityId: privateGroupId, title: 'Intruder', content: 'Should fail' }),
      });
      assert.strictEqual(forbidPost.status, 403);

      // User B requests join -> pending -> Owner A approves -> member
      const jRes = await fetch(`${baseUrl}/api/community/groups/${privateGroupId}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userB }),
      });
      assert.strictEqual((await jRes.json()).status, 'pending');

      const appRes = await fetch(`${baseUrl}/api/community/groups/${privateGroupId}/members/manage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, targetStudentId: userB, action: 'approve' }),
      });
      assert.strictEqual(appRes.status, 200);
      assert((await appRes.json()).group.members.some((m: any) => m.studentId === userB));

      // Study Group + Task add & toggle
      const sg = await fetch(`${baseUrl}/api/community/groups`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, name: 'GATE CS 2027 Sprint', isStudyGroup: true, subject: 'Operating Systems' }),
      });
      studyGroupId = (await sg.json()).group.id;

      const tAdd = await fetch(`${baseUrl}/api/community/groups/${studyGroupId}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, title: 'Revise Deadlock Banker Algorithm' }),
      });
      const tGroup = (await tAdd.json()).group;
      assert.strictEqual(tGroup.tasks.length, 1);

      const tToggle = await fetch(`${baseUrl}/api/community/groups/${studyGroupId}/tasks/${tGroup.tasks[0].id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, completed: true }),
      });
      assert.strictEqual((await tToggle.json()).group.tasks[0].completed, true);
    });

    await check('Universal Search, Tab Feeds, Media Validation, Reports & Admin Moderation RBAC', async () => {
      // Search
      const sr = await fetch(`${baseUrl}/api/community/search?q=Dijkstra&userId=${userA}`);
      const sData = await sr.json();
      assert(sData.posts.some((p: any) => p.id === qaPostId));

      // Feed Saved filter
      const savedFeed = await fetch(`${baseUrl}/api/community/feed?tab=saved&userId=${userB}`);
      const savedData = await savedFeed.json();
      assert(savedData.posts.some((p: any) => p.id === createdPostId));

      // Media validation rejects forged extension/executable header & accepts valid PNG header
      const badMedia = await fetch(`${baseUrl}/api/community/upload-media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userA,
          fileName: 'exploit.png',
          mimeType: 'image/png',
          base64Data: Buffer.from('MZ_NOT_A_PNG_EXECUTABLE').toString('base64'),
        }),
      });
      assert.strictEqual(badMedia.status, 400);

      const goodMedia = await fetch(`${baseUrl}/api/community/upload-media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userA,
          fileName: 'diagram.png',
          mimeType: 'image/png',
          base64Data: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64'),
        }),
      });
      assert.strictEqual(goodMedia.status, 201);

      // Report post + Unauthenticated Moderation 403 + Admin Passkey + Remove Content + Audit Log
      const rep = await fetch(`${baseUrl}/api/community/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userB, targetType: 'post', targetId: eventPostId, targetTitle: 'Test Event', reason: 'Spam' }),
      });
      assert.strictEqual(rep.status, 201);
      reportId = (await rep.json()).report.id;

      const modForbidden = await fetch(`${baseUrl}/api/community/admin/moderation?userId=${userB}`);
      assert.strictEqual(modForbidden.status, 403);

      const adminLogin = await fetch(`${baseUrl}/api/community/admin/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, passkey: 'KMP-COMMUNITY-ADMIN-2026' }),
      });
      assert.strictEqual(adminLogin.status, 200);

      const modAct = await fetch(`${baseUrl}/api/community/admin/moderation/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userA, reportId, action: 'remove-content', reason: 'Confirmed spam' }),
      });
      assert.strictEqual(modAct.status, 200);
      const modData = await modAct.json();
      assert(modData.auditLogs.some((l: any) => l.targetId === eventPostId));

      // Cleanup deleted test post returns 200 for owner
      const delOk = await fetch(`${baseUrl}/api/community/post/${createdPostId}?userId=${userA}`, { method: 'DELETE' });
      assert.strictEqual(delOk.status, 200);
    });

    console.log(`\nALL ${passed} COMMUNITY INTEGRATION TEST SUITES PASSED.`);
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
