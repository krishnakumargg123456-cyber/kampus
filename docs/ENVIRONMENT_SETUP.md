# KAMPUS — Environment Configuration Reference

Never commit real secrets (`.env`) to Git or copy backend keys into `VITE_*` or `EXPO_PUBLIC_*` client variables. Use [.env.example](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/.env.example) as your template.

## 1. Root Backend & Web (`.env`)

| Variable | Scope | Required | Purpose |
|---|---|---|---|
| `PORT` | Server | No (default `3000`) | Express + WebSocket listen port |
| `NODE_ENV` | Server | Yes | `development` or `production` |
| `STRICT_AUTH` | Server | Recommended in prod | Set `true` in strict deployments to forbid non-Bearer header identity fallback |
| `CLERK_PUBLISHABLE_KEY` | Server | Yes | Clerk application publishable key |
| `CLERK_SECRET_KEY` | Server | Yes (Private) | Used by `@clerk/backend` `verifyToken` & Clerk Backend API |
| `VITE_CLERK_PUBLISHABLE_KEY` | Web Frontend | Yes (Public) | Exposed to Vite client bundle for Clerk React SDK |
| `JWT_SECRET` | Server | Yes (Private) | Signing secret (`>= 32` chars) for KAMPUS session & QR verification tokens |
| `DATABASE_URL` | Server | Prod Recommended | PostgreSQL connection string (`postgresql://user:pass@host:5432/db`) |
| `DATABASE_SSL` | Server | Prod (`true`) | Enables TLS `ssl: { rejectUnauthorized: false }` for cloud Postgres |
| `SUPER_ADMIN_BOOTSTRAP_PASSKEY` | Server | Yes (Private) | Initial passkey / bootstrap verification secret for Super Admin |
| `GEMINI_API_KEY` | Server | Optional (for AI) | Enables Google Gemini KAMPUS AI generation & Google Search grounding |
| `OPENAI_API_KEY` | Server | Optional (for AI) | Enables OpenAI Chat Completions primary/fallback KAMPUS AI |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Server | Optional (for Email) | Live email delivery for 6-digit OTP & password reset codes via `nodemailer` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Server | Optional (for Media) | Persistent cloud storage for student profile photos (`POST /api/profile/photo`) |

## 2. Mobile Expo Environment (`mobile/.env` & `mobile/eas.json`)

| Variable | Scope | Notes |
|---|---|---|
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | Public Mobile Bundle | Matches Clerk publishable key |
| `EXPO_PUBLIC_API_URL` | Public Mobile Bundle | Points to `https://kampus-api-i08d.onrender.com` (preview/production) |
| `EXPO_NO_TELEMETRY` | Local CLI | Set `1` in CI/sandbox environments if `~/.expo` writes are restricted |
