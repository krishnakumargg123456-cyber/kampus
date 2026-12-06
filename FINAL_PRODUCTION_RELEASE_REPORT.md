# KAMPUS Android Production Release Report

Audit updated 2026-12-06.

## Release decision: blocked — signing compatibility and production release endpoint unverified

No production APK was built, published, or made available to existing users. The owner reports an existing EAS-managed Android production credential, but its certificate fingerprint was not provided in a usable form and no independent previous-production fingerprint was supplied.

## Release identity

- Android package: `com.kampus.studentlife`
- Current app version: `1.0.0` (`versionCode` `1`)
- Minimum SDK: 24
- Target SDK: 34
- Branch/base: `main` at `aec1555` (`origin/main`)

## Search and identity findings

- Repository search (excluding generated/build/vendor directories) found only `mobile/android/app/debug.keystore`. Git history likewise contains only that keystore path; historical Gradle configurations used the debug key for release.
- No local `mobile/android/keystore.properties`, standard user Gradle properties file, or `ANDROID_RELEASE_STORE_FILE`, `ANDROID_RELEASE_STORE_PASSWORD`, `ANDROID_RELEASE_KEY_ALIAS`, `ANDROID_RELEASE_KEY_PASSWORD`, or `ANDROID_RELEASE_CERT_SHA256` environment values were present.
- Project `.env` has no non-empty release-signing values. `.env.example` contains only a placeholder for the certificate fingerprint, not a configured fingerprint.
- No GitHub Actions workflow or common repository CI signing configuration was found.
- Local config declares Expo slug `kampus-student-life-app`, EAS project ID `13acd386-0e49-44ab-aed0-6e93a334e132`, and Android package `com.kampus.studentlife`. No dynamic app config overrides `mobile/app.json`. This confirms the local project association and package declaration, not remote project ownership or existence.
- EAS CLI `27.11.0` is installed, but no local `.eas` signing files were found. `mobile/eas.json` configures the production Android profile as an AAB and leaves `credentialsSource` unspecified.
- In response to a sanitized inspection request, the owner reports that the authorized account has access to the configured project and that an existing production Android keystore is managed by EAS. The owner supplied `com.kampus.studentlife` as the EAS credential's package, matching local config, and reported that the credential is the original production identity. These are owner-reported claims; the account/organization and alias were not supplied, and credential provenance was not independently verified.
- The submitted EAS fingerprint was an abbreviated/example value, not a complete SHA-256 certificate fingerprint. No trusted fingerprint from a previous production APK or independent release record was supplied. Neither value can be used for a cryptographic comparison.
- A follow-up request for both complete fingerprints received blank values. The EAS certificate fingerprint and independent trusted reference therefore remain unavailable.
- The authenticated `eas credentials --platform android` remote inspection was not run from this session; it would transmit account authentication to Expo. No remote credentials were modified. Remote keystore identity and project ownership remain unverified from this session.
- A local Expo code-signing settings file exists for Expo updates; it is not an Android APK keystore and was not used or copied. Its private values were not inspected or displayed.
- Therefore, no APK certificate was compared against an original Android production certificate or previously configured backend fingerprint. No alias/password test was attempted because no candidate production keystore was found.

## Backend and APK status

- Backend `ANDROID_RELEASE_CERT_SHA256` is not configured in the available local environment. A real certificate fingerprint must be established from the original Android signing key; none was inferred or fabricated.
- Android package identity is locally configured as `com.kampus.studentlife`, matching the owner-reported EAS credential package. Package equality alone does not establish signing compatibility. The certificate and compatibility with any previously installed production app remain unverified.
- Gradle release signing now fails closed if credentials or the keystore are missing and never falls back to the debug key. `:app:verifyReleaseSigning` failed with the expected missing-credentials message.
- A pre-existing `mobile/android/app/build/outputs/apk/release/app-release.apk` (69,317,527 bytes; last written 2026-12-03) was preserved. It was not inspected as a production artifact and must not be represented as production-signed.
- No new production APK was built. Signature, package/version, certificate fingerprint, and checksum verification were not performed.
- A read-only GET to the configured production API's `/api/app-releases/latest` endpoint for package `com.kampus.studentlife` and installed version code `1` returned HTTP 404. The installed client therefore cannot currently retrieve a published release from that endpoint; the release route is not available on the configured production backend.
- No release record or update has been confirmed as visible in the installed app.

## Checks and testing

| Check | Result |
|---|---|
| Root lint | Passed |
| Root production web build | Passed (Vite reports its existing large-chunk advisory) |
| Mobile TypeScript check | Passed |
| Backend integration tests | Passed, 10/10 |
| Android `:app:compileDebugKotlin` on Java 21 | Passed |
| Android `:app:verifyReleaseSigning` | Blocked as expected; no production signing material |
| Production APK build and signature verification | Not run |
| Production latest-release endpoint | HTTP 404 |
| Android device update test | Not run; ADB/device unavailable |
| Release publication | Not run |
| GitHub push | Not performed |

The App Release Center records a hosted HTTPS APK URL and checksum; it does not upload APK binaries. A device update test is still required after a verified production APK is available.

## Git safety

- The source changes are recorded on local branch `main`, based on `aec1555`; no GitHub push was performed.
- `mobile/android/app/debug.keystore` is removed from the tracked project tree; the local file remains for debug builds and matches `.gitignore`.
- No production signing credential or environment file was included in the source changes; `.env.example` contains placeholders rather than credential values.
- A previously tracked non-placeholder bootstrap-passkey sample was replaced with a placeholder. If that old value was ever used as a real credential, rotate it; this change does not rewrite earlier Git history.
- Existing dashboard/login and release-center work was preserved and included in the reviewed source changes.
- The root `.env` is ignored and untracked.
- No push to GitHub has been performed; the remote branch is unchanged.

## Owner action required

Provide the complete EAS certificate SHA-256 fingerprint (64 hexadecimal digits, optionally colon-separated) and a trusted SHA-256 certificate fingerprint from a previously distributed production APK or independent production record. The submitted abbreviated/example value is not valid evidence. Do not upload the APK; an owner can inspect it locally and share only its certificate fingerprint. Until both fingerprints are complete and match, compatibility is unverified and release work remains stopped. Also deploy the release API route to the configured production backend. Do not choose any EAS create, replace, delete, or download/export action. If the owner later confirms no original Android credential exists, recovery must be handled through the owner's authorized secure process without sharing private key material or credentials in chat, reports, logs, or GitHub. The matching verified SHA-256 fingerprint must also be configured on the backend. Do not substitute the Expo OTA code-signing key or generate a replacement Android key.

After the identity is verified, increment Android `versionCode`, configure protected signing inputs, build and verify the APK, and run a real-device install/update test before publication or GitHub commit/push. Until then, the release is **not ready**.
