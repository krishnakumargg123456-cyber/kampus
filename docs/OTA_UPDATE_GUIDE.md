# KAMPUS – Automatic OTA Update Guide (Expo EAS Update)

Complete technical reference and release workflow for delivering Over-The-Air (OTA) JavaScript & asset updates to **KAMPUS (`com.kampus.studentlife`)** on Expo SDK 52 without requiring repeated APK downloads.

---

## 1. Initial Setup & EAS Identity

| Property | Configured Value |
| :--- | :--- |
| **Application Name** | `KAMPUS` |
| **Android Package** | `com.kampus.studentlife` |
| **Expo Owner** | `kampusstudent2026s-team` |
| **Project Slug** | `kampus-student-life-app` |
| **EAS Project ID** | `13acd386-0e49-44ab-aed0-6e93a334e132` |
| **Updates URL** | `https://u.expo.dev/13acd386-0e49-44ab-aed0-6e93a334e132` |
| **Expo SDK** | `~52.0.0` |
| **`expo-updates`** | `~0.27.5` |

### Key Configuration Files

- **`mobile/package.json`**: Includes `"expo-updates": "~0.27.5"` (installed via `npx expo install expo-updates`).
- **`mobile/app.json`**:
  - `expo.updates.enabled`: `true`
  - `expo.updates.checkAutomatically`: `"ON_LOAD"`
  - `expo.updates.fallbackToCacheTimeout`: `0` (boots immediately from embedded/cached bundle without startup lag)
  - `expo.updates.url`: `"https://u.expo.dev/13acd386-0e49-44ab-aed0-6e93a334e132"`
  - `expo.android.runtimeVersion`: `"1.0.0"`
  - `expo.ios.runtimeVersion`: `{ "policy": "appVersion" }`
- **`mobile/eas.json`**: Maps `development`, `preview`, and `production` build profiles cleanly to matching EAS Update channels.
- **`mobile/android/app/src/main/AndroidManifest.xml`**:
  - `expo.modules.updates.ENABLED = "true"`
  - `expo.modules.updates.EXPO_UPDATES_CHECK_ON_LAUNCH = "ALWAYS"`
  - `expo.modules.updates.EXPO_UPDATES_LAUNCH_WAIT_MS = "0"`
  - `expo.modules.updates.EXPO_UPDATE_URL = "https://u.expo.dev/13acd386-0e49-44ab-aed0-6e93a334e132"`
  - `expo.modules.updates.EXPO_RUNTIME_VERSION = "@string/expo_runtime_version"`
  - `expo.modules.updates.UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY = {"expo-channel-name":"preview"}` (overridden automatically by EAS Build for `development` or `production` profiles)
- **`mobile/android/app/src/main/res/values/strings.xml`**:
  - `<string name="expo_runtime_version">1.0.0</string>`

---

## 2. Runtime Version Strategy

Because `mobile/android/` is checked into the repository (bare Android workflow / non-CNG), Expo's automatic `appVersion` or `fingerprint` policies in `app.json` do **not** dynamically inject Android Gradle/strings resources during local builds.

To maintain strict native safety on Android:
1. `mobile/app.json` (`expo.android.runtimeVersion`) and `mobile/android/app/src/main/res/values/strings.xml` (`expo_runtime_version`) MUST match (`1.0.0`).
2. Only JS/asset updates published for runtime version `1.0.0` will download onto `1.0.0` APKs.
3. Whenever native Android code changes (e.g., adding a native module, changing Android permissions, upgrading Expo SDK, or modifying `MainApplication.kt` / Gradle dependencies):
   - Increment `expo.version` (`1.0.0` -> `1.1.0`), `expo.android.runtimeVersion` (`"1.1.0"`), `android/app/build.gradle` `versionCode`/`versionName`, and `strings.xml` `expo_runtime_version` (`1.1.0`).
   - Build and distribute a new native APK/AAB before publishing OTA updates for the new runtime version.

---

## 3. Channel Architecture

Three isolated EAS channels are configured in EAS and `mobile/eas.json`:

| Channel | Profile in `eas.json` | Target Audience | Build Format |
| :--- | :--- | :--- | :--- |
| **`development`** | `development` | Developers running dev-client builds | Internal Dev Client |
| **`preview`** | `preview` | Internal QA & student preview testers | Internal APK |
| **`production`** | `production` | End users (Play Store / Production App) | Android App Bundle (`.aab`) |

**Strict Isolation Rule:** Never publish `development` or unverified `preview` updates to `production`. Always verify every update on `preview` first.

---

## 4. Automatic Background Update Behaviour (`KampusOtaUpdater`)

Implemented in `mobile/src/services/otaUpdates.ts` and `mobile/src/components/common/KampusOtaUpdater.tsx`, mounted inside `mobile/App.tsx` after `ThemeProvider` and `AuthProvider`:

1. **Zero Startup Blocking (`fallbackToCacheTimeout: 0`)**: KAMPUS boots directly into the animated brand intro and restores the Clerk authentication session (`@clerk/clerk-expo/token-cache`) immediately.
2. **Post-Auth Background Check**: Once initialization completes (`ready === true`), `KampusOtaUpdater` checks `Updates.checkForUpdateAsync()` in the background (with a 15-minute cooldown across foreground switches and an in-flight lock to prevent loops).
3. **Subtle Progress Indicator**: Only when an update is actually available and downloading does a minimal floating pill appear (`"Updating KAMPUS..."`).
4. **Next-Launch Activation**: Downloaded updates are saved locally and applied cleanly on the **next cold app launch** — never forcing an unexpected mid-session restart while a student is reading, taking a quiz, or completing checkout.
5. **Manual Diagnostics & Check (`SettingsScreen`)**: Under **Support & About -> KAMPUS Application / Check for Updates**, users can inspect the current version, runtime version, channel, active OTA ID (or `Embedded`), and manually check/restart if an update is ready.

---

## 5. Future Publishing Commands (After UI / JS Changes)

Always run commands from the `mobile/` directory:

```powershell
cd c:\Users\kishw\.gemini\antigravity\scratch\kampus\mobile
```

### Step A: Verify Code Before Publishing
```powershell
npm run ts:check
```

### Step B: Publish to **Preview** Channel (Always Test Here First)
```powershell
eas update --channel preview --message "Describe your UI or bugfix change"
```

### Step C: Inspect Recent Preview Updates
```powershell
eas update:list --branch preview
```

### Step D: Promote / Publish to **Production** Channel (Only After Preview Passes)
```powershell
eas update --channel production --message "Verified KAMPUS production update"
```

---

## 6. Testing Workflow on Preview APK

1. Ensure an **OTA-enabled Preview APK** (containing `expo-updates` and `ENABLED=true`) is installed on a test Android device.
2. Open KAMPUS and verify login/Clerk session works normally.
3. Make a small JavaScript/UI change locally (e.g., text or color adjustment).
4. Run `eas update --channel preview --message "Test OTA update"`.
5. Reopen KAMPUS on the test device:
   - App launches immediately without delay.
   - `"Updating KAMPUS..."` pill briefly shows while downloading in the background.
   - Clerk session & local data stay intact.
6. Force-close and reopen KAMPUS once:
   - Verify the new UI appears cleanly.
   - Check **Settings -> KAMPUS Application** to confirm an OTA Update ID is displayed instead of `Embedded`.
7. Test offline mode (Airplane Mode): app launches cleanly using the cached/embedded bundle without hanging or showing crash popups.

---

## 7. Error Recovery & Rollbacks

### Built-in Native Recovery (`expo-updates`)
- If a newly downloaded OTA bundle throws a fatal JS exception shortly after launch, `expo-updates` automatically falls back to the working previous/embedded bundle (`isEmergencyLaunch === true`) and sets `checkAutomatically: "ON_LOAD"` so the device can pull a subsequent fixed update.
- Clerk tokens in `expo-secure-store` and app preferences in `AsyncStorage` are never wiped during fallback.

### CLI Rollback Commands
If a faulty update is published and needs immediate reversal:

```powershell
cd c:\Users\kishw\.gemini\antigravity\scratch\kampus\mobile
eas update:rollback
```

The interactive CLI allows you to either:
1. **Re-publish an earlier known-good update group** on the affected branch (`preview` or `production`), OR
2. **Roll back to the embedded bundle** natively packaged inside the installed APK/AAB.

For gradual production releases, you can also publish percentage rollouts:
```powershell
eas update --channel production --rollout-percentage 10 --message "Staged KAMPUS rollout"
```

---

## 8. When OTA Works vs. When an APK/AAB Rebuild Is Required

| Change Type | Delivery Method |
| :--- | :--- |
| React Native screens, UI redesigns, colors, copy, layouts | **EAS OTA Update** (`eas update`) |
| Auth UI screens (`LoginScreen`, `RegisterScreen`, `OnboardingScreen`) | **EAS OTA Update** |
| College Explorer, Community, Career, Study Hub, Market, Profile JS logic | **EAS OTA Update** |
| JS utility bug fixes, API URL changes in JS, static JS-imported images | **EAS OTA Update** |
| Installing/upgrading native packages (`expo-*` / `react-native-*` with native code) | **New APK / AAB Build Required** (bump `runtimeVersion`) |
| Changing Android permissions, `AndroidManifest.xml`, `build.gradle`, icons, splash XML | **New APK / AAB Build Required** (bump `runtimeVersion`) |
| Upgrading Expo SDK or React Native version | **New APK / AAB Build Required** (bump `runtimeVersion`) |

---

## 9. Important Signing Key Note (Replacing Existing APKs)

- Android enforces matching signing certificates for in-place app updates (`adb install -r` or tapping a new APK over an old installation).
- **EAS Cloud Builds** (`eas build --platform android --profile preview`) sign with your EAS-managed keystore stored under `@kampusstudent2026s-team`.
- **Local Gradle Builds** (`mobile/android/app/build.gradle`) default to `signingConfigs.debug` unless a custom release keystore is configured.
- To update an existing **EAS-built** preview APK in place **without uninstalling** (preserving local app data & Clerk session):
  ```powershell
  cd c:\Users\kishw\.gemini\antigravity\scratch\kampus\mobile
  eas build --platform android --profile preview
  ```
- Never uninstall an existing user APK automatically; if Android rejects an APK install with `INSTALL_FAILED_UPDATE_INCOMPATIBLE`, verify both APKs use the same keystore.

---

## 10. Troubleshooting

- **Update not appearing on device**:
  - Verify `Updates.runtimeVersion` on the device (**Settings -> KAMPUS Application**) matches the `runtimeVersion` shown in `eas update:list --branch preview`.
  - Verify `Updates.channel` matches the channel you published to (`preview` vs `production`).
  - Remember: in `__DEV__` (`expo start`), `expo-updates` is intentionally inactive.
- **Duplicate/infinite checks**:
  - Guarded in `KampusOtaUpdater.tsx` with a 15-minute cooldown (`CHECK_COOLDOWN_MS`) and single-flight lock (`isCheckingRef`).
- **`expo-doctor` notice about non-CNG `android/` folder**:
  - Expected because `mobile/android/` is tracked directly. Always keep `app.json` and `AndroidManifest.xml` / `strings.xml` synchronized when bumping versions or permissions.

---

## 11. Release Safety Checklist

- [ ] `npm --prefix mobile run ts:check` passes with 0 errors.
- [ ] `npx tsc --noEmit` (root) and integration tests pass.
- [ ] `mobile/app.json` (`android.runtimeVersion`) matches `mobile/android/app/src/main/res/values/strings.xml` (`expo_runtime_version`).
- [ ] No native packages or `AndroidManifest.xml` permissions changed since the target binary's `runtimeVersion`.
- [ ] Update published first to `--channel preview` and verified across 2 launches (download + next-launch activation).
- [ ] Clerk login/session persistence verified before and after update.
- [ ] Only promoted to `--channel production` after preview sign-off.
