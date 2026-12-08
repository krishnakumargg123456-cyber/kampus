# KAMPUS — Production Deployment & Release Guide

## 1. Backend & Web Deployment (Render — `https://kampus-api-i08d.onrender.com`)

1. Push verified code (including compiled `dist/` or letting Render build on deploy) to `origin/main`.
2. In the **Render Dashboard** for the KAMPUS API service:
   - **Build Command:** `npm install --include=dev && npm run build` (ensures Vite client `dist/` and esbuild `server.js` are rebuilt cleanly)
   - **Start Command:** `npm run start` (`node server.js`)
3. Verify required Render **Environment Variables**:
   - Required (already present in workspace `.env` parity): `NODE_ENV=production`, `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`, `JWT_SECRET`, `DATABASE_URL`, `DATABASE_SSL=true`, `SUPER_ADMIN_BOOTSTRAP_PASSKEY`
   - Optional to unlock full external integrations:
     - `GEMINI_API_KEY` or `OPENAI_API_KEY` (KAMPUS AI)
     - `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (live email OTP delivery)
     - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (CDN profile photo storage; without these, KAMPUS persists photos in PostgreSQL `module_state` `db.avatarFiles` + local `uploads/avatars/`).
   - Recommended security hardening once all clients pass Bearer tokens cleanly: `STRICT_AUTH=true`.
4. Click **Manual Deploy -> Deploy latest commit** and verify `GET https://kampus-api-i08d.onrender.com/api/health` and `GET https://kampus-api-i08d.onrender.com/api/home/dashboard`.

## 2. Frontend Website Deployment (Vercel -> Render API)

Deploy the React/Vite web frontend cleanly on **Vercel** while keeping the existing **Render** API and PostgreSQL database:

1. Import the GitHub repository (`krishnakumargg123456-cyber/kampus`) in Vercel (`vercel.json` is preconfigured):
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build:web`
   - **Output Directory:** `dist`
   - **SPA Routing:** Configured in `vercel.json` (`/(.*)` excluding static `/assets/*` and file extensions rewrites to `/index.html`).
2. Set **Vercel Environment Variables** (Production & Preview):
   - `VITE_API_URL=https://kampus-api-i08d.onrender.com`
   - `VITE_CLERK_PUBLISHABLE_KEY=<your_clerk_publishable_key>` *(optional for Clerk Google OAuth; local email/password + OTP auth works without Clerk)*
3. Set **Render Backend Environment Variable** for cross-origin security:
   - `CORS_ALLOWED_ORIGINS=https://<your-vercel-domain>.vercel.app,https://*.vercel.app`
4. Never add `GEMINI_API_KEY`, `DEEPSEEK_API_KEY`, `GROQ_API_KEY`, `CLERK_SECRET_KEY`, `DATABASE_URL`, or `JWT_SECRET` to Vercel (`VITE_*` variables are client-visible).

## 3. Mobile OTA Update Deployment (`com.kampus.studentlife`)

When JavaScript, TypeScript UI, API integration, or JS asset changes are ready for existing `runtimeVersion: "1.0.0"` Preview APKs:
```powershell
cd c:\Users\kishw\.gemini\antigravity\scratch\kampus\mobile
npm run ts:check
eas update --channel preview --message "Backend & full-stack mobile API integration update"
```
Verify before promoting to production:
```powershell
eas update:list --branch preview
eas update --channel production --message "Verified KAMPUS full-stack release"
```
> Note: Only rebuild a new `.apk`/`.aab` with `eas build --platform android --profile preview` if native Android dependencies, `app.json` permissions, or `runtimeVersion` change.
