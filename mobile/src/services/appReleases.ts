import { NativeModules, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system';
import { apiRequest } from '../config/api';

export interface AppRelease {
  id: string;
  versionName: string;
  versionCode: number;
  packageId: string;
  title: string;
  description: string;
  whatsNew: string;
  releaseNotes: {
    newFeatures: string[];
    improvements: string[];
    bugFixes: string[];
    securityUpdates: string[];
  };
  apkUrl: string;
  apkSha256: string;
  signingCertificateSha256: string;
  apkSizeBytes: number | null;
  releaseDate: string;
  minSupportedVersionCode: number;
  mandatory: boolean;
}

interface ReleaseCheck {
  release: AppRelease | null;
  updateAvailable: boolean;
  mandatory: boolean;
  endpointUnavailable?: boolean;
}

const PACKAGE_ID = 'com.kampus.studentlife';
const normalizeSha256 = (value: string) => value.replace(/[^a-f0-9]/gi, '').toLowerCase();

export const getInstalledAppVersionCode = (): number => {
  const configuredCode = Constants.expoConfig?.android?.versionCode;
  return typeof configuredCode === 'number' && Number.isSafeInteger(configuredCode) ? configuredCode : 1;
};

export async function getLatestAppRelease(): Promise<ReleaseCheck> {
  try {
    return await apiRequest<ReleaseCheck>(
      `/api/app-releases/latest?packageId=${encodeURIComponent(PACKAGE_ID)}&installedVersionCode=${getInstalledAppVersionCode()}`,
      { retries: 0 }
    );
  } catch (err: any) {
    if (err?.status === 404 || err?.code === 'API_NOT_FOUND') {
      return { release: null, updateAvailable: false, mandatory: false, endpointUnavailable: true };
    }
    throw err;
  }
}

export async function getAppReleaseHistory(): Promise<AppRelease[]> {
  try {
    const result = await apiRequest<{ releases: AppRelease[] }>('/api/app-releases/history', { retries: 0 });
    return result.releases;
  } catch (err: any) {
    if (err?.status === 404 || err?.code === 'API_NOT_FOUND') {
      return [];
    }
    throw err;
  }
}

export async function reportAppReleaseAdoption(release: Pick<AppRelease, 'id'>, token: string | null): Promise<void> {
  if (!token) return;
  await apiRequest('/api/app-releases/adoptions', {
    method: 'POST',
    token,
    retries: 0,
    body: { releaseId: release.id, installedVersionCode: getInstalledAppVersionCode() },
  });
}

export async function downloadAndOpenAppRelease(
  release: AppRelease,
  onProgress: (progress: number) => void,
  onVerified: () => Promise<void>
): Promise<void> {
  if (Platform.OS !== 'android') throw new Error('Android APK updates are available only on Android devices.');
  if (!release.apkUrl.startsWith('https://') || release.packageId !== PACKAGE_ID) {
    throw new Error('The release download information is invalid.');
  }
  if (!FileSystem.cacheDirectory) throw new Error('Private temporary storage is unavailable on this device.');

  const updateDirectory = `${FileSystem.cacheDirectory}updates/`;
  await FileSystem.makeDirectoryAsync(updateDirectory, { intermediates: true });
  const apkUri = `${updateDirectory}kampus-${release.versionCode}.apk`;
  const oldFile = await FileSystem.getInfoAsync(apkUri);
  if (oldFile.exists) await FileSystem.deleteAsync(apkUri, { idempotent: true });

  const task = FileSystem.createDownloadResumable(
    release.apkUrl,
    apkUri,
    { headers: { Accept: 'application/vnd.android.package-archive' } },
    (progress) => {
      if (progress.totalBytesExpectedToWrite > 0) {
        onProgress(Math.min(0.9, progress.totalBytesWritten / progress.totalBytesExpectedToWrite * 0.9));
      }
    }
  );
  const download = await task.downloadAsync();
  if (!download) throw new Error('The APK download was cancelled before it completed.');
  if (download.status !== 200) {
    await FileSystem.deleteAsync(download.uri, { idempotent: true });
    throw new Error(`The APK download failed (HTTP ${download.status}).`);
  }
  const info = await FileSystem.getInfoAsync(download.uri, { size: true });
  if (!info.exists || !info.size || info.size <= 0 || (release.apkSizeBytes !== null && info.size !== release.apkSizeBytes)) {
    await FileSystem.deleteAsync(download.uri, { idempotent: true });
    throw new Error('The downloaded APK size does not match the published release.');
  }

  const installer = NativeModules.KampusUpdateInstaller as {
    verifyApk: (uri: string, packageId: string, versionName: string, versionCode: number, certificateSha256: string, apkSha256: string) => Promise<void>;
    openInstaller: (uri: string) => Promise<void>;
  } | undefined;
  if (!installer?.verifyApk || !installer.openInstaller) {
    throw new Error('This KAMPUS build does not include the secure Android installer. Install the latest app build to continue.');
  }

  await installer.verifyApk(
    download.uri,
    release.packageId,
    release.versionName,
    release.versionCode,
    normalizeSha256(release.signingCertificateSha256),
    normalizeSha256(release.apkSha256)
  );
  await onVerified();
  await installer.openInstaller(download.uri);
}
