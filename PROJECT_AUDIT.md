# KAMPUS — Project Audit (`PROJECT_AUDIT.md`)

**Audit Date:** 2026-12-06  
**Repository:** `https://github.com/krishnakumargg123456-cyber/kampus.git` (branch `main`, HEAD at audit start `9a42b3a`)

## 1. Repository & Stack Inventory
- **Primary Mobile App (`mobile/`):** React Native `0.76.9`, Expo SDK `~52.0.0`, TypeScript `^5.3.3`, `@clerk/clerk-expo` `^2.20.0`, `expo-secure-store`, `expo-updates` `~0.27.5`, React Navigation 7, Android package `com.kampus.studentlife`, native installer module `KampusUpdateInstallerModule.kt`.
- **Web Application (`src/`):** React `^19.0.1`, Vite `^8.3.0`, TypeScript `^7.0.2`, Tailwind CSS `^4.3.3`, React Router DOM `^7.18.5`, `@clerk/react` `^6.19.2`.
- **Centralized Backend (`server.ts`, `server/`):** Node.js + Express `^4.21.2`, WebSockets (`ws`), `@clerk/backend`, `jsonwebtoken`, `bcryptjs`, `pg`.
- **Database Layer (`database/`):** PostgreSQL (`database/db.ts`, `database/schema.sql`, `database/moduleStorage.ts`) + synchronized `.kampus_*_db.json` domain stores.

## 2. Uncommitted User Changes Preserved at Audit Start
- `FINAL_PRODUCTION_RELEASE_REPORT.md`, `FINAL_RELEASE_REPORT.md` — Honest signing/release status documentation.
- `mobile/android/app/src/main/java/com/kampus/studentlife/KampusUpdateInstallerModule.kt` & `mobile/src/services/appReleases.ts` — Adds `expectedVersionName` check alongside `expectedPackageId`, `expectedVersionCode`, `apkSha256`, and `signingCertificateSha256`.
- `src/components/admin/AdminAppReleaseView.tsx` — Adds `Preview release` toggle for draft inspection.
- `server/middleware/corsPolicy.ts` — Production origin allowlist helper (`isCorsOriginAllowed`).
- `tests/allModulesIntegration.test.ts` — Stronger assertions on `/api/app-releases/latest` and `/api/app-releases/history`.

## 3. Identified Gaps & Action Items
1. **Mobile Super Admin Dashboard (`mobile/src/screens/admin/AdminDashboardScreen.tsx`):** Currently a dark 5-tab utility screen rather than matching the supplied KAMPUS White/Navy/Gold Super Admin Mobile Dashboard reference and lacks full module/event/career/college/homepage/release CRUD panels.
2. **Web Super Admin Overview (`src/components/admin/AdminOverviewView.tsx`):** System Status only renders 2 of 4 components (`Database Connection`, `API Services`; missing `Web Application`, `Android App`) and global search bar only searches static 10 module titles instead of `/api/admin/search`.
3. **Super Admin Provisioning (`kumark04906@gmail.com`):** Initial empty `teamMembers: []` relies on manual DB seeding rather than env-driven `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_INITIAL_PASSWORD` one-time bootstrap with forced first-login password rotation.
4. **Admin-to-Student CRUD Sync Gaps:**
   - Events CRUD (`eventsClubsBackend`) does not synchronize with `.kampus_campus_life_db.json` used by the Student APK.
   - Career CRUD (`POST /api/admin/career`, publish/unpublish/archive) does not exist in `superAdminBackend.ts`.
   - Dynamic Module Registry lacks `POST` (create) and archive/restore/delete endpoints (`PUT /api/admin/features/:id` only).
   - Academic study resources created in Admin do not publish directly to Student Study Hub `materials`.
   - Granular RBAC roles (`event_manager`, `career_manager`, `college_manager`, `community_moderator`, `support_staff`) & permissions (`events.create`, `releases.publish`, etc.) need enforcement alongside existing coarse permissions.
5. **CORS Middleware Wiring:** `server/middleware/corsPolicy.ts` is not yet wired into `server.ts`.
6. **Student APK Settings Release States & Sync:** Add explicit update status labels, full AppState background config refresh, and verified database schemas for releases/modules/banners.
