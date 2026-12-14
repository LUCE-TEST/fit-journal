import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ALARM_PREFS,
  detectPlatformInfo,
  generateToneWavBytes,
  getToneWavDataUrl,
  loadAlarmPrefs,
} from './alarm';

describe('workout alarm utilities (Mac / Windows / Android / iOS / HarmonyOS)', () => {
  it('detects all 5 target platforms accurately', () => {
    const mac = detectPlatformInfo(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
      0
    );
    expect(mac.kind).toBe('macos');
    expect(mac.label).toBe('Mac 电脑');
    expect(mac.isMobile).toBe(false);

    const win = detectPlatformInfo(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
      0
    );
    expect(win.kind).toBe('windows');
    expect(win.label).toBe('Windows 电脑');
    expect(win.isMobile).toBe(false);

    const iphone = detectPlatformInfo(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      5
    );
    expect(iphone.kind).toBe('ios');
    expect(iphone.label).toBe('苹果手机');
    expect(iphone.isMobile).toBe(true);

    const ipadDesktopUa = detectPlatformInfo(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
      5
    );
    expect(ipadDesktopUa.kind).toBe('ios');

    const android = detectPlatformInfo(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36',
      5
    );
    expect(android.kind).toBe('android');
    expect(android.label).toBe('安卓手机');
    expect(android.isMobile).toBe(true);

    const harmonyWithAndroid = detectPlatformInfo(
      'Mozilla/5.0 (Linux; Android 12; HarmonyOS; NOH-AN00) AppleWebKit/537.36 HuaweiBrowser/15.0 Mobile Safari/537.36',
      5
    );
    expect(harmonyWithAndroid.kind).toBe('harmonyos');
    expect(harmonyWithAndroid.label).toBe('鸿蒙手机');
    expect(harmonyWithAndroid.isMobile).toBe(true);

    const harmonyNext = detectPlatformInfo(
      'Mozilla/5.0 (Phone; OpenHarmony 5.0) AppleWebKit/537.36 ArkWeb/4.1 Mobile Safari/537.36',
      5
    );
    expect(harmonyNext.kind).toBe('harmonyos');
    expect(harmonyNext.label).toBe('鸿蒙手机');
  });

  it('synthesizes valid non-silent RIFF/WAVE audio bytes for all 3 alarm sounds', () => {
    for (const type of ['chime', 'bell', 'energetic'] as const) {
      const bytes = generateToneWavBytes(type);
      expect(bytes.length).toBeGreaterThan(44 + 22050);

      const header = String.fromCharCode(...bytes.slice(0, 4));
      const wave = String.fromCharCode(...bytes.slice(8, 12));
      expect(header).toBe('RIFF');
      expect(wave).toBe('WAVE');

      let nonZeroSamples = 0;
      for (let i = 44; i < bytes.length; i++) {
        if (bytes[i] !== 0) nonZeroSamples++;
      }
      expect(nonZeroSamples).toBeGreaterThan(1000);

      const dataUrl = getToneWavDataUrl(type);
      expect(dataUrl.startsWith('data:audio/wav;base64,')).toBe(true);
    }
  });

  it('loads default alarm preferences cleanly in non-browser environments', () => {
    expect(loadAlarmPrefs()).toEqual(DEFAULT_ALARM_PREFS);
  });
});
