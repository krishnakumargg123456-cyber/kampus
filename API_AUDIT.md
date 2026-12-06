# KAMPUS — API Inventory & Gap Audit (`API_AUDIT.md`)

- **Existing Registered Endpoints:** `600+` endpoints audited in `tests/allBackends.test.ts` and `docs/API_INVENTORY.md`.
- **Existing Super Admin & Release APIs:**
  - Auth: `POST /api/admin/auth/login`, `GET /api/admin/auth/session`, `POST /api/admin/auth/logout`. **Missing:** `POST /api/admin/bootstrap`, `POST /api/admin/auth/change-password`.
  - Overview & Search: `GET /api/admin/overview`, `/api/admin/dashboard`, `/api/admin/analytics`, `/api/admin/search`. **Gap:** Search needs career, study resources, market, and releases indexed.
  - Modules: `GET /api/admin/features`, `PUT /api/admin/features/:id`. **Missing:** `POST /api/admin/features` (create), `DELETE /api/admin/features/:id` (archive), `POST /api/admin/features/:id/restore`.
  - Events: `GET /api/admin/events-clubs`, `POST /api/admin/events-clubs/:action`. **Missing:** Full REST CRUD `/api/admin/events` (`GET`, `POST`, `PUT`, `publish`, `unpublish`, `archive`, `restore`, `DELETE`) synced to Student `campus_life`.
  - Career: **Missing:** `/api/admin/career` (`GET`, `POST`, `PUT`, `publish`, `unpublish`, `archive`, `restore`, `DELETE`) synced to Student `career`.
  - Colleges: Existing `GET/POST/PUT/DELETE /api/admin/colleges`. **Missing:** `publish`, `unpublish`, `verify` state actions synced to `/api/colleges`.
  - Study Resources: Existing `POST/DELETE /api/admin/academic/:kind`. **Missing:** Publish/unpublish + sync to Student `studyhub`.
  - App Releases: Existing `/api/app-releases/latest`, `/history`, `/adoptions`, `/api/admin/app-releases` (`GET`, `POST`, `PUT`, `publish`, `unpublish`). **Missing:** Release deletion/archive + version distribution analytics summary.
