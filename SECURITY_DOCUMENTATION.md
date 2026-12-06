# KAMPUS Security Documentation

## Authentication & Credential Hygiene
- **Admin Password Hashing**: Salted `crypto.scryptSync(..., 64)` verified with `crypto.timingSafeEqual`. No plaintext passwords stored or returned in API responses or logs.
- **Bootstrap & Rotation**: `SUPER_ADMIN_EMAIL` (`kumark04906@gmail.com`) and `SUPER_ADMIN_INITIAL_PASSWORD` run an idempotent bootstrap with `mustChangePassword: true` and forced UI prompt to rotate via `/api/admin/auth/change-password`. Duplicate `/api/admin/bootstrap` requests fail closed with `409 Conflict`.
- **RBAC Permissions Matrix**: Roles (`super_admin`, `admin`, `content_manager`, `event_manager`, `career_manager`, `college_manager`, `community_moderator`, `support_admin`, `support_staff`, `custom`) enforce granular permissions (`events.*`, `modules.*`, `homepage.*`, `users.*`, `settings.*`, `releases.*`). Denied attempts are logged to `auditLogs` and return `403`.
- **CORS & Headers**: Helmet headers enabled on Express; `server/middleware/corsPolicy.ts` validates origins against `CORS_ALLOWED_ORIGINS`.
- **Android Update Integrity**: Native `KampusUpdateInstallerModule.kt` verifies APK SHA-256 hash and signing certificate match against installed signature before launching Android installer. Backend explicitly blocks debug-key signing certificates (`503 ANDROID_DEBUG_SIGNING_CERT_REJECTED`).
- **Audit Immutability**: System audit records (`auditLogs`, `loginEvents`, `appReleaseAdoptions`) cannot be edited or deleted via Admin endpoints.
