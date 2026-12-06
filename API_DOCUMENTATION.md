# KAMPUS API Documentation

All APIs are served via `server.ts` / `server.js` using standardized JSON responses.

## 1. Super Admin Authentication & RBAC
- `POST /api/admin/bootstrap`: One-time Super Admin provisioning protected by `X-Bootstrap-Passkey` (`SUPER_ADMIN_BOOTSTRAP_PASSKEY`). Returns `409 Conflict` once provisioned.
- `POST /api/admin/auth/login`: Authenticates admin via scrypt hash, returns signed `X-Admin-Token` session, role permissions, and `mustChangePassword`.
- `GET /api/admin/auth/session`: Validates active session and returns role permissions + `mustChangePassword`.
- `POST /api/admin/auth/change-password`: Rotates password for authenticated admin and clears `mustChangePassword`.
- `POST /api/admin/auth/logout`: Deactivates the current session token.
- `GET /api/admin/team`, `POST /api/admin/team/member`, `PUT /api/admin/team/member/:id`, `PUT /api/admin/team/roles/:roleId`: RBAC team & permission matrix management (`super_admin` only for mutations).

## 2. Dashboard Overview, Search & System Health
- `GET /api/admin/overview` & `GET /api/admin/dashboard`: Database-derived metrics (`totalUsers`, `totalColleges`, `totalEvents`, `totalJobPostings`, `totalInternships`, `totalListings`, `newRegistrations`), recent audit logs, and live `systemHealth.services`.
- `GET /api/admin/search?q=`: Global search across Students, Modules, CMS Pages, Homepage Sections, Study Resources, Android Releases, Content, and Support Tickets.
- `GET /api/admin/health`: Real status inspection across PostgreSQL, API, Web App, Android API, Auth, File Storage, Notifications, AI Services, and Release Service.
- `GET /api/admin/analytics`: Module usage breakdown, user summary, events/marketplace counts, and Android release metrics.
- `GET /api/admin/audit-logs`, `GET /api/admin/security`, `POST /api/admin/security/revoke-session`.

## 3. Content, Modules & Operations CRUD
- **Modules Registry**: `GET/POST /api/admin/features` (& `/api/admin/modules`), `PUT /api/admin/features/:id`, `DELETE /api/admin/features/:id` (archives or hard-deletes custom modules), `POST /api/admin/features/:id/restore`.
- **Events (Dual Synced to `events_clubs` & `campus_life`)**: `GET /api/admin/events` (filtered/paginated), `POST /api/admin/events`, `PUT /api/admin/events/:id`, `POST /api/admin/events/:id/{publish,unpublish,archive,restore}`, `DELETE /api/admin/events/:id` (archives automatically when historical registrations exist unless `?force=true`).
- **Career & Opportunities (`career`)**: `GET /api/admin/career`, `POST /api/admin/career`, `PUT /api/admin/career/:id`, `POST /api/admin/career/:id/{publish,unpublish,archive,restore}`, `DELETE /api/admin/career/:id`.
- **Colleges (`college_explorer`)**: `GET/POST/PUT/DELETE /api/admin/colleges`, `POST /api/admin/colleges/:id/{publish,unpublish,verify}`.
- **Study Hub Resources (`studyhub`)**: `GET/POST /api/admin/study-resources`, `POST /api/admin/study-resources/:id/{publish,unpublish}`.
- **Homepage CMS & Pages**: `GET /api/admin/homepage`, `PUT /api/admin/homepage/draft`, `POST /api/admin/homepage/publish`, `POST /api/admin/homepage/restore/:versionId`.

## 4. Public Student Sync & Android APK Releases
- `GET /api/public/site-config`: Active non-archived module registry, branding, published homepage sections, scheduled-promoted CMS pages, ads, and `version: { configVersion, contentVersion, updatedAt }`.
- `GET /api/app-releases/latest?packageId=com.kampus.studentlife&installedVersionCode=1`: Returns latest published APK release & mandatory flag.
- `GET /api/app-releases/history`, `POST /api/app-releases/adoptions`.
- `GET/POST /api/admin/app-releases`, `PUT /api/admin/app-releases/:releaseId`, `POST /api/admin/app-releases/:releaseId/{publish,unpublish}`, `DELETE /api/admin/app-releases/:releaseId`.
