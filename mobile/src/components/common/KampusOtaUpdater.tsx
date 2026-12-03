import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  AppState,
  AppStateStatus,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Updates from 'expo-updates';
import { checkAndDownloadUpdateSafely, isOtaSupportedRuntime } from '../../services/otaUpdates';

interface KampusOtaUpdaterProps {
  /** Only check after Clerk session restoration and brand intro finish to avoid startup contention. */
  ready: boolean;
}

const CHECK_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes minimum interval between automatic checks

/**
 * Silent background OTA update coordinator.
 * - Never delays startup or interrupts an active user session with a forced reload.
 * - Shows a compact "Updating KAMPUS..." pill only while downloading an available update.
 * - Downloaded updates apply automatically on the next safe launch.
 */
export const KampusOtaUpdater: React.FC<KampusOtaUpdaterProps> = ({ ready }) => {
  const insets = useSafeAreaInsets();
  const { isDownloading, isUpdatePending, currentlyRunning } = Updates.useUpdates();

  const [manualDownloading, setManualDownloading] = useState(false);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const isCheckingRef = useRef(false);
  const lastCheckAtRef = useRef(0);
  const downloadedInSessionRef = useRef(false);

  const showBanner = Boolean((isDownloading || manualDownloading) && !isUpdatePending);

  useEffect(() => {
    if (currentlyRunning.isEmergencyLaunch && currentlyRunning.emergencyLaunchReason) {
      console.warn(
        '[KAMPUS OTA Recovery] Launched embedded fallback bundle:',
        currentlyRunning.emergencyLaunchReason
      );
    }
  }, [currentlyRunning.isEmergencyLaunch, currentlyRunning.emergencyLaunchReason]);

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: showBanner ? 1 : 0,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [showBanner, fadeAnim]);

  useEffect(() => {
    if (!ready || !isOtaSupportedRuntime()) {
      return;
    }

    let isMounted = true;

    const triggerBackgroundCheck = async () => {
      if (isCheckingRef.current || downloadedInSessionRef.current) {
        return;
      }

      const now = Date.now();
      if (lastCheckAtRef.current > 0 && now - lastCheckAtRef.current < CHECK_COOLDOWN_MS) {
        return;
      }

      isCheckingRef.current = true;
      lastCheckAtRef.current = now;

      try {
        const outcome = await checkAndDownloadUpdateSafely(() => {
          if (isMounted) {
            setManualDownloading(true);
          }
        });
        if (isMounted && outcome.status === 'downloaded') {
          downloadedInSessionRef.current = true;
        }
      } catch {
        // Fail silently offline or on transient network issues — embedded/cached bundle stays active
      } finally {
        if (isMounted) {
          setManualDownloading(false);
        }
        isCheckingRef.current = false;
      }
    };

    const initialTimer = setTimeout(() => {
      void triggerBackgroundCheck();
    }, 1500);

    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        void triggerBackgroundCheck();
      }
    });

    return () => {
      isMounted = false;
      clearTimeout(initialTimer);
      subscription.remove();
    };
  }, [ready]);

  if (!showBanner) {
    return null;
  }

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.bannerContainer,
        {
          bottom: Math.max(insets.bottom, 16) + 64,
          opacity: fadeAnim,
        },
      ]}
    >
      <View style={styles.pill}>
        <ActivityIndicator size="small" color="#F7941D" />
        <Text style={styles.pillText}>Updating KAMPUS...</Text>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  bannerContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 999,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#092653',
    borderWidth: 1,
    borderColor: '#F7941D',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  pillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
