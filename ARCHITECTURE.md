# KAMPUS Architecture

## Platform Overview
KAMPUS is a unified Student Life Super App operating across one shared backend, one shared data layer, one centralized Super Admin Control Center (Web + Android), and one connected Student Android APK (`com.kampus.studentlife`).

## Core Architecture Diagram

```mermaid
flowchart LR
  StudentAPK["Student Android APK (com.kampus.studentlife)"] --> API["Express + WebSocket Server (server.ts / server.js)"]
  WebClient["Student Web App (React + Vite)"] --> API
  AdminWeb["Super Admin Web Portal (/admin/*)"] --> API
  AdminMob["Super Admin Mobile Console (AdminDashboardScreen.tsx)"] --> API
  API --> Registry["ModuleStorage Live Cache & JSON Stores"]
  API --> PG["PostgreSQL Database (database/schema.sql)"]
  API --> Clerk["Clerk Auth & Scrypt Admin Sessions"]
```

## Components
1. **Centralized Backend (`server.ts` + `server/*.ts`)**
   - Express REST APIs, real-time WebSocket hub, Helmet security headers, `corsPolicy` origin validation, rate limiting, and RBAC-protected Super Admin routes (`server/superAdminBackend.ts`).
2. **Database & Live Module Synchronization (`database/moduleStorage.ts`, `database/schema.sql`)**
   - `ModuleStorage` keeps in-memory state synchronized across modules (`readModuleStore` / `saveModuleStore`) and persists state both to PostgreSQL and disk snapshots so Admin updates reflect immediately in student endpoints without server restarts.
3. **Client Applications**
   - **Web App (`src/`)**: React + Vite portal including Student modules and `/admin/*` Super Admin Control Center (`AdminOverviewView.tsx`, `AdminLoginPage.tsx`, `AdminFeatureManagementView.tsx`, `AdminCollegeEventsMarketView.tsx`, `AdminAppReleaseView.tsx`).
   - **Android APK (`mobile/`)**: React Native + Expo SDK 52 (`com.kampus.studentlife`) consuming live `/api/public/site-config`, module APIs, `SettingsScreen.tsx` App Updates, native `KampusUpdateInstallerModule.kt`, and `AdminDashboardScreen.tsx`.
