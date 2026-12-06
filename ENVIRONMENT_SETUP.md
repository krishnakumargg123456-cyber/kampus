# KAMPUS Environment Setup

Copy `.env.example` to `.env` (never commit `.env` to version control).

## Required Variables
- `PORT=3000`, `NODE_ENV=production`
- `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`
- `JWT_SECRET` (random >= 32 characters)
- `DATABASE_URL`, `DATABASE_SSL=true`
- `SUPER_ADMIN_EMAIL=kumark04906@gmail.com`
- `SUPER_ADMIN_INITIAL_PASSWORD` (used only on one-time idempotent seed; rotate on first login)
- `SUPER_ADMIN_BOOTSTRAP_PASSKEY` (random >= 16 characters protecting `/api/admin/bootstrap`)
- `CORS_ALLOWED_ORIGINS` (comma-separated allowed origins in production)

## Optional External Service Variables
- `ANDROID_RELEASE_CERT_SHA256`: Required to publish production Android APK updates from Admin Release Center (debug cert explicitly blocked).
- `GEMINI_API_KEY` / `OPENAI_API_KEY`: Enables live AI responses in KAMPUS AI (never exposed to Android APK).
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: Live transactional email/OTP delivery.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`: CDN upload storage.
