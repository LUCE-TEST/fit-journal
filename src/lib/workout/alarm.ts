export type AlarmSoundType = 'chime' | 'bell' | 'energetic';

export type PlatformKind =
  | 'macos'
  | 'windows'
  | 'ios'
  | 'android'
  | 'harmonyos'
  | 'other';

export interface PlatformInfo {
  kind: PlatformKind;
  label: string;
  isMobile: boolean;
  tip: string;
}

export interface WorkoutAlarmPrefs {
  enabled: boolean;
  soundEnabled: boolean;
  voiceEnabled: boolean;
  vibrateEnabled: boolean;
  notificationEnabled: boolean;
  keepAwakeEnabled: boolean;
  soundType: AlarmSoundType;
}

export type AlarmNotifPermission = NotificationPermission | 'unsupported';

export interface AlarmCapabilities {
  isSecureContext: boolean;
  supportsVibration: boolean;
  supportsVoice: boolean;
  supportsWakeLock: boolean;
  supportsNotification: boolean;
  notificationPermission: AlarmNotifPermission;
}

export const WORKOUT_ALARM_PREFS_KEY = 'fitjournal_workout_alarm_prefs_v1';

export const ALARM_SOUND_LABELS: Record<AlarmSoundType, string> = {
  chime: '清脆三连音',
  bell: '温和提示铃',
  energetic: '活力双节拍',
};

export const DEFAULT_ALARM_PREFS: WorkoutAlarmPrefs = {
  enabled: true,
  soundEnabled: true,
  voiceEnabled: true,
  vibrateEnabled: true,
  notificationEnabled: true,
  keepAwakeEnabled: true,
  soundType: 'chime',
};

export function loadAlarmPrefs(): WorkoutAlarmPrefs {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_ALARM_PREFS };
    const raw = localStorage.getItem(WORKOUT_ALARM_PREFS_KEY);
    if (!raw) return { ...DEFAULT_ALARM_PREFS };
    const parsed = JSON.parse(raw) as Partial<WorkoutAlarmPrefs>;
    const soundType: AlarmSoundType =
      parsed.soundType === 'bell' || parsed.soundType === 'energetic'
        ? parsed.soundType
        : 'chime';
    return {
      enabled: parsed.enabled ?? DEFAULT_ALARM_PREFS.enabled,
      soundEnabled: parsed.soundEnabled ?? DEFAULT_ALARM_PREFS.soundEnabled,
      voiceEnabled: parsed.voiceEnabled ?? DEFAULT_ALARM_PREFS.voiceEnabled,
      vibrateEnabled: parsed.vibrateEnabled ?? DEFAULT_ALARM_PREFS.vibrateEnabled,
      notificationEnabled:
        parsed.notificationEnabled ?? DEFAULT_ALARM_PREFS.notificationEnabled,
      keepAwakeEnabled:
        parsed.keepAwakeEnabled ?? DEFAULT_ALARM_PREFS.keepAwakeEnabled,
      soundType,
    };
  } catch {
    return { ...DEFAULT_ALARM_PREFS };
  }
}

export function saveAlarmPrefs(prefs: WorkoutAlarmPrefs): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(WORKOUT_ALARM_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // 忽略本地存储写入限制
  }
}

export function detectPlatformInfo(
  userAgent?: string,
  maxTouchPoints?: number
): PlatformInfo {
  const ua =
    userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const touchPoints =
    maxTouchPoints ??
    (typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0);

  // 必须先于 Android 检测鸿蒙，部分旧版鸿蒙 UA 同时携带 Android 与 HarmonyOS/HuaweiBrowser
  if (/HarmonyOS|OpenHarmony|ArkWeb|HMSCore|HuaweiBrowser/i.test(ua)) {
    return {
      kind: 'harmonyos',
      label: '鸿蒙手机',
      isMobile: true,
      tip: '已适配鸿蒙手机（铃声 + 震动 + 语音播报 + 页内弹窗）；建议运动时保持亮屏或将网页添加到桌面，避免锁屏后浏览器被省电冻结。',
    };
  }

  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) {
    return {
      kind: 'ios',
      label: '苹果手机',
      isMobile: true,
      tip: '已适配苹果手机（铃声 + 语音播报 + 页内弹窗）；点击「开始爬楼梯」会自动激活 iOS 音频通道，运动时请关闭侧边静音键并尽量保持亮屏。',
    };
  }

  if (/Android/i.test(ua)) {
    return {
      kind: 'android',
      label: '安卓手机',
      isMobile: true,
      tip: '已适配安卓手机（铃声 + 震动 + 语音播报 + 系统通知）；若切到后台建议在浏览器允许通知与后台运行。',
    };
  }

  if (/Macintosh|Mac OS X/i.test(ua)) {
    return {
      kind: 'macos',
      label: 'Mac 电脑',
      isMobile: false,
      tip: '已适配 Mac 电脑（铃声 + 语音播报 + 标签页标题闪烁 + 桌面通知）；切换其他浏览器标签页也能看到闪烁与听到提示音。',
    };
  }

  if (/Windows/i.test(ua)) {
    return {
      kind: 'windows',
      label: 'Windows 电脑',
      isMobile: false,
      tip: '已适配 Windows 电脑（铃声 + 语音播报 + 标签页标题闪烁 + 桌面通知）；切换其他窗口或标签页也能及时收到提醒。',
    };
  }

  return {
    kind: 'other',
    label: '当前设备',
    isMobile: false,
    tip: '已启用跨平台结束提醒（铃声 + 语音播报 + 页内强弹窗 + 标题闪烁），建议在运动开始前点击「试听提醒」确认音量。',
  };
}

export function getAlarmCapabilities(): AlarmCapabilities {
  const isSecureContext =
    typeof window !== 'undefined' && Boolean(window.isSecureContext);
  const supportsVibration =
    typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  const supportsVoice =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.speechSynthesis?.speak === 'function';
  const supportsWakeLock =
    typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const supportsNotification =
    isSecureContext &&
    typeof window !== 'undefined' &&
    'Notification' in window;
  const notificationPermission: AlarmNotifPermission = supportsNotification
    ? Notification.permission
    : 'unsupported';

  return {
    isSecureContext,
    supportsVibration,
    supportsVoice,
    supportsWakeLock,
    supportsNotification,
    notificationPermission,
  };
}

interface ToneSegment {
  startSec: number;
  durationSec: number;
  freqHz: number;
  gain: number;
}

const SOUND_PATTERNS: Record<AlarmSoundType, { totalSec: number; notes: ToneSegment[] }> = {
  chime: {
    totalSec: 1.8,
    notes: [
      { startSec: 0.0, durationSec: 0.36, freqHz: 523.25, gain: 0.42 },
      { startSec: 0.24, durationSec: 0.36, freqHz: 659.25, gain: 0.42 },
      { startSec: 0.48, durationSec: 0.38, freqHz: 783.99, gain: 0.44 },
      { startSec: 0.74, durationSec: 0.85, freqHz: 1046.5, gain: 0.48 },
    ],
  },
  bell: {
    totalSec: 2.0,
    notes: [
      { startSec: 0.0, durationSec: 1.1, freqHz: 440, gain: 0.36 },
      { startSec: 0.0, durationSec: 1.1, freqHz: 659.25, gain: 0.28 },
      { startSec: 0.0, durationSec: 1.1, freqHz: 880, gain: 0.24 },
      { startSec: 0.85, durationSec: 1.05, freqHz: 880, gain: 0.34 },
    ],
  },
  energetic: {
    totalSec: 1.6,
    notes: [
      { startSec: 0.0, durationSec: 0.16, freqHz: 587.33, gain: 0.44 },
      { startSec: 0.18, durationSec: 0.16, freqHz: 783.99, gain: 0.46 },
      { startSec: 0.38, durationSec: 0.3, freqHz: 1046.5, gain: 0.5 },
      { startSec: 0.82, durationSec: 0.16, freqHz: 783.99, gain: 0.44 },
      { startSec: 1.02, durationSec: 0.48, freqHz: 1174.66, gain: 0.52 },
    ],
  },
};

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

export function generateToneWavBytes(soundType: AlarmSoundType): Uint8Array {
  const sampleRate = 22050;
  const pattern = SOUND_PATTERNS[soundType];
  const sampleCount = Math.floor(sampleRate * pattern.totalSec);
  const dataByteLength = sampleCount * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  const attackSec = 0.015;
  for (let i = 0; i < sampleCount; i++) {
    const t = i / sampleRate;
    let sum = 0;
    for (const note of pattern.notes) {
      const dt = t - note.startSec;
      if (dt < 0 || dt > note.durationSec) continue;
      const env =
        dt < attackSec
          ? dt / attackSec
          : Math.exp(-4.2 * ((dt - attackSec) / Math.max(0.05, note.durationSec - attackSec)));
      const fundamental = Math.sin(2 * Math.PI * note.freqHz * dt);
      const harmonic = 0.25 * Math.sin(2 * Math.PI * note.freqHz * 2 * dt);
      sum += note.gain * env * (fundamental + harmonic);
    }
    const clamped = Math.max(-0.95, Math.min(0.95, sum));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  return new Uint8Array(buffer);
}

const cachedWavDataUrls: Partial<Record<AlarmSoundType, string>> = {};

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

export function getToneWavDataUrl(soundType: AlarmSoundType): string {
  const existing = cachedWavDataUrls[soundType];
  if (existing) return existing;
  const bytes = generateToneWavBytes(soundType);
  const url = `data:audio/wav;base64,${bytesToBase64(bytes)}`;
  cachedWavDataUrls[soundType] = url;
  return url;
}

export interface CompletionAlarmOptions {
  title: string;
  body: string;
  voiceText: string;
  onAutoStop?: () => void;
}

class WorkoutAlarmController {
  private audioCtx: AudioContext | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private currentSoundType: AlarmSoundType | null = null;
  private repeatTimerId: number | null = null;
  private titleFlashTimerId: number | null = null;
  private savedTitle: string | null = null;
  private wakeLockSentinel: { release: () => Promise<void> } | null = null;

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    if (!this.audioCtx) {
      this.audioCtx = new Ctor();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => undefined);
    }
    return this.audioCtx;
  }

  private ensureAudioElement(soundType: AlarmSoundType): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.preload = 'auto';
      this.audioEl.setAttribute('playsinline', '');
      this.audioEl.setAttribute('webkit-playsinline', '');
    }
    if (this.currentSoundType !== soundType) {
      this.audioEl.src = getToneWavDataUrl(soundType);
      this.currentSoundType = soundType;
    }
    return this.audioEl;
  }

  /**
   * 必须在用户点击「开始爬楼梯」/「试听提醒」同步调用，
   * 用于解锁 iOS Safari / 鸿蒙浏览器 / 桌面 Chrome 自动播放限制。
   */
  public primeMedia(soundType: AlarmSoundType = 'chime'): void {
    try {
      const ctx = this.ensureAudioContext();
      if (ctx) {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
        src.start(0);
      }
    } catch {
      // 忽略 AudioContext 解锁失败
    }

    try {
      const el = this.ensureAudioElement(soundType);
      if (el) {
        el.muted = true;
        const p = el.play();
        if (p && typeof p.then === 'function') {
          void p
            .then(() => {
              el.pause();
              el.currentTime = 0;
              el.muted = false;
            })
            .catch(() => {
              el.muted = false;
            });
        } else {
          el.pause();
          el.currentTime = 0;
          el.muted = false;
        }
      }
    } catch {
      // 忽略 HTMLAudioElement 预加载限制
    }
  }

  private playWebAudioFallback(soundType: AlarmSoundType): void {
    try {
      const ctx = this.ensureAudioContext();
      if (!ctx) return;
      const pattern = SOUND_PATTERNS[soundType];
      const baseTime = ctx.currentTime + 0.02;

      for (const note of pattern.notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(note.freqHz, baseTime + note.startSec);

        gain.gain.setValueAtTime(0.0001, baseTime + note.startSec);
        gain.gain.exponentialRampToValueAtTime(
          Math.max(0.01, note.gain * 0.55),
          baseTime + note.startSec + 0.02
        );
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          baseTime + note.startSec + note.durationSec
        );

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(baseTime + note.startSec);
        osc.stop(baseTime + note.startSec + note.durationSec + 0.02);
      }
    } catch {
      // 忽略音频通道受限错误
    }
  }

  private playSound(soundType: AlarmSoundType): void {
    const el = this.ensureAudioElement(soundType);
    if (!el) {
      this.playWebAudioFallback(soundType);
      return;
    }
    try {
      el.muted = false;
      el.volume = 1;
      el.currentTime = 0;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        void playPromise.catch(() => {
          this.playWebAudioFallback(soundType);
        });
      }
    } catch {
      this.playWebAudioFallback(soundType);
    }
  }

  private speakText(text: string): void {
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const synth = window.speechSynthesis;
      synth.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'zh-CN';
      utter.rate = 1.0;
      utter.pitch = 1.0;
      synth.speak(utter);
    } catch {
      // 忽略无语音包环境
    }
  }

  private triggerVibration(): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([500, 220, 500, 220, 700]);
      }
    } catch {
      // 忽略不支持震动的浏览器
    }
  }

  public async sendSystemNotification(title: string, body: string): Promise<void> {
    if (
      typeof window === 'undefined' ||
      !window.isSecureContext ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return;
    }

    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 800)),
        ]);
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, {
            body,
            icon: '/pwa-192.png',
            tag: 'fitjournal-stair-done',
            renotify: true,
            vibrate: [400, 200, 400],
          } as NotificationOptions);
          return;
        }
      }
    } catch {
      // 回退至桌面 Notification 构造器
    }

    try {
      new Notification(title, {
        body,
        icon: '/pwa-192.png',
        tag: 'fitjournal-stair-done',
      });
    } catch {
      // 部分移动端浏览器禁止直接 new Notification，静默降级为页内强弹窗+铃声
    }
  }

  public playSingleAlert(
    prefs: WorkoutAlarmPrefs,
    opts?: Partial<CompletionAlarmOptions>
  ): void {
    this.primeMedia(prefs.soundType);
    if (prefs.soundEnabled) {
      this.playSound(prefs.soundType);
    }
    if (prefs.voiceEnabled && opts?.voiceText) {
      this.speakText(opts.voiceText);
    }
    if (prefs.vibrateEnabled) {
      this.triggerVibration();
    }
    if (prefs.notificationEnabled && opts?.title) {
      void this.sendSystemNotification(opts.title, opts.body ?? '');
    }
  }

  public startCompletionAlarm(
    prefs: WorkoutAlarmPrefs,
    opts: CompletionAlarmOptions
  ): void {
    this.stopAlarm();

    if (prefs.soundEnabled) {
      this.playSound(prefs.soundType);
    }
    if (prefs.voiceEnabled) {
      this.speakText(opts.voiceText);
    }
    if (prefs.vibrateEnabled) {
      this.triggerVibration();
    }
    if (prefs.notificationEnabled) {
      void this.sendSystemNotification(opts.title, opts.body);
    }

    // 桌面浏览器标题闪烁（切换其他标签页也醒目可见）
    if (typeof document !== 'undefined') {
      this.savedTitle = document.title;
      let flash = false;
      document.title = '⏰ 爬楼梯计时结束！- 轻步健身';
      this.titleFlashTimerId = window.setInterval(() => {
        flash = !flash;
        document.title = flash
          ? '🎉 30 分钟已达标 - 轻步健身'
          : '⏰ 爬楼梯计时结束！- 轻步健身';
      }, 900);
    }

    // 周期重复响铃与震动，最多响约 50 秒（12 次）后自动停铃防止耗电
    if (typeof window !== 'undefined' && (prefs.soundEnabled || prefs.vibrateEnabled)) {
      let cycles = 1;
      this.repeatTimerId = window.setInterval(() => {
        cycles++;
        if (cycles > 12) {
          this.stopAlarm();
          opts.onAutoStop?.();
          return;
        }
        if (prefs.soundEnabled) {
          this.playSound(prefs.soundType);
        }
        if (prefs.vibrateEnabled) {
          this.triggerVibration();
        }
        if (prefs.voiceEnabled && cycles === 3) {
          this.speakText(opts.voiceText);
        }
      }, 4200);
    }
  }

  public stopAlarm(): void {
    if (this.repeatTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.repeatTimerId);
      this.repeatTimerId = null;
    }

    if (this.titleFlashTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.titleFlashTimerId);
      this.titleFlashTimerId = null;
    }
    if (this.savedTitle !== null && typeof document !== 'undefined') {
      document.title = this.savedTitle;
      this.savedTitle = null;
    }

    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.currentTime = 0;
      } catch {
        // 忽略重置错误
      }
    }

    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // 忽略语音取消异常
    }

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(0);
      }
    } catch {
      // 忽略停止震动异常
    }
  }

  public async requestNotificationPermission(): Promise<AlarmNotifPermission> {
    if (
      typeof window === 'undefined' ||
      !window.isSecureContext ||
      !('Notification' in window)
    ) {
      return 'unsupported';
    }
    try {
      return await Notification.requestPermission();
    } catch {
      return Notification.permission;
    }
  }

  public async acquireWakeLock(): Promise<boolean> {
    if (
      typeof window === 'undefined' ||
      !window.isSecureContext ||
      typeof navigator === 'undefined' ||
      !('wakeLock' in navigator)
    ) {
      return false;
    }
    if (this.wakeLockSentinel) return true;
    try {
      const nav = navigator as Navigator & {
        wakeLock?: {
          request: (type: 'screen') => Promise<{
            release: () => Promise<void>;
            addEventListener?: (evt: string, cb: () => void) => void;
          }>;
        };
      };
      if (!nav.wakeLock) return false;
      const sentinel = await nav.wakeLock.request('screen');
      sentinel.addEventListener?.('release', () => {
        if (this.wakeLockSentinel === sentinel) {
          this.wakeLockSentinel = null;
        }
      });
      this.wakeLockSentinel = sentinel;
      return true;
    } catch {
      return false;
    }
  }

  public async releaseWakeLock(): Promise<void> {
    const sentinel = this.wakeLockSentinel;
    this.wakeLockSentinel = null;
    if (!sentinel) return;
    try {
      await sentinel.release();
    } catch {
      // 忽略释放异常
    }
  }
}

export const workoutAlarm = new WorkoutAlarmController();
