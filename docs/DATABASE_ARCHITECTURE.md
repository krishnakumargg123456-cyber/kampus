# KAMPUS — Database Architecture & Migration Strategy

## 1. Hybrid Dual-Layer Persistence Design
KAMPUS runs a resilience-first architecture in [database/db.ts](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/database/db.ts) and [database/moduleStorage.ts](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/database/moduleStorage.ts):
1. **PostgreSQL Primary Database (`pg` Pool):** Configured via `DATABASE_URL` and `DATABASE_SSL`. Applies idempotent DDL migrations from [database/schema.sql](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/database/schema.sql) at server boot (`initializeDatabase()`).
2. **ModuleStorage JSONB Synchronization:** Each domain module (`account`, `studyhub`, `campus_life`, `career`, `college_explorer`, `community`, `kampus_id`, `locker`, `market`, `notifications`, `planner`, `rewards`, `skillswap`, `student_voice`, `study_rooms`, `chat`, `super_admin`) synchronizes synchronously to `.kampus_*_db.json` and asynchronously/deterministically into PostgreSQL `module_state` with `version` and SHA-256 `checksum`.

## 2. Core Relational Entities (`database/schema.sql`)
- **Identity & Auth:** `users`, `student_profiles`, `academic_details`, `profile_photos`, `otp_tokens` (`email`, `code_hash`, `purpose`, `attempts`, `expires_at`), `user_sessions`, `device_tokens`
- **Campus ID & Security:** `campus_ids`, `id_verifications`, `qr_verification_tokens`
- **Academics & Study Hub:** `subjects`, `study_materials`, `study_progress`, `saved_study_materials`, `ai_conversations`, `ai_messages`
- **Campus Life & Career & Explorer:** `campus_events`, `event_registrations`, `announcements`, `career_opportunities`, `job_applications`, `saved_opportunities`, `colleges`, `college_courses`
- **Community & Market & Notifications:** `community_posts`, `community_comments`, `community_likes`, `market_listings`, `saved_market_listings`, `notifications`, `notification_preferences`, `user_settings`
- **Governance & Admin:** `admin_roles`, `admin_users`, `reports`, `audit_logs`, `admin_audit_logs`, `app_configurations`, `feature_configurations`, `homepage_sections`, `module_state`

## 3. Data Integrity, Ownership & Constraints
- Foreign keys with `ON DELETE CASCADE` protect child tables (`student_profiles`, `academic_details`, `profile_photos`, `user_sessions`, `ai_messages`, `event_registrations`, `community_comments`).
- Unique composite indexes prevent duplicate registrations (`UNIQUE(event_id, user_id)`), duplicate likes (`UNIQUE(post_id, user_id)`), and duplicate saves (`UNIQUE(material_id, user_id)`).
- Password & OTP security: `bcryptjs` for student passwords, salted `scrypt` (`128`-char hash + `32`-char salt) for admins, SHA-256 hashed 6-digit OTPs in `otp_tokens`.
- Digital Locker files are encrypted at rest using AES-256-GCM (`.kampus_locker_vault/`).

## 4. Backup, Migration Verification & Rollback Strategy
- **Non-Destructive Seeding:** Legacy JSON snapshots are imported idempotently without resetting existing real user accounts or admin credentials.
- **Verification Command:** `npx tsx scripts/verifyDbMigration.ts` validates PostgreSQL connectivity, schema creation, non-empty password hashes on admin accounts, existing `users` rows, and `module_state` SHA-256 checksums.
- **Rollback Strategy:** Super Admin snapshots stored in `.kampus_backups/` and versioned `module_state` rows permit instant restoration without data loss; test suites (`tests/profile.test.ts`, `tests/settings.test.ts`, `tests/allModulesIntegration.test.ts`, `tests/studyHubBackend.test.ts`) automatically snapshot and restore `.kampus_*.json` files on completion.
