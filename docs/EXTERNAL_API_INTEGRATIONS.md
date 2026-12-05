# KAMPUS — External API Integrations & Credential Status

This document accurately reflects every external integration in the repository. No integration is marked active unless verified in code and `.env`.

| Integration | Purpose | Adapter / File | Current State in Workspace | Required Env Variables |
|---|---|---|---|---|
| **Clerk Auth & Expo** | Student authentication, Google OAuth, session tokens, backend JWT verification | `server/middleware/auth.ts`, `server/authBackend.ts`, `mobile/src/context/AuthContext.tsx`, `src/context/AuthContext.tsx` | **CONFIGURED** (`CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`, `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` set) | `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`, `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` |
| **PostgreSQL (Hosted / Render / Neon)** | Relational database + `module_state` JSONB store | `database/db.ts`, `database/moduleStorage.ts`, `database/schema.sql` | **CONFIGURED & VERIFIED** (`scripts/verifyDbMigration.ts` passed) | `DATABASE_URL`, `DATABASE_SSL=true` |
| **Google Gemini (`@google/genai`)** | KAMPUS AI Study Assistant & Web Grounding | `server/kampusAiBackend.ts` | **UNCONFIGURED** (adapter ready; `GEMINI_API_KEY` not set in `.env`) | `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-2.5-flash`) |
| **OpenAI Chat Completions** | Primary / Fallback KAMPUS AI LLM provider | `server/kampusAiBackend.ts` (`callOpenAi` with 25s timeout) | **UNCONFIGURED** (`OPENAI_API_KEY` not set in `.env`) | `OPENAI_API_KEY`, `OPENAI_MODEL` (default `gpt-4o-mini`) |
| **SMTP Email Gateway (`nodemailer`)** | Transactional 6-digit OTP verification & forgot-password reset codes | `server/authBackend.ts` | **UNCONFIGURED** (logs OTPs safely to server console until SMTP vars are supplied) | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` |
| **Cloudinary Media Storage** | Persistent cloud hosting for profile avatars | `server/accountProfileSettingsBackend.ts` (`handleAvatarUpload`) | **UNCONFIGURED** (falls back to validated `uploads/avatars/` + DB `avatarFiles` blob storage) | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| **Expo Push Service** | Remote push notifications for Android/iOS (`ExponentPushToken[...]`) | `server/notificationsBackend.ts` (`dispatchNotification`), `mobile/src/services/notificationsApi.ts` | **IMPLEMENTED (Device Token Ready)** | None required for standard Expo Push API (`https://exp.host/--/api/v2/push/send`) |
| **Expo EAS Update** | OTA JS & asset updates (`com.kampus.studentlife`) | `mobile/src/services/otaUpdates.ts`, `mobile/app.json`, `mobile/eas.json` | **CONFIGURED** | Authenticated `eas` CLI session (`eas login`) |
| **Maps** | Campus venue / college location handoff | Mobile `Linking` / web links | **NOT REQUIRED** (uses OS map URL handoff without server billing key) | Optional `GOOGLE_MAPS_API_KEY` if embedded maps are added later |

## Graceful Failure & Security Rules Enforced
1. Private API keys (`CLERK_SECRET_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `SMTP_PASS`, `CLOUDINARY_API_SECRET`, `DATABASE_URL`, `JWT_SECRET`) never enter Vite `VITE_*` or Expo `EXPO_PUBLIC_*` bundles.
2. When AI keys are absent, `GET /api/ai/status` sets `available: false` with a clear configuration message rather than returning fabricated AI completions.
3. When Cloudinary env vars are set, failed cloud uploads return `502` and abort before mutating `profile.avatarUrl`. When omitted, disk + `db.avatarFiles` persist images reliably across server restarts.
