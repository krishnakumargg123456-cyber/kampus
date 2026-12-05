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

## 2. Mobile OTA Update Deployment (`com.kampus.studentlife`)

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
