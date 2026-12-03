import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

export interface OtaDiagnostics {
  isEnabled: boolean;
  isDevMode: boolean;
  isEmbeddedLaunch: boolean;
  isEmergencyLaunch: boolean;
  emergencyLaunchReason: string | null;
  channel: string;
  runtimeVersion: string;
  appVersion: string;
  updateId: string | null;
  createdAt: string | null;
}

export interface OtaCheckOutcome {
  status: 'downloaded' | 'up-to-date' | 'unsupported' | 'timeout' | 'error';
  updateId?: string;
  reason?: string;
}

const DEFAULT_CHECK_TIMEOUT_MS = 12000;
const DEFAULT_FETCH_TIMEOUT_MS = 45000;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`OTA_TIMEOUT:${label}`));
    }, timeoutMs);

    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

/** Returns true only when native expo-updates is compiled and enabled outside dev/web. */
export function isOtaSupportedRuntime(): boolean {
  if (__DEV__ || Platform.OS === 'web') {
    return false;
  }
  return Boolean(Updates.isEnabled);
}

/** Exposes non-sensitive OTA diagnostics for Support/Settings and troubleshooting. */
export function getOtaDiagnostics(): OtaDiagnostics {
  const appVersion = Constants.expoConfig?.version || '1.0.0';
  const configuredRuntime =
    typeof Constants.expoConfig?.android?.runtimeVersion === 'string'
      ? Constants.expoConfig.android.runtimeVersion
      : appVersion;

  return {
    isEnabled: Boolean(Updates.isEnabled),
    isDevMode: __DEV__,
    isEmbeddedLaunch: Boolean(Updates.isEmbeddedLaunch),
    isEmergencyLaunch: Boolean(Updates.isEmergencyLaunch),
    emergencyLaunchReason: Updates.emergencyLaunchReason ?? null,
    channel: Updates.channel || 'embedded',
    runtimeVersion: Updates.runtimeVersion || configuredRuntime,
    appVersion,
    updateId: Updates.updateId ?? null,
    createdAt: Updates.createdAt ? Updates.createdAt.toISOString() : null,
  };
}

/**
 * Checks for a compatible EAS Update and downloads it in the background without
 * reloading the active app session. The downloaded bundle activates on next launch.
 */
export async function checkAndDownloadUpdateSafely(
  onDownloadStart?: () => void
): Promise<OtaCheckOutcome> {
  if (!isOtaSupportedRuntime()) {
    return {
      status: 'unsupported',
      reason: __DEV__
        ? 'OTA checks are skipped in local development mode.'
        : 'Native expo-updates is not enabled on this build.',
    };
  }

  try {
    const checkResult = await withTimeout(
      Updates.checkForUpdateAsync(),
      DEFAULT_CHECK_TIMEOUT_MS,
      'checkForUpdate'
    );

    if (!checkResult.isAvailable) {
      return { status: 'up-to-date' };
    }

    onDownloadStart?.();

    const fetchResult = await withTimeout(
      Updates.fetchUpdateAsync(),
      DEFAULT_FETCH_TIMEOUT_MS,
      'fetchUpdate'
    );

    if (fetchResult.isNew) {
      return {
        status: 'downloaded',
        updateId: fetchResult.manifest?.id,
      };
    }

    return { status: 'up-to-date' };
  } catch (err: any) {
    const message = err?.message ? String(err.message) : 'Unable to check for updates';
    if (message.startsWith('OTA_TIMEOUT:')) {
      return {
        status: 'timeout',
        reason: 'Update check timed out due to slow or offline network.',
      };
    }
    return {
      status: 'error',
      reason: message,
    };
  }
}

/** Reloads the app cleanly when the user explicitly chooses to restart for an update. */
export async function applyPendingUpdateNow(): Promise<boolean> {
  if (!isOtaSupportedRuntime()) {
    return false;
  }
  await Updates.reloadAsync();
  return true;
}
