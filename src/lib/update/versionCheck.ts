export const BUNDLED_VERSION_CODE = 5;
export const BUNDLED_VERSION_NAME = '1.1.3';
export const UPDATE_SNOOZE_MS = 24 * 60 * 60 * 1000;
const SNOOZE_STORAGE_KEY = 'fitjournal_update_snooze_v1';

export interface RemoteAppVersion {
  versionCode: number;
  versionName: string;
  minSupportedCode?: number;
  releasedAt: string;
  changelog: string[];
  sha256?: string;
  apkAvailable: boolean;
  sizeBytes: number;
  downloadUrl: string;
  downloadPageUrl?: string;
}

export function hasNewerVersion(
  localVersionCode: number,
  remote: RemoteAppVersion | null | undefined
): boolean {
  if (!remote || !remote.apkAvailable) return false;
  return Number(remote.versionCode) > Number(localVersionCode);
}

export function formatApkSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '未知大小';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function resolveDownloadUrl(apiBase: string, rawPath: string): string {
  const trimmedPath = (rawPath || '').trim();
  if (/^https?:\/\//i.test(trimmedPath)) return trimmedPath;
  const normalizedBase = (apiBase || '').replace(/\/$/, '');
  const normalizedPath = trimmedPath.startsWith('/')
    ? trimmedPath
    : `/${trimmedPath}`;
  return normalizedBase ? `${normalizedBase}${normalizedPath}` : normalizedPath;
}

export function isUpdateSnoozed(
  versionCode: number,
  nowMs = Date.now()
): boolean {
  try {
    const raw = globalThis.localStorage?.getItem(SNOOZE_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { versionCode?: number; untilMs?: number };
    return (
      Number(parsed.versionCode) === Number(versionCode) &&
      typeof parsed.untilMs === 'number' &&
      nowMs < parsed.untilMs
    );
  } catch {
    return false;
  }
}

export function snoozeUpdate(versionCode: number, nowMs = Date.now()): void {
  try {
    globalThis.localStorage?.setItem(
      SNOOZE_STORAGE_KEY,
      JSON.stringify({
        versionCode: Number(versionCode),
        untilMs: nowMs + UPDATE_SNOOZE_MS,
      })
    );
  } catch {
    // 忽略存储受限异常
  }
}
