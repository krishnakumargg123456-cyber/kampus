# KAMPUS Android Update & Release Architecture Guide

## Overview
Students can check, verify, download, and launch updates directly inside **Settings → Support & About → Android App Updates** (`mobile/src/screens/settings/SettingsScreen.tsx`).

## Components
1. **Backend Release Catalog (`server/superAdminBackend.ts`)**:
   - `GET /api/app-releases/latest?packageId=com.kampus.studentlife&installedVersionCode=<n>`
   - `GET /api/app-releases/history`
   - `POST /api/app-releases/adoptions` (records pseudonymous SHA-256 rollout adoption)
   - Admin lifecycle: `POST /api/admin/app-releases`, `PUT`, `POST /publish`, `POST /unpublish`, `DELETE` (Draft/Unpublished only).
2. **Fail-Closed Signing Verification (`ANDROID_RELEASE_CERT_SHA256`)**:
   - Publishing rejects debug certificates (`fac61745...`) with `503 ANDROID_DEBUG_SIGNING_CERT_REJECTED`, blocks missing server cert configuration with `503`, enforces matching production SHA-256 fingerprints (`400`), and requires monotonically increasing `versionCode` (`409`).
3. **Client Verifier & Native Installer (`mobile/src/services/appReleases.ts` + `KampusUpdateInstallerModule.kt`)**:
   - Downloads APK over HTTPS using `expo-file-system`.
   - Verifies SHA-256 digest and single-certificate signing fingerprint parity against the installed package (`com.kampus.studentlife`) before opening Android's package installer via `FileProvider` (`com.kampus.studentlife.kampusupdates.fileprovider`).
   - Clear UI status indicators in Settings: *Checking for updates…*, *You are using the latest version*, *New update available*, *Update required*, *Downloading update…*.
