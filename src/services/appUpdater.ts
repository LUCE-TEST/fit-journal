import { Capacitor, registerPlugin } from '@capacitor/core';
import {
  BUNDLED_VERSION_CODE,
  BUNDLED_VERSION_NAME,
  hasNewerVersion,
  resolveDownloadUrl,
  type RemoteAppVersion,
} from '../lib/update/versionCheck';

const API_BASE = (
  (import.meta.env.VITE_API_BASE as string | undefined) || ''
).replace(/\/$/, '');

interface AppUpdateNativePlugin {
  getAppInfo(): Promise<{
    packageName: string;
    versionCode: number;
    versionName: string;
  }>;
  downloadAndInstall(options: {
    url: string;
    fileName: string;
    versionName: string;
  }): Promise<{
    started: boolean;
    mode: 'download_manager' | 'browser';
    downloadId?: number;
    fileName?: string;
  }>;
  openExternalUrl(options: { url: string }): Promise<{ ok: boolean }>;
}

const AppUpdateNative = registerPlugin<AppUpdateNativePlugin>('AppUpdate');

export function isNativeAndroidApp(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function getInstalledAppVersion(): Promise<{
  versionCode: number;
  versionName: string;
}> {
  if (isNativeAndroidApp()) {
    try {
      const info = await AppUpdateNative.getAppInfo();
      return {
        versionCode: Number(info.versionCode) || BUNDLED_VERSION_CODE,
        versionName: info.versionName || BUNDLED_VERSION_NAME,
      };
    } catch {
      // 忽略异常，回退到内置版本号
    }
  }
  return {
    versionCode: BUNDLED_VERSION_CODE,
    versionName: BUNDLED_VERSION_NAME,
  };
}

export interface UpdateCheckResult {
  localVersionCode: number;
  localVersionName: string;
  remote: RemoteAppVersion;
  hasUpdate: boolean;
  fullDownloadUrl: string;
  fullDownloadPageUrl: string;
}

export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  const local = await getInstalledAppVersion();
  const versionUrl = resolveDownloadUrl(API_BASE, '/api/app/version');
  const res = await fetch(versionUrl, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`检查更新失败 (HTTP ${res.status})`);
  }
  const remote = (await res.json()) as RemoteAppVersion;
  return {
    localVersionCode: local.versionCode,
    localVersionName: local.versionName,
    remote,
    hasUpdate: hasNewerVersion(local.versionCode, remote),
    fullDownloadUrl: resolveDownloadUrl(
      API_BASE,
      remote.downloadUrl || '/downloads/fit-journal-latest.apk'
    ),
    fullDownloadPageUrl: resolveDownloadUrl(
      API_BASE,
      remote.downloadPageUrl || '/download'
    ),
  };
}

export async function startApkDownload(
  url: string,
  versionName: string
): Promise<'download_manager' | 'browser'> {
  const fullUrl = resolveDownloadUrl(API_BASE, url);
  const safeVer = versionName.replace(/[^A-Za-z0-9._-]/g, '') || 'latest';
  if (isNativeAndroidApp()) {
    const result = await AppUpdateNative.downloadAndInstall({
      url: fullUrl,
      fileName: `fit-journal-v${safeVer}.apk`,
      versionName: safeVer,
    });
    return result.mode;
  }
  window.open(fullUrl, '_blank', 'noopener,noreferrer');
  return 'browser';
}

export async function openDownloadPage(): Promise<void> {
  const target = resolveDownloadUrl(API_BASE, '/download');
  if (isNativeAndroidApp()) {
    try {
      await AppUpdateNative.openExternalUrl({ url: target });
      return;
    } catch {
      // 回退到浏览器打开
    }
  }
  window.open(target, '_blank', 'noopener,noreferrer');
}
