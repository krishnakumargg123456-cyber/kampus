# KAMPUS — Implementation Roadmap (`IMPLEMENTATION_ROADMAP.md`)

1. **Phase 1 — Repository, Security, DB & API Audits:**
   - Complete baseline audits (`PROJECT_AUDIT.md`, `BACKEND_AUDIT.md`, `DATABASE_AUDIT.md`, `API_AUDIT.md`, `SECURITY_AUDIT.md`, `TESTING_PLAN.md`).
   - Preserve all existing uncommitted user changes and real database records.
2. **Phase 2 — Database & Security Foundation:**
   - Extend `database/schema.sql` with relational tables for `roles`, `permissions`, `role_permissions`, `modules`, `homepage_banners`, `content_versions`, `application_versions`, `application_releases`, `release_notes`, `update_policies`, and `uploaded_files`.
   - Wire `server/middleware/corsPolicy.ts` into `server.ts`.
   - Implement env-driven one-time Super Admin bootstrap for `kumark04906@gmail.com` (`SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_INITIAL_PASSWORD`) with `mustChangePassword` enforcement and `POST /api/admin/auth/change-password`.
3. **Phase 3 — Backend Granular RBAC, Full Admin CRUD & Content Sync:**
   - Implement granular RBAC permissions & roles (`SUPER_ADMIN`, `ADMIN`, `CONTENT_MANAGER`, `EVENT_MANAGER`, `CAREER_MANAGER`, `COLLEGE_MANAGER`, `COMMUNITY_MODERATOR`, `SUPPORT_STAFF`).
   - Add full CRUD + publish/unpublish/archive/restore for Events (synced to `campus_life` + `events_clubs`), Career opportunities, Colleges, Study Hub resources, Modules Registry, Homepage CMS sections/schedules, and Android App Releases.
   - Expose content/config versioning in `/api/public/site-config` and 4-component live System Status checks in `/api/admin/health` & `/api/admin/overview`.
4. **Phase 4 — Pixel-Perfect Super Admin Mobile UI (`AdminDashboardScreen.tsx`) & Web Parity (`AdminOverviewView.tsx`):**
   - Recreate the KAMPUS Super Admin mobile reference screenshot (Header w/ hamburger + logo + Super Admin crown + bell badge + avatar, global search bar hitting `/api/admin/search`, 5-slide Campus Hero carousel, 4-column live Overview Stats, 5x2 Management Control grid + View All drawer, Recent Admin Activities timeline + 4-row System Status, Platform Security banner, 5-item floating bottom navigation, and complete functional CRUD management sheets).
   - Align Web `AdminOverviewView.tsx` search, 4-row System Status, category pills, and Super Admin CRUD UIs (`AdminCollegeEventsMarketView.tsx`, `AdminFeatureManagementView.tsx`).
5. **Phase 5 — Student APK Synchronization & Update Center Verification:**
   - Wire foreground `AppState` config refresh in `mobile/src/context/PlatformConfigContext.tsx` and refresh triggers across Home, Campus Life, Career, Study Hub, and Settings.
   - Verify Settings → Android App Updates shows all required update states and uses `KampusUpdateInstallerModule.kt` safely.
6. **Phase 6 — Verification, Testing & Final GitHub Release:**
   - Run TypeScript checks, web/server production builds, database migration verification, Android Kotlin/Gradle compile checks, Expo Android bundle check, and expanded backend/RBAC/CRUD/sync/release tests.
   - Update all final documentation (`TEST_RESULTS.md`, `FINAL_IMPLEMENTATION_REPORT.md`, `GITHUB_RELEASE_REPORT.md`, etc.) and push verified code cleanly to `origin/main`.
