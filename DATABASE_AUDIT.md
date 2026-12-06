# KAMPUS — Database Audit (`DATABASE_AUDIT.md`)

- **Engine (`database/db.ts`, `database/moduleStorage.ts`):** Dual PostgreSQL (`pg` Pool via `DATABASE_URL` + `DATABASE_SSL`) + `module_state` JSONB versioned store with SHA-256 checksums + local JSON mirror snapshots.
- **Existing Schema (`database/schema.sql`):** 614 lines covering `users`, `otp_tokens`, `user_sessions`, `admin_roles`, `admin_users`, `admin_audit_logs`, `app_configurations`, `feature_configurations`, `homepage_sections`, `student_profiles`, `academic_details`, `profile_photos`, `campus_ids`, `id_verifications`, `qr_verification_tokens`, `subjects`, `study_materials`, `study_progress`, `saved_study_materials`, `ai_conversations`, `ai_messages`, `campus_events`, `event_registrations`, `announcements`, `career_opportunities`, `job_applications`, `saved_opportunities`, `colleges`, `college_courses`, `community_posts`, `community_comments`, `community_likes`, `market_listings`, `saved_market_listings`, `notifications`, `notification_preferences`, `user_settings`, `reports`, `audit_logs`, `device_tokens`, `module_state`.
- **Missing Relational Tables to Add Idempotently to `database/schema.sql`:**
  1. `permissions` & `role_permissions` (normalizing granular RBAC mappings).
  2. `modules` & `module_configurations` (SQL mirror of dynamic module registry).
  3. `homepage_banners` & `content_versions` (banner schedules and publication version history).
  4. `application_versions`, `application_releases`, `release_notes`, `update_policies` (SQL relational backing for Android APK release registry & minimum supported version policies).
  5. `uploaded_files` (checksum-tracked metadata for media, avatars, study documents, and APK asset references).
- **Admin Credential Persistence Note:** Preserve existing PostgreSQL `admin_users` rows and ensure `must_change_password` column exists safely via `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
