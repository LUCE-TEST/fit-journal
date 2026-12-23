import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_RADIO_STATION_ID,
  PRESET_RADIO_STATIONS,
} from '../../data/radioStations';
import {
  WorkoutRadioController,
  WORKOUT_RADIO_PREFS_KEY,
  getAdjacentStation,
  loadRadioPrefs,
  mergeStationCatalog,
  saveRadioPrefs,
  toggleFavoriteStationId,
} from './radioPlayer';

describe('PRESET_RADIO_STATIONS integrity', () => {
  it('contains 9 verified direct HTTP MP3/AAC stations with zero .m3u8 streams', () => {
    expect(PRESET_RADIO_STATIONS).toHaveLength(9);
    const ids = new Set<string>();
    const urls = new Set<string>();

    for (const st of PRESET_RADIO_STATIONS) {
      expect(ids.has(st.id)).toBe(false);
      expect(urls.has(st.streamUrl)).toBe(false);
      ids.add(st.id);
      urls.add(st.streamUrl);
      expect(st.streamUrl).toMatch(/^https?:\/\//i);
      expect(st.streamUrl).not.toMatch(/\.m3u8(\?|$)/i);
      expect(st.codec).toMatch(/mp3|aac/i);
    }

    expect(ids.has(DEFAULT_RADIO_STATION_ID)).toBe(true);
  });
});

describe('radioPlayer helpers', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('merges and deduplicates stations, navigates adjacently with wraparound, and toggles favorites', () => {
    const dupPreset = { ...PRESET_RADIO_STATIONS[0], id: 'dup-id' };
    const extra = {
      id: 'rb-extra-1',
      name: 'Extra Station',
      subtitle: 'test',
      category: 'workout' as const,
      categoryLabel: '燃脂动感',
      streamUrl: 'https://example.com/extra.mp3',
      codec: 'MP3',
      tags: ['workout'],
      isPreset: false,
    };

    const merged = mergeStationCatalog(PRESET_RADIO_STATIONS, [dupPreset, extra]);
    expect(merged).toHaveLength(PRESET_RADIO_STATIONS.length + 1);
    expect(merged.some((s) => s.id === 'rb-extra-1')).toBe(true);

    const prevFromFirst = getAdjacentStation(
      PRESET_RADIO_STATIONS,
      PRESET_RADIO_STATIONS[0].id,
      -1
    );
    expect(prevFromFirst?.id).toBe(
      PRESET_RADIO_STATIONS[PRESET_RADIO_STATIONS.length - 1].id
    );

    const nextFromLast = getAdjacentStation(
      PRESET_RADIO_STATIONS,
      PRESET_RADIO_STATIONS[PRESET_RADIO_STATIONS.length - 1].id,
      1
    );
    expect(nextFromLast?.id).toBe(PRESET_RADIO_STATIONS[0].id);

    expect(toggleFavoriteStationId([], 'cn-huaiji-music')).toEqual([
      'cn-huaiji-music',
    ]);
    expect(toggleFavoriteStationId(['cn-huaiji-music'], 'cn-huaiji-music')).toEqual(
      []
    );
  });

  it('persists and loads radio preferences safely', () => {
    const prefs = {
      selectedStationId: 'workout-dance-wave',
      autoLinkTimer: false,
      volume: 0.45,
      muted: true,
      favoriteStationIds: ['workout-dance-wave'],
      savedStations: [],
    };
    saveRadioPrefs(prefs);
    expect(localStorage.getItem(WORKOUT_RADIO_PREFS_KEY)).toBeTruthy();
    expect(loadRadioPrefs()).toEqual(prefs);
  });
});

describe('WorkoutRadioController', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('handles play, pause, duckTemporarily, and Media Session prev/next callbacks', async () => {
    vi.useFakeTimers();

    const listeners = new Map<string, Array<() => void>>();
    const mockAudio = {
      src: '',
      preload: '',
      volume: 1,
      muted: false,
      setAttribute: vi.fn(),
      load: vi.fn(),
      play: vi.fn(() => Promise.resolve()),
      pause: vi.fn(),
      addEventListener: vi.fn((event: string, cb: () => void) => {
        const list = listeners.get(event) ?? [];
        list.push(cb);
        listeners.set(event, list);
      }),
    };

    const actionHandlers = new Map<string, () => void>();
    const mockMediaSession = {
      metadata: null as unknown,
      playbackState: 'none',
      setActionHandler: vi.fn((action: string, handler: () => void) => {
        actionHandlers.set(action, handler);
      }),
    };

    vi.stubGlobal('Audio', vi.fn(() => mockAudio));
    vi.stubGlobal(
      'MediaMetadata',
      class {
        constructor(public init: Record<string, unknown>) {}
      }
    );
    vi.stubGlobal('navigator', { mediaSession: mockMediaSession });

    const onPrev = vi.fn();
    const onNext = vi.fn();

    const controller = new WorkoutRadioController();
    controller.setPlaylistCallbacks({ onPrev, onNext });
    controller.setVolume(0.8);

    const station = PRESET_RADIO_STATIONS[0];
    controller.play(station);
    await Promise.resolve();

    expect(mockAudio.src).toBe(station.streamUrl);
    expect(mockAudio.play).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot().status).toBe('playing');
    expect(mockMediaSession.playbackState).toBe('playing');
    expect(mockMediaSession.metadata).toBeTruthy();

    actionHandlers.get('previoustrack')?.();
    actionHandlers.get('nexttrack')?.();
    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);

    controller.duckTemporarily(3000, 0.2);
    expect(mockAudio.volume).toBeCloseTo(0.16, 4);
    vi.advanceTimersByTime(3000);
    expect(mockAudio.volume).toBeCloseTo(0.8, 4);

    controller.pause();
    expect(mockAudio.pause).toHaveBeenCalled();
    expect(controller.getSnapshot().status).toBe('paused');
    expect(mockMediaSession.playbackState).toBe('paused');
  });
});
