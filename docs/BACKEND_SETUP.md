# KAMPUS — Backend Setup & Architecture Guide

## 1. Entry Point & Layered Architecture
- **Entry Point:** [server.ts](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/server.ts) (production build: `npm run build` -> [server.js](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/server.js) + `dist/`).
- **Security Middleware:**
  - [auth.ts](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/server/middleware/auth.ts): Verifies `@clerk/backend` session tokens (`verifyToken`) and signed KAMPUS JWTs (`JWT_SECRET`). Provides `attachAuthContext`, `requireAuthenticatedUser`, `requireVerifiedAdmin`, and `extractAuthenticatedUserId`.
  - [errorHandler.ts](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/server/middleware/errorHandler.ts): Global sliding-window rate limiters (`auth`, `admin`, `upload`), request logger, `/api/*` JSON `404` catch-all, and global error serializer.
- **Database Layer:** [db.ts](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/database/db.ts), [moduleStorage.ts](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/database/moduleStorage.ts), [schema.sql](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/database/schema.sql).
- **Domain Backend Routers (`server/*.ts`):** All 21 legacy modules + Home aggregator (`homeBackend.ts`), Profile/Settings (`accountProfileSettingsBackend.ts`), AI (`kampusAiBackend.ts`), Push Notifications (`notificationsBackend.ts`), Campus ID (`kampusIdBackend.ts`), Locker (`lockerBackend.ts`), and Super Admin (`superAdminBackend.ts`).

## 2. Running Locally
```powershell
npm install
npm run ts:check
npm run dev
```
The dev server starts Express + Vite middleware + WebSocket channels (`/ws/notifications`, `/ws/chat`, `/ws/study-rooms`) on `http://localhost:3000`.

## 3. Production Build & Start
```powershell
npm run build
npm run start
```
Verify server health:
- `GET http://localhost:3000/api/health` -> returns `status: "healthy"` and PostgreSQL state.

## 4. Upload & Avatar Storage Behaviour
- Profile photos sent to `POST /api/profile/photo` undergo extension filtering (`.png`, `.jpg`, `.jpeg`, `.webp`), `5 MB` cap verification, and binary magic-byte inspection.
- If `CLOUDINARY_*` env vars are set, uploads go directly to Cloudinary (`secure_url`). Otherwise, KAMPUS stores files both on disk (`uploads/avatars/`) and as compact base64 records in `db.avatarFiles` (`<= 2 MB`), served by `GET /api/profile/photo/:id` across server restarts.
