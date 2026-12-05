import React, { useState, useCallback } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { ClerkProvider } from '@clerk/clerk-expo';
import { tokenCache } from '@clerk/clerk-expo/token-cache';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import Constants from 'expo-constants';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { PlatformConfigProvider } from './src/context/PlatformConfigContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import { ErrorBoundary } from './src/components/common/ErrorBoundary';
import { KampusLaunchScreen } from './src/components/auth/KampusLaunchScreen';
import { KAMPUS_BRAND } from './src/components/auth/KampusBrandSystem';
import { KampusOtaUpdater } from './src/components/common/KampusOtaUpdater';

// Handle OAuth browser redirects cleanly at module entry
WebBrowser.maybeCompleteAuthSession();

Linking.addEventListener('url', (event) => {
  if (
    event?.url &&
    (event.url.includes('oauth') || event.url.includes('callback') || event.url.includes('kampus://'))
  ) {
    try {
      WebBrowser.maybeCompleteAuthSession();
    } catch {
      // safe fallback
    }
  }
});

const CLERK_PUBLISHABLE_KEY =
  process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ||
  (Constants.expoConfig?.extra as any)?.clerkPublishableKey ||
  'pk_test_b3JpZW50ZWQtamVubmV0LTU5NDUuY2xlcmsuYWNjb3VudHMuZGV2JA';

function MainApp() {
  const { isDark, colors } = useTheme();
  const {
    isLoading,
    sessionInitTimedOut,
    restoreError,
    retrySessionRestore,
    bypassSessionInitWait,
  } = useAuth();

  const [introFinished, setIntroFinished] = useState(false);

  const handleIntroFinished = useCallback(() => {
    setIntroFinished(true);
  }, []);

  const showLaunchScreen = isLoading || !introFinished;

  return (
    <>
      <StatusBar
        style={showLaunchScreen || !isDark ? 'dark' : 'light'}
        backgroundColor={showLaunchScreen ? KAMPUS_BRAND.white : colors.background}
      />
      {showLaunchScreen ? (
        <KampusLaunchScreen
          onIntroFinished={handleIntroFinished}
          sessionRestoreTimedOut={sessionInitTimedOut}
          restoreError={restoreError}
          onRetryRestore={retrySessionRestore}
          onContinueToLogin={bypassSessionInitWait}
        />
      ) : (
        <NavigationContainer>
          <RootNavigator />
        </NavigationContainer>
      )}
      <KampusOtaUpdater ready={!showLaunchScreen} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY} tokenCache={tokenCache}>
        <SafeAreaProvider>
          <PlatformConfigProvider>
            <ThemeProvider>
              <AuthProvider>
                <MainApp />
              </AuthProvider>
            </ThemeProvider>
          </PlatformConfigProvider>
        </SafeAreaProvider>
      </ClerkProvider>
    </ErrorBoundary>
  );
}
