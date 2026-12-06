# KAMPUS Android Production Release Report

Audit updated 2026-12-06.

## Release decision: blocked — signing compatibility and production release endpoint unverified

No production APK was built, published, or made available to existing users. The owner reports an existing EAS-managed Android production credential, but its certificate fingerprint was not provided in a usable form and no independent previous-production fingerprint was supplied. The live release endpoints still return `API_NOT_FOUND`.

## Release identity

- Android package: `com.kampus.studentlife`
- Current app version: `1.0.0` (`versionCode` `1`)
- Minimum SDK: 24
- Target SDK: 34
- Branch/commit: `main` at `9a42b3a1f9dc0c97795ab1c09781b03dfc204a9e` (`origin/main`)

## Search and identity findings

- Repository search (excluding generated/build/vendor directories) found only `mobile/android/app/debug.keystore`. Git history likewise contains only that keystore path; historical Gradle configurations used the debug key for release.
- No local `mobile/android/keystore.properties`, standard user Gradle properties file, or `ANDROID_RELEASE_STORE_FILE`, `ANDROID_RELEASE_STORE_PASSWORD`, `ANDROID_RELEASE_KEY_ALIAS`, `ANDROID_RELEASE_KEY_PASSWORD`, or `ANDROID_RELEASE_CERT_SHA256` environment values were present.
- Project `.env` has no non-empty release-signing values. `.env.example` contains only a placeholder for the certificate fingerprint, not a configured fingerprint.
- No GitHub Actions workflow or common repository CI signing configuration was found.
- Local config declares Expo slug `kampus-student-life-app`, EAS project ID `13acd386-0e49-44ab-aed0-6e93a334e132`, and Android package `com.kampus.studentlife`. No dynamic app config overrides `mobile/app.json`.
- EAS CLI `27.11.0` is installed. `eas whoami` showed owner access to the project’s configured Expo accounts, and `eas project:info` confirmed `@kampusstudent2026s-team/kampus-student-life-app` with the expected project ID. This verifies account access and project association, but not a production keystore.
- `mobile/eas.json` configures the production Android profile as an AAB and leaves `credentialsSource` unspecified.
- In response to a sanitized inspection request, the owner reports that the authorized account has access to the configured project and that an existing production Android keystore is managed by EAS. The owner supplied `com.kampus.studentlife` as the EAS credential's package, matching local config, and reported that the credential is the original production identity. These are owner-reported claims; the account/organization and alias were not supplied, and credential provenance was not independently verified.
- The submitted EAS fingerprint was an abbreviated/example value, not a complete SHA-256 certificate fingerprint. No trusted fingerprint from a previous production APK or independent release record was supplied. Neither value can be used for a cryptographic comparison.
- A follow-up request for both complete fingerprints received blank values. The EAS certificate fingerprint and independent trusted reference therefore remain unavailable.
- The official `eas credentials --platform android` command was attempted, but the CLI stopped at its build-profile prompt because this terminal has no readable interactive input. No credential details were displayed, downloaded, or modified. Production credential status, alias, and fingerprint therefore remain unverified. Project owner access itself was confirmed as above.
- A local Expo code-signing settings file exists for Expo updates; it is not an Android APK keystore and was not used or copied. Its private values were not inspected or displayed.
- Therefore, no APK certificate was compared against an original Android production certificate or previously configured backend fingerprint. No alias/password test was attempted because no candidate production keystore was found.

## Backend and APK status

- Backend `ANDROID_RELEASE_CERT_SHA256` is not configured in the available local environment. A real certificate fingerprint must be established from the original Android signing key; none was inferred or fabricated.
- Android package identity is locally configured as `com.kampus.studentlife`, matching the owner-reported EAS credential package. Package equality alone does not establish signing compatibility. The certificate and compatibility with any previously installed production app remain unverified.
- Gradle release signing now fails closed if credentials or the keystore are missing and never falls back to the debug key. `:app:verifyReleaseSigning` failed with the expected missing-credentials message.
- A pre-existing `mobile/android/app/build/outputs/apk/release/app-release.apk` (69,317,527 bytes; last written 2026-12-03) was inspected locally. `aapt` reports package `com.kampus.studentlife`, version `1.0.0`, code `1`; `apksigner` verifies the APK signature, but its certificate is **Android Debug**, SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. Its file SHA-256 is `52eb15d125981e7ffa5b7c72bb1deaebf343c8a75f1fe62b501b61a8ca2f6dae`. This debug-signed APK is not a trusted prior production artifact and cannot be used for a production update.
- No new production APK was built. No production signing identity or trusted production checksum was verified; the local debug APK inspection above is not evidence of a compatible production artifact.
- Source `server.ts` and generated `server.js` register the public latest/history routes. In source, no published release returns HTTP 200 with `release: null`, `updateAvailable: false`, and `mandatory: false`; draft and unpublished records are filtered out. Release records use the PostgreSQL-backed `module_state` JSONB store under `super_admin`; there is no dedicated release table or release-specific migration.
- Read-only production GETs to `/api/app-releases/latest`, `/api/app-releases/history`, and `/api/admin/app-releases` returned HTTP 404 `API_NOT_FOUND`. This is not the source’s normal “no releases” response: the running production route table does not expose these routes.
- Production `/api/health` returned HTTP 200 and reported PostgreSQL connected, schema ready, 53 tables, and `database.environment: development`. The repository has no hosting/deployment manifest or control-plane access to identify the exact running revision or service routing. The confirmed failure is that the live route table lacks the release routes; a stale/mismatched deployment is likely, but the exact deployment cause remains unverified. The production API has not been repaired.
- No release record or update has been confirmed as visible in the installed app.

## Checks and testing

| Check | Result |
|---|---|
| Root lint | Passed |
| Root production web build | Passed (Vite reports its existing large-chunk advisory) |
| Mobile TypeScript check | Passed |
| Backend integration tests | Passed, 10/10 |
| Local release no-update response assertions | Passed as part of backend integration tests |
| Android `:app:compileDebugKotlin` on Java 21 | Passed |
| Android `:app:verifyReleaseSigning` | Blocked as expected; no production signing material |
| Existing APK package/version/signature inspection | Package/version match; valid Android Debug signature, not production |
| Existing APK SHA-256 | Computed locally; no trusted release checksum exists for comparison |
| Production latest/history/admin release endpoints | HTTP 404 `API_NOT_FOUND` |
| Production health endpoint | HTTP 200; DB connected, but reports environment `development` |
| Android device update test | Not run; ADB/device unavailable |
| Release publication | Not run |
| GitHub push for base changes | Commit `9a42b3a1f9dc0c97795ab1c09781b03dfc204a9e` is on `origin/main` |

The App Release Center records a hosted HTTPS APK URL and checksum; it does not upload APK binaries. A device update test is still required after a verified production APK is available.

## Git safety

- The previously reviewed source changes are pushed on `main` at `9a42b3a1f9dc0c97795ab1c09781b03dfc204a9e`. Additional audit fixes in the current worktree are not committed or pushed.
- `mobile/android/app/debug.keystore` is removed from the tracked project tree; the local file remains for debug builds and matches `.gitignore`.
- No production signing credential or environment file was included in the source changes; `.env.example` contains placeholders rather than credential values.
- A previously tracked non-placeholder bootstrap-passkey sample was replaced with a placeholder. If that old value was ever used as a real credential, rotate it; this change does not rewrite earlier Git history.
- Existing dashboard/login and release-center work was preserved and included in the reviewed source changes.
- Current local follow-up changes add a student-facing draft preview, require APK `versionName` as well as package/version code during native verification, and assert no-update response semantics in the integration test. These follow-up changes are not committed or pushed.
- The root `.env` is ignored and untracked.
- No APK has been released or uploaded.

## Owner action required

Provide the complete EAS certificate SHA-256 fingerprint (64 hexadecimal digits, optionally colon-separated) and a trusted SHA-256 certificate fingerprint from a previously distributed production APK or independent production record. The debug-signed APK inspected here is not that trusted reference. Do not upload the APK; an owner can inspect a trusted previous APK locally and share only its certificate fingerprint. Until both fingerprints are complete and match, compatibility is unverified and release work remains stopped.

The project owner must also inspect the Render service’s connected branch/commit, start command, and environment; deploy the backend containing the release routes; set `NODE_ENV=production`; then verify that the latest endpoint returns HTTP 200 (including the no-release response when empty). The current public health response reports `development`, and the release API is still absent. Do not choose any EAS create, replace, delete, or download/export action. If the owner later confirms no original Android credential exists, recovery must be handled through the owner's authorized secure process without sharing private key material or credentials in chat, reports, logs, or GitHub. Configure the backend with the verified SHA-256 fingerprint. Do not substitute the Expo OTA code-signing key or generate a replacement Android key.

After the identity is verified, increment Android `versionCode`, configure protected signing inputs, build and verify the APK, and run a real-device install/update test before publication or GitHub commit/push. Until then, the release is **not ready**.
