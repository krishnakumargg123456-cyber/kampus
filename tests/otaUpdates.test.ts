import assert from 'assert';
import fs from 'fs';
import path from 'path';

function runOtaVerificationTests() {
  const rootDir = process.cwd();
  const mobileDir = path.join(rootDir, 'mobile');

  let passed = 0;
  function check(name: string, fn: () => void) {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  }

  // 1. Package & dependency verification
  check('expo-updates is installed in mobile/package.json at Expo SDK 52 compatible range', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(mobileDir, 'package.json'), 'utf-8'));
    assert.strictEqual(pkg.dependencies['expo'], '~52.0.0');
    assert.ok(pkg.dependencies['expo-updates'], 'expo-updates missing from mobile/package.json');
    assert.ok(
      pkg.dependencies['expo-updates'].startsWith('~0.27.'),
      `Unexpected expo-updates version for SDK 52: ${pkg.dependencies['expo-updates']}`
    );
  });

  // 2. app.json & runtimeVersion & updates configuration
  check('app.json configures EAS updates URL, non-blocking fallback, projectId, and deduplicated Android fields', () => {
    const appJson = JSON.parse(fs.readFileSync(path.join(mobileDir, 'app.json'), 'utf-8'));
    const expo = appJson.expo;
    assert.strictEqual(expo.android.package, 'com.kampus.studentlife');
    assert.strictEqual(expo.extra.eas.projectId, '13acd386-0e49-44ab-aed0-6e93a334e132');
    assert.strictEqual(
      expo.updates.url,
      'https://u.expo.dev/13acd386-0e49-44ab-aed0-6e93a334e132'
    );
    assert.strictEqual(expo.updates.enabled, true);
    assert.strictEqual(expo.updates.checkAutomatically, 'ON_LOAD');
    assert.strictEqual(expo.updates.fallbackToCacheTimeout, 0);
    assert.strictEqual(expo.android.runtimeVersion, expo.version);

    const uniquePerms = new Set(expo.android.permissions);
    assert.strictEqual(
      uniquePerms.size,
      expo.android.permissions.length,
      'Duplicate permissions found in app.json'
    );
    assert.strictEqual(expo.android.intentFilters.length, 1, 'Duplicate intentFilters found in app.json');
  });

  // 3. eas.json channels verification
  check('eas.json binds development, preview, and production profiles to isolated channels', () => {
    const easJson = JSON.parse(fs.readFileSync(path.join(mobileDir, 'eas.json'), 'utf-8'));
    assert.strictEqual(easJson.build.development.channel, 'development');
    assert.strictEqual(easJson.build.development.developmentClient, true);
    assert.strictEqual(easJson.build.preview.channel, 'preview');
    assert.strictEqual(easJson.build.preview.android.buildType, 'apk');
    assert.strictEqual(easJson.build.production.channel, 'production');
    assert.strictEqual(easJson.build.production.android.buildType, 'app-bundle');
  });

  // 4. Native Android Manifest & strings.xml parity
  check('AndroidManifest.xml and strings.xml have expo-updates enabled and matching runtimeVersion', () => {
    const manifest = fs.readFileSync(
      path.join(mobileDir, 'android/app/src/main/AndroidManifest.xml'),
      'utf-8'
    );
    const stringsXml = fs.readFileSync(
      path.join(mobileDir, 'android/app/src/main/res/values/strings.xml'),
      'utf-8'
    );

    assert.ok(manifest.includes('android:name="expo.modules.updates.ENABLED" android:value="true"'));
    assert.ok(
      manifest.includes(
        'android:name="expo.modules.updates.EXPO_UPDATE_URL" android:value="https://u.expo.dev/13acd386-0e49-44ab-aed0-6e93a334e132"'
      )
    );
    assert.ok(
      manifest.includes(
        'android:name="expo.modules.updates.EXPO_RUNTIME_VERSION" android:value="@string/expo_runtime_version"'
      )
    );
    assert.ok(
      manifest.includes(
        'android:name="expo.modules.updates.UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY"'
      )
    );
    assert.ok(stringsXml.includes('<string name="expo_runtime_version">1.0.0</string>'));
  });

  // 5. Clerk preservation & safe background update behavior
  check('App.tsx preserves ClerkProvider + tokenCache and mounts KampusOtaUpdater non-blockingly', () => {
    const appTsx = fs.readFileSync(path.join(mobileDir, 'App.tsx'), 'utf-8');
    const updaterTsx = fs.readFileSync(
      path.join(mobileDir, 'src/components/common/KampusOtaUpdater.tsx'),
      'utf-8'
    );
    const serviceTs = fs.readFileSync(
      path.join(mobileDir, 'src/services/otaUpdates.ts'),
      'utf-8'
    );

    assert.ok(appTsx.includes('<ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY} tokenCache={tokenCache}>'));
    assert.ok(appTsx.includes('<KampusOtaUpdater ready={!showLaunchScreen} />'));

    // Ensure background updater never calls reloadAsync automatically mid-session
    assert.ok(
      !updaterTsx.includes('reloadAsync'),
      'KampusOtaUpdater must apply updates on next safe launch, not force reload mid-session'
    );
    assert.ok(serviceTs.includes('DEFAULT_CHECK_TIMEOUT_MS'), 'Timeout protection missing');
    assert.ok(updaterTsx.includes('CHECK_COOLDOWN_MS'), 'Loop prevention cooldown missing');
    assert.ok(updaterTsx.includes('Updating KAMPUS...'), 'Status pill copy missing');
  });

  console.log(`\nALL ${passed} OTA CONFIGURATION & SAFETY TESTS PASSED.`);
}

runOtaVerificationTests();
