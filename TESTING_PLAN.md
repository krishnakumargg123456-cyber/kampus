# KAMPUS — QA & Release Testing Plan (`TESTING_PLAN.md`)

1. **Static Verification:**
   - Root TypeScript (`npx tsc --noEmit`)
   - Mobile TypeScript (`npm --prefix mobile run ts:check`)
   - Android Native Kotlin compile & signing guard check (`gradlew.bat :app:compileDebugKotlin :app:verifyReleaseSigning` if Android SDK/Gradle available)
   - Production Vite Web + Esbuild Server Bundle (`npm run build`)
   - Expo Android Bundle Export (`npx expo export --platform android`)
2. **Database Verification:**
   - Execute `npx tsx scripts/verifyDbMigration.ts` confirming PostgreSQL tables, preserved user accounts, admin hash fidelity, and `module_state` checksums.
3. **Automated API, RBAC, Admin CRUD & Student Sync Suite (`tests/`):**
   - Test Super Admin one-time bootstrap (`kumark04906@gmail.com`), duplicate rejection (`409`), first-login `mustChangePassword` flow, and password rotation.
   - Test RBAC denial (student JWT -> `401/403` on `/api/admin/*`, `support_staff` -> `403` on `releases.publish` & `events.delete`).
   - Test Admin CRUD & Student Sync:
     - Add/edit/publish/unpublish/archive Event -> verify present/updated/hidden in Student `/api/campus/events` & `/api/campus-life/overview` while keeping registrations intact.
     - Add/edit/publish/unpublish Job -> verify reflected in Student `/api/career/opportunities`.
     - Add/publish/unpublish College -> verify reflected in `/api/colleges`.
     - Add/publish Study Material -> verify reflected in `/api/study/materials`.
     - Create/configure/archive/restore Dynamic Module & Homepage Banner -> verify reflected in `/api/public/site-config`.
   - Test Android Release Lifecycle: create draft -> edit -> reject invalid/debug cert -> publish valid release -> verify Student `/api/app-releases/latest` reports `updateAvailable: true`, `mandatory` flag, release notes, history, and adoption reporting -> unpublish -> verify `release: null`.
   - Re-run all existing test suites (`profile`, `settings`, `allModulesIntegration`, `auth`, `authBackend`, `studyHubBackend`, `collegeExplorer`, `community`, `allBackends`, `otaUpdates`).
4. **Visual & Interaction QA:**
   - Compare Web (`AdminOverviewView.tsx`) & Mobile (`AdminDashboardScreen.tsx`) against uploaded KAMPUS Super Admin reference screenshot across every card, icon, color, alignment, and bottom navigation item.
