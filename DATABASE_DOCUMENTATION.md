# KAMPUS Database Documentation

## Architecture
KAMPUS combines structured PostgreSQL relational tables ([schema.sql](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/database/schema.sql)) with synchronized per-module `ModuleStorage` stores ([moduleStorage.ts](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/database/moduleStorage.ts)).

## Core Relational Tables (`database/schema.sql`)
- `module_state`: Key/value JSONB synchronization store for backend modules.
- `users`: Student identity profiles, college, course, semester, verification flags, and preferences.
- `admin_users`: Super Admin and staff accounts (`id`, `email`, `name`, `password_hash`, `password_salt`, `role_id`, `status`, `must_change_password`).
- `permissions` & `role_permissions`: Granular RBAC permissions (`events.*`, `modules.*`, `homepage.*`, `users.*`, `settings.*`, `releases.*`) mapped to `admin_roles`.
- `modules` & `module_configurations`: Dynamic module registry definitions, visibility flags, limits, and feature settings.
- `homepage_banners` & `content_versions`: Homepage CMS hero slides, sections, and versioned snapshots.
- `application_versions`, `application_releases`, `release_notes`, `update_policies`: Signed Android APK release metadata, SHA-256 checksums, certificate pins, release notes, and mandatory minimum version policies.
- `uploaded_files`: Tracked admin media and study document uploads.
- `audit_logs`, `admin_sessions`, `notifications`, `campaigns`, `media_assets`: Immutable system-generated audit trail, session tracking, and communication logs.

## Data Ownership Model
- **Admin-Owned**: Official events, colleges, jobs/internships, study hub resources, module configurations, homepage CMS sections, and APK releases.
- **Student-Owned**: Personal profiles, saved bookmarks, event registrations, resumes/applications, community posts, and market listings.
- **System-Generated**: Audit logs, login history, notification deliveries, release adoption counters, and health telemetry.
