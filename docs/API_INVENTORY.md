# KAMPUS — Backend API Endpoint Inventory

All routes are served from [server.ts](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/server.ts) (compiled to [server.js](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/server.js) for production) and protected by [auth.ts](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/server/middleware/auth.ts) and [errorHandler.ts](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/server/middleware/errorHandler.ts).

## 1. Health & Public Config
- `GET /api/health` — Server, uptime, memory, and PostgreSQL connection status.
- `GET /api/public/site-config` — Public branding, announcement bar, and feature flags.
- `POST /api/public/check-student-access` — Checks login allowance & account suspension before sign-in.

## 2. Authentication & Identity (`server/authBackend.ts`)
- `POST /api/auth/send-otp` — Generates cryptographically random 6-digit OTP, stores SHA-256 hash in `otp_tokens` with 10-min TTL & 60s resend cooldown.
- `POST /api/auth/verify-otp` — Verifies OTP and issues short-lived verification token.
- `POST /api/auth/register` — Creates verified student account (`403` if email is unverified).
- `POST /api/auth/login-password` — Authenticates student credentials via `bcryptjs` and issues JWT.
- `POST /api/auth/forgot-password` — Issues reset OTP via SMTP (or server console when SMTP is unconfigured).
- `POST /api/auth/reset-password` — Verifies reset OTP and updates hashed password cleanly.
- `POST /api/auth/sync-profile` — Syncs Clerk user identity into KAMPUS `users` and `account` profile DB without overwriting onboarding flags or existing fields.
- `POST /api/auth/complete-onboarding` — Persists onboarding fields (college, course, skills, interests).
- `GET /api/auth/me` — Returns verified authenticated student identity.

## 3. Profile, Avatar & Account Settings (`server/accountProfileSettingsBackend.ts`)
- `GET /api/profile` — Returns authenticated student profile (resolves `userId` and `clerkId`), completion summary, cross-module stats, badges, and activity.
- `PATCH /api/profile` — Partial profile update preserving omitted/undefined fields; validates username uniqueness & project URLs; syncs to `kampusIdBackend`.
- `POST /api/profile/photo` (and `/api/profile/avatar`) — Validates extension (`.png`, `.jpg`, `.jpeg`, `.webp`), size (`<= 5MB`), and binary magic bytes; uploads to Cloudinary (if configured) or local `uploads/avatars/` + `db.avatarFiles` DB persistence fallback.
- `GET /api/profile/photo/:id` & `/uploads/avatars/:filename` — Serves stored avatar binary cleanly across restarts.
- `DELETE /api/profile/photo` (and `/api/profile/avatar`) — Clears `avatarUrl` and removes local/stored image bytes.
- `GET /api/settings`, `PATCH /api/settings` — Fetches and deep-merges appearance, language, notification, and privacy preferences.
- `PATCH /api/settings/notifications`, `PATCH /api/settings/privacy`, `PATCH /api/settings/appearance` — Scoped preference updates synced across `notificationsBackend`.
- `POST /api/settings/support-tickets`, `POST /api/account/export`, `GET /api/account` — Support intake, account overview, and JSON data export.

## 4. Home Dashboard (`server/homeBackend.ts`)
- `GET /api/home/dashboard` — Aggregates authenticated student's live notes, materials, assignments, study sessions, Pomodoro count, Karma coins, unread notifications, upcoming events, announcements, and recent activity.
- `GET /api/home/summary` — Lightweight snapshot counters + student summary.
- `GET /api/home/recent-activity` — Consolidated recent activity feed across modules.

## 5. Study Hub (`server/studyHubBackend.ts`)
- `GET /api/studyhub/bootstrap` — Full Study Hub workspace state.
- `GET /api/study/subjects`, `POST /api/study/subjects` — Subject catalog & custom subject creation.
- `GET /api/study/materials`, `POST /api/study/materials` — Filtered materials & file/URL creation.
- `GET /api/study/progress`, `PATCH /api/study/progress` — Aggregated assignment/session/note progress & updates.
- `GET /api/study/saved`, `POST /api/study/saved`, `DELETE /api/study/saved/:id` — Bookmarked study materials.
- `GET/POST/PUT/DELETE /api/studyhub/notes*`, `/assignments*`, `/planner/sessions*`, `/materials*`, quizzes & analytics endpoints.

## 6. KAMPUS AI (`server/kampusAiBackend.ts`)
- `GET /api/ai/status` — Reports real availability, active primary provider, per-provider key configuration status, and daily quota.
- `GET/POST/DELETE /api/ai/conversations*`, `POST /api/ai/chat`, `POST /api/ai/analyze` — Multi-provider Gemini/OpenAI assistant with 25s upstream timeouts, document parsing (`PDF`, `DOCX`, `PPTX`), and Study Mode citations.

## 7. Campus Life (`server/campusLifeBackend.ts` & `eventsClubsBackend.ts` & `campusPulseBackend.ts` & `studentVoiceBackend.ts`)
- `GET /api/campus/events`, `GET /api/campus/events/:id` — Live events feed & detail lookup.
- `POST /api/campus/events/:id/register`, `DELETE /api/campus/events/:id/register` — Persistent event registration & capacity tracking.
- `GET /api/campus/announcements`, `/api/campus-life/*`, `/api/events-clubs/*`, `/api/campus-pulse/*`, `/api/voice/*` — Announcements, clubs, lost & found, polls, and student voice grievances.

## 8. Career, College Explorer, Community & Market
- **Career (`server/careerBackend.ts`):** `POST /api/career/bootstrap`, `GET /api/career/opportunities`, `GET /api/career/opportunities/:id`, `GET /api/career/applications`, `GET/POST/PUT/DELETE /api/career/resumes*`, `DELETE /api/career/saved/:id`, `GET /api/career/resumes/:id/pdf`.
- **College Explorer (`server/collegeExplorerBackend.ts`):** `GET /api/colleges`, `/api/colleges/:id`, `POST /api/explorer/bootstrap`, search, filters, cutoffs, eligibility, admission planner, and moderated reviews.
- **Community (`server/communityBackend.ts` + WebSocket chat/study-rooms):** `GET/POST /api/community/posts`, `/posts/:id`, `/posts/:id/like`, `/posts/:id/comments`, `POST /api/community/reports`, `GET /api/community/bootstrap`, peer profiles, groups, and study groups.
- **Marketplace (`server/marketBackend.ts`):** `POST /api/market/bootstrap`, `/api/market/listings*`, `/api/market/wishlist`, buyer-seller inquiries & reporting.

## 9. Campus ID, Student Toolkit, Locker, Rewards & Notifications
- **Campus ID (`server/kampusIdBackend.ts`):** `POST /api/kampus-id/bootstrap`, `GET /api/campus-id`, `/status`, `/verification`, `POST /api/campus-id/qr/generate`, `POST /api/campus-id/qr/verify`, `GET /api/campus-id/history`, `GET /api/campus-id/download` (PDF export).
- **Toolkit / Locker / Rewards (`server/studentToolkitBackend.ts`, `lockerBackend.ts`, `rewardsBackend.ts`, `plannerBackend.ts`):** `/api/toolkit*`, `POST /api/locker/bootstrap`, `GET/POST /api/locker/documents`, `DELETE /api/locker/documents/:id` (AES-256-GCM at-rest encrypted vault), `POST /api/rewards/bootstrap`.
- **Notifications (`server/notificationsBackend.ts`):** `GET/DELETE /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/:id/read`, `/read-all`, `DELETE /api/notifications/:id`, `GET/PUT /api/notifications/preferences`, `POST /api/notifications/push-token` & `/device-token` (with Expo Push Service dispatch).

## 10. Super Admin Portal (`server/superAdminBackend.ts`)
- `POST /api/admin/auth/login` — Scrypt-hashed credential authentication issuing verified admin Bearer token.
- `GET /api/admin/overview`, `GET/PATCH /api/admin/features*`, `/users*`, `/website`, `/reports`, `PATCH /api/admin/reports/:id`, `/support/:id/action`, `/audit-logs`, `/backups*` — Strictly protected by `requireAdminAuth(...)` (no spoofable headers accepted).
