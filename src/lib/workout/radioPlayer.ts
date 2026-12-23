import {
  DEFAULT_RADIO_STATION_ID,
  PRESET_RADIO_STATIONS,
  type RadioStation,
} from '../../data/radioStations';

export type RadioPlaybackStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'error';

export interface WorkoutRadioPrefs {
  selectedStationId: string;
  autoLinkTimer: boolean;
  volume: number;
  muted: boolean;
  favoriteStationIds: string[];
  savedStations: RadioStation[];
}

export interface RadioPlayerSnapshot {
  status: RadioPlaybackStatus;
  station: RadioStation | null;
  volume: number;
  muted: boolean;
  error: string | null;
}

export const WORKOUT_RADIO_PREFS_KEY = 'fitjournal_workout_radio_prefs_v1';

export const DEFAULT_RADIO_PREFS: WorkoutRadioPrefs = {
  selectedStationId: DEFAULT_RADIO_STATION_ID,
  autoLinkTimer: true,
  volume: 0.75,
  muted: false,
  favoriteStationIds: [],
  savedStations: [],
};

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_RADIO_PREFS.volume;
  return Math.max(0, Math.min(1, value));
}

function normalizeUrlKey(url: string): string {
  return String(url || '').trim().toLowerCase().replace(/\/+$/, '');
}

export function loadRadioPrefs(): WorkoutRadioPrefs {
  try {
    if (typeof localStorage === 'undefined') {
      return {
        ...DEFAULT_RADIO_PREFS,
        favoriteStationIds: [],
        savedStations: [],
      };
    }
    const raw = localStorage.getItem(WORKOUT_RADIO_PREFS_KEY);
    if (!raw) {
      return {
        ...DEFAULT_RADIO_PREFS,
        favoriteStationIds: [],
        savedStations: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<WorkoutRadioPrefs>;
    const savedStations = Array.isArray(parsed.savedStations)
      ? parsed.savedStations.filter(
          (s): s is RadioStation =>
            Boolean(s && typeof s.id === 'string' && typeof s.streamUrl === 'string')
        )
      : [];
    const favoriteStationIds = Array.isArray(parsed.favoriteStationIds)
      ? Array.from(
          new Set(
            parsed.favoriteStationIds.filter((id): id is string => typeof id === 'string')
          )
        )
      : [];
    return {
      selectedStationId:
        typeof parsed.selectedStationId === 'string' && parsed.selectedStationId
          ? parsed.selectedStationId
          : DEFAULT_RADIO_STATION_ID,
      autoLinkTimer:
        typeof parsed.autoLinkTimer === 'boolean'
          ? parsed.autoLinkTimer
          : DEFAULT_RADIO_PREFS.autoLinkTimer,
      volume: clampVolume(Number(parsed.volume ?? DEFAULT_RADIO_PREFS.volume)),
      muted: Boolean(parsed.muted),
      favoriteStationIds,
      savedStations,
    };
  } catch {
    return {
      ...DEFAULT_RADIO_PREFS,
      favoriteStationIds: [],
      savedStations: [],
    };
  }
}

export function saveRadioPrefs(prefs: WorkoutRadioPrefs): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(WORKOUT_RADIO_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // 忽略本地存储写入限制
  }
}

export function mergeStationCatalog(
  presets: RadioStation[] = PRESET_RADIO_STATIONS,
  saved: RadioStation[] = [],
  discovered: RadioStation[] = []
): RadioStation[] {
  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();
  const merged: RadioStation[] = [];

  for (const list of [presets, saved, discovered]) {
    for (const item of list) {
      if (!item || !item.id || !item.streamUrl) continue;
      const urlKey = normalizeUrlKey(item.streamUrl);
      if (seenIds.has(item.id) || seenUrls.has(urlKey)) continue;
      seenIds.add(item.id);
      seenUrls.add(urlKey);
      merged.push(item);
    }
  }
  return merged;
}

export function getAdjacentStation(
  list: RadioStation[],
  currentId: string,
  delta: 1 | -1
): RadioStation | null {
  if (!Array.isArray(list) || list.length === 0) return null;
  const idx = list.findIndex((item) => item.id === currentId);
  if (idx < 0) return delta === 1 ? list[0] : list[list.length - 1];
  const nextIdx = (idx + delta + list.length) % list.length;
  return list[nextIdx] ?? null;
}

export function toggleFavoriteStationId(
  ids: string[],
  stationId: string
): string[] {
  if (!stationId) return ids;
  if (ids.includes(stationId)) {
    return ids.filter((id) => id !== stationId);
  }
  return [...ids, stationId];
}

export interface PlaylistCallbacks {
  onPrev?: () => void;
  onNext?: () => void;
}

type SnapshotListener = (snapshot: RadioPlayerSnapshot) => void;

const STALL_TIMEOUT_MS = 11_000;

export class WorkoutRadioController {
  private audioEl: HTMLAudioElement | null = null;
  private status: RadioPlaybackStatus = 'idle';
  private station: RadioStation | null = null;
  private volume = DEFAULT_RADIO_PREFS.volume;
  private muted = DEFAULT_RADIO_PREFS.muted;
  private duckFactor = 1;
  private error: string | null = null;
  private currentUrl = '';
  private stallTimerId: ReturnType<typeof setTimeout> | null = null;
  private duckTimerId: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<SnapshotListener>();
  private playlistCallbacks: PlaylistCallbacks = {};
  private mediaSessionBound = false;

  public getSnapshot(): RadioPlayerSnapshot {
    return {
      status: this.status,
      station: this.station,
      volume: this.volume,
      muted: this.muted,
      error: this.error,
    };
  }

  public subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setPlaylistCallbacks(callbacks: PlaylistCallbacks): void {
    this.playlistCallbacks = callbacks;
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private clearStallTimer(): void {
    if (this.stallTimerId !== null) {
      clearTimeout(this.stallTimerId);
      this.stallTimerId = null;
    }
  }

  private startStallTimer(): void {
    this.clearStallTimer();
    this.stallTimerId = setTimeout(() => {
      if (this.status === 'loading') {
        this.status = 'error';
        this.error = '当前电台缓冲超时，可点击「换下一台」切换其他频道';
        this.updateMediaSessionState('paused');
        this.emit();
      }
    }, STALL_TIMEOUT_MS);
  }

  private applyEffectiveVolume(): void {
    if (!this.audioEl) return;
    this.audioEl.muted = this.muted;
    this.audioEl.volume = clampVolume(this.volume * this.duckFactor);
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (this.audioEl) return this.audioEl;

    const el = new Audio();
    el.preload = 'none';
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');

    el.addEventListener('playing', () => {
      this.clearStallTimer();
      this.status = 'playing';
      this.error = null;
      this.updateMediaSessionState('playing');
      this.emit();
    });

    el.addEventListener('canplay', () => {
      if (this.status === 'loading') {
        this.clearStallTimer();
      }
    });

    el.addEventListener('waiting', () => {
      if (this.status === 'playing') {
        this.status = 'loading';
        this.startStallTimer();
        this.emit();
      }
    });

    el.addEventListener('pause', () => {
      this.clearStallTimer();
      if (this.status !== 'idle' && this.status !== 'error') {
        this.status = 'paused';
        this.updateMediaSessionState('paused');
        this.emit();
      }
    });

    el.addEventListener('error', () => {
      this.clearStallTimer();
      if (!this.currentUrl) return;
      this.status = 'error';
      this.error = '该电台暂时无法连接，请点击「换下一台」重试';
      this.updateMediaSessionState('paused');
      this.emit();
    });

    this.audioEl = el;
    this.applyEffectiveVolume();
    return el;
  }

  private getMediaSession(): MediaSession | null {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return null;
    }
    return navigator.mediaSession ?? null;
  }

  private updateMediaSessionMetadata(station: RadioStation): void {
    const ms = this.getMediaSession();
    if (!ms) return;
    try {
      const MediaMetaCtor =
        typeof MediaMetadata !== 'undefined' ? MediaMetadata : null;
      if (MediaMetaCtor) {
        ms.metadata = new MediaMetaCtor({
          title: station.name,
          artist: `${station.categoryLabel} · 轻步健身电台`,
          album: '爬楼梯运动伴奏',
          artwork: [
            {
              src: '/pwa-192.png',
              sizes: '192x192',
              type: 'image/png',
            },
          ],
        });
      }
    } catch {
      // 忽略部分旧版 WebView MediaMetadata 构造异常
    }
  }

  private updateMediaSessionState(state: MediaSessionPlaybackState): void {
    const ms = this.getMediaSession();
    if (!ms) return;
    try {
      ms.playbackState = state;
    } catch {
      // 忽略不支持 playbackState 的环境
    }
  }

  private bindMediaSessionHandlers(): void {
    if (this.mediaSessionBound) return;
    const ms = this.getMediaSession();
    if (!ms || typeof ms.setActionHandler !== 'function') return;

    const safeSet = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler
    ) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // 部分浏览器不支持特定 action
      }
    };

    safeSet('play', () => {
      if (this.station) this.play(this.station);
    });
    safeSet('pause', () => {
      this.pause();
    });
    safeSet('stop', () => {
      this.stop();
    });
    safeSet('previoustrack', () => {
      this.playlistCallbacks.onPrev?.();
    });
    safeSet('nexttrack', () => {
      this.playlistCallbacks.onNext?.();
    });

    this.mediaSessionBound = true;
  }

  public play(station: RadioStation): void {
    this.station = station;
    this.error = null;
    this.status = 'loading';
    this.bindMediaSessionHandlers();
    this.updateMediaSessionMetadata(station);
    this.updateMediaSessionState('playing');
    this.emit();

    const el = this.ensureAudioElement();
    if (!el) {
      this.status = 'error';
      this.error = '当前环境不支持音频播放';
      this.emit();
      return;
    }

    const nextUrl = station.streamUrl.trim();
    if (this.currentUrl !== nextUrl) {
      this.currentUrl = nextUrl;
      el.src = nextUrl;
      if (typeof el.load === 'function') {
        el.load();
      }
    }

    this.applyEffectiveVolume();
    this.startStallTimer();

    try {
      // 必须在用户点击调用栈内同步触发 play()，以兼容 iOS / 安卓 / 鸿蒙自动播放策略
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        void playPromise
          .then(() => {
            if (this.station?.streamUrl.trim() !== nextUrl) return;
            this.clearStallTimer();
            this.status = 'playing';
            this.error = null;
            this.updateMediaSessionState('playing');
            this.emit();
          })
          .catch((err: unknown) => {
            if (this.station?.streamUrl.trim() !== nextUrl) return;
            this.clearStallTimer();
            const msg = err instanceof Error ? err.message : '';
            this.status = 'error';
            this.error = /NotAllowedError|interact|autoplay/i.test(msg)
              ? '请点击「播放」按钮手动开启音频（受系统自动播放限制）'
              : '该电台暂时无法播放，请点击「换下一台」尝试其他频道';
            this.updateMediaSessionState('paused');
            this.emit();
          });
      } else {
        this.clearStallTimer();
        this.status = 'playing';
        this.error = null;
        this.emit();
      }
    } catch {
      this.clearStallTimer();
      this.status = 'error';
      this.error = '播放启动失败，请重试或切换其他电台';
      this.updateMediaSessionState('paused');
      this.emit();
    }
  }

  public pause(): void {
    this.clearStallTimer();
    if (this.audioEl) {
      try {
        this.audioEl.pause();
      } catch {
        // 忽略 pause 异常
      }
    }
    if (this.status === 'loading' || this.status === 'playing') {
      this.status = 'paused';
      this.updateMediaSessionState('paused');
      this.emit();
    }
  }

  public stop(): void {
    this.clearStallTimer();
    if (this.duckTimerId !== null) {
      clearTimeout(this.duckTimerId);
      this.duckTimerId = null;
    }
    this.duckFactor = 1;
    if (this.audioEl) {
      try {
        this.audioEl.pause();
      } catch {
        // 忽略 pause 异常
      }
    }
    this.status = 'idle';
    this.error = null;
    this.updateMediaSessionState('none');
    this.emit();
  }

  public setVolume(value: number): void {
    this.volume = clampVolume(value);
    if (this.volume > 0 && this.muted) {
      this.muted = false;
    }
    this.applyEffectiveVolume();
    this.emit();
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.applyEffectiveVolume();
    this.emit();
  }

  public duckTemporarily(durationMs = 3500, duckFactor = 0.18): void {
    if (this.duckTimerId !== null) {
      clearTimeout(this.duckTimerId);
      this.duckTimerId = null;
    }
    this.duckFactor = Math.max(0.05, Math.min(1, duckFactor));
    this.applyEffectiveVolume();
    this.duckTimerId = setTimeout(() => {
      this.duckTimerId = null;
      this.duckFactor = 1;
      this.applyEffectiveVolume();
    }, durationMs);
  }
}

export const workoutRadio = new WorkoutRadioController();
