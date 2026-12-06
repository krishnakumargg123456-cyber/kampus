# KAMPUS Deployment Guide

## 1. Web & Centralized Backend (Render / Node 20+)
1. Set all environment variables listed in [ENVIRONMENT_SETUP.md](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/ENVIRONMENT_SETUP.md).
2. Run build command: `npm install --include=dev && npm run build` (compiles `dist/` and bundles `server.js`).
3. Apply/verify database schema: `npx tsx scripts/verifyDbMigration.ts` against target `DATABASE_URL`.
4. Start server: `npm run start` (`node server.js`).

## 2. Production Android APK Build & Signing (`com.kampus.studentlife`)
1. Configure a production upload/release keystore (`mobile/android/keystore.properties` or CI secrets — never commit keystores to Git).
2. Extract the production certificate SHA-256 fingerprint and set `ANDROID_RELEASE_CERT_SHA256` on the backend server.
3. Build signed release APK via Gradle (`./gradlew assembleRelease`) or EAS (`eas build --platform android --profile production`).
4. Compute APK SHA-256 digest and upload APK to HTTPS storage, then create & publish the release record inside **Super Admin → Android App Releases**.
5. Students tap **Settings → Android App Updates** to inspect release notes, verify checksums/signatures, and install.
