# KAMPUS — Security Audit (`SECURITY_AUDIT.md`)

- **Implemented Controls:**
  - Server-side Clerk JWT & KAMPUS HMAC/JWT verification (`server/middleware/auth.ts`).
  - Scrypt salted password hashing for Admins; bcryptjs for Students; SHA-256 OTP tokens.
  - Android APK installation requires exact package (`com.kampus.studentlife`), `versionName`, `versionCode`, file `SHA-256`, and signing certificate `SHA-256` match inside `KampusUpdateInstallerModule.kt`, rejecting debug certs (`fac61745...`) at publish time.
- **Security Hardening Tasks Required:**
  1. Wire `server/middleware/corsPolicy.ts` into `server.ts` so production deployments enforce an explicit origin allowlist when `CORS_ALLOWED_ORIGINS` is configured.
  2. Enforce `mustChangePassword` on first login for bootstrapped Super Admin accounts provisioned via `SUPER_ADMIN_INITIAL_PASSWORD` (no hardcoded secrets in code/repo/APK).
  3. Lock down `/api/admin/bootstrap` with constant-time `SUPER_ADMIN_BOOTSTRAP_PASSKEY` verification and single-use `409 Conflict` guard once `kumark04906@gmail.com` exists.
  4. Enforce granular RBAC domain permissions on all newly added CRUD routes (never trusting client headers).
