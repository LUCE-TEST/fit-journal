import { describe, expect, it } from 'vitest';
import {
  formatApkSize,
  hasNewerVersion,
  resolveDownloadUrl,
  type RemoteAppVersion,
} from './versionCheck';

const baseRemote: RemoteAppVersion = {
  versionCode: 3,
  versionName: '1.2.0',
  releasedAt: '2026-12-21',
  changelog: ['优化体验'],
  apkAvailable: true,
  sizeBytes: 7 * 1024 * 1024 + 512 * 1024,
  downloadUrl: '/downloads/fit-journal-latest.apk',
};

describe('versionCheck helpers', () => {
  it('detects newer version only when apk is available and code is strictly greater', () => {
    expect(hasNewerVersion(2, baseRemote)).toBe(true);
    expect(hasNewerVersion(3, baseRemote)).toBe(false);
    expect(hasNewerVersion(4, baseRemote)).toBe(false);
    expect(hasNewerVersion(1, { ...baseRemote, apkAvailable: false })).toBe(false);
    expect(hasNewerVersion(1, null)).toBe(false);
  });

  it('formats APK file sizes safely', () => {
    expect(formatApkSize(7.5 * 1024 * 1024)).toBe('7.5 MB');
    expect(formatApkSize(0)).toBe('未知大小');
    expect(formatApkSize(-10)).toBe('未知大小');
  });

  it('resolves relative and absolute download URLs cleanly', () => {
    expect(
      resolveDownloadUrl('http://60.205.57.113/', '/downloads/fit-journal-latest.apk')
    ).toBe('http://60.205.57.113/downloads/fit-journal-latest.apk');
    expect(
      resolveDownloadUrl('', '/downloads/fit-journal-latest.apk')
    ).toBe('/downloads/fit-journal-latest.apk');
    expect(
      resolveDownloadUrl('http://60.205.57.113', 'https://example.com/app.apk')
    ).toBe('https://example.com/app.apk');
  });
});
