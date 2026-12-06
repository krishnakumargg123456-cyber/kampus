# KAMPUS Super Admin User Guide

## Accessing the Super Admin Control Center
- **Web Portal**: Navigate to `/admin/login` and sign in with your administrator email (primary owner: `kumark04906@gmail.com`) and password provisioned via `SUPER_ADMIN_INITIAL_PASSWORD` or `POST /api/admin/bootstrap`.
- **Android Mobile App**: Open Settings or the Super Admin console route (`AdminDashboard`) inside the KAMPUS APK and sign in with your administrator credentials.

## First-Login Security Rotation
On initial login after automated bootstrap provisioning (`mustChangePassword: true`), both Web and Mobile Super Admin dashboards display an immediate password rotation banner and modal calling `POST /api/admin/auth/change-password`. Rotate your initial password immediately before day-to-day operations.

## Managing Modules & Live Student Sync
1. **Home Overview**: Inspect real database KPIs (`Total Users`, `Colleges`, `Events`, `Job Postings`), search any entity globally, monitor Recent Admin Activities, and review live System Status (`Database Connection`, `API Services`, `Web Application`, `Android App`).
2. **Homepage CMS**: Reorder, edit text/CTAs, toggle visibility, and click **Publish** — `configVersion` increments and Student APKs pick up changes automatically on open/foreground resume (`PlatformConfigContext`).
3. **Module Registry**: Toggle modules Enabled/Disabled, enable Maintenance Mode with custom student advisory text, Register new modules, or Archive/Restore existing ones.
4. **Events, Career, Colleges & Study Resources**: Create, Edit, Publish, Unpublish, Archive, or Restore records. Every published/unpublished change reflects immediately in Student endpoints (`Events & Clubs`, `Campus Life`, `Career`, `College Explorer`, `Study Hub`).
5. **Android App Releases Center**: Draft new APK versions (`com.kampus.studentlife`), attach HTTPS APK URL, 64-char SHA-256 file hash, production certificate fingerprint, and release notes, then click **Publish** (requires `ANDROID_RELEASE_CERT_SHA256` matching production cert).
