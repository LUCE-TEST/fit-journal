import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import {
  pushWatchTimerState,
  type WatchHeartRateSample,
  type WatchTimerSyncPayload,
} from '../../services/selfHostedClient';

export const TARGET_HR_MIN = 110;
export const TARGET_HR_MAX = 150;

export type HRZone = 'low' | 'optimal' | 'high';

export interface HRZoneAssessment {
  zone: HRZone;
  label: string;
  hint: string;
}

export interface NativeWatchStatus {
  available: boolean;
  sdkLinked: boolean;
  connected: boolean;
  watchModel: string;
  transport: 'vivo_rpc' | 'notification_bridge' | 'cloud';
}

interface VivoWatchNativePlugin {
  getStatus(): Promise<NativeWatchStatus>;
  initialize(options: { encryStr?: string }): Promise<{ ok: boolean; sdkLinked: boolean }>;
  syncTimer(payload: WatchTimerSyncPayload): Promise<{ ok: boolean; transport: string }>;
  stopTimerNotification(): Promise<{ ok: boolean }>;
  addListener(
    eventName: 'heartRateUpdate',
    listenerFunc: (sample: WatchHeartRateSample) => void
  ): Promise<PluginListenerHandle>;
}

const VivoWatch = registerPlugin<VivoWatchNativePlugin>('VivoWatch');

export function classifyHeartRateZone(bpm: number): HRZoneAssessment {
  if (bpm < TARGET_HR_MIN) {
    return {
      zone: 'low',
      label: '热身偏低',
      hint: '可适当加快上楼节奏，让心率进入 110~150 BPM 燃脂区间',
    };
  }
  if (bpm <= TARGET_HR_MAX) {
    return {
      zone: 'optimal',
      label: '黄金燃脂区间',
      hint: '心率状态极佳！保持微喘但可说出短句的匀速节奏',
    };
  }
  return {
    zone: 'high',
    label: '心率偏高·请减速',
    hint: '已超过 150 BPM，建议放慢脚步或原地深呼吸调整，避免心肺过载',
  };
}

export function computeHeartRateStats(samples: WatchHeartRateSample[]): {
  latestBpm: number | null;
  avgBpm: number | null;
  maxBpm: number | null;
  minBpm: number | null;
} {
  const valid = samples.filter(
    (s) => Number.isFinite(s.bpm) && s.bpm >= 30 && s.bpm <= 240
  );
  if (valid.length === 0) {
    return { latestBpm: null, avgBpm: null, maxBpm: null, minBpm: null };
  }
  const bpms = valid.map((s) => Math.round(s.bpm));
  const sum = bpms.reduce((acc, v) => acc + v, 0);
  return {
    latestBpm: bpms[bpms.length - 1],
    avgBpm: Math.round(sum / bpms.length),
    maxBpm: Math.max(...bpms),
    minBpm: Math.min(...bpms),
  };
}

export const vivoWatchBridge = {
  isNativeAndroid(): boolean {
    try {
      return (
        Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
      );
    } catch {
      return false;
    }
  },

  async getNativeStatus(): Promise<NativeWatchStatus> {
    if (!this.isNativeAndroid()) {
      return {
        available: false,
        sdkLinked: false,
        connected: false,
        watchModel: 'vivo WATCH GT 2',
        transport: 'cloud',
      };
    }
    try {
      return await VivoWatch.getStatus();
    } catch {
      return {
        available: false,
        sdkLinked: false,
        connected: false,
        watchModel: 'vivo WATCH GT 2',
        transport: 'cloud',
      };
    }
  },

  async initializeNativeSdk(encryStr = ''): Promise<boolean> {
    if (!this.isNativeAndroid()) return false;
    try {
      const res = await VivoWatch.initialize({ encryStr });
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  },

  async syncTimerToWatch(
    payload: WatchTimerSyncPayload,
    isSelfHostedLoggedIn: boolean
  ): Promise<void> {
    const tasks: Promise<unknown>[] = [];

    if (this.isNativeAndroid()) {
      tasks.push(
        VivoWatch.syncTimer(payload).catch(() => undefined)
      );
    }

    if (isSelfHostedLoggedIn) {
      tasks.push(pushWatchTimerState(payload).catch(() => undefined));
    }

    await Promise.all(tasks);
  },

  async stopNativeTimerNotification(): Promise<void> {
    if (!this.isNativeAndroid()) return;
    try {
      await VivoWatch.stopTimerNotification();
    } catch {
      // 忽略通知取消异常
    }
  },

  subscribeNativeHeartRate(
    onSample: (sample: WatchHeartRateSample) => void
  ): () => void {
    if (!this.isNativeAndroid()) return () => undefined;

    let removed = false;
    let handle: PluginListenerHandle | null = null;

    void VivoWatch.addListener('heartRateUpdate', (sample) => {
      if (!removed && sample && Number.isFinite(sample.bpm)) {
        onSample({
          bpm: Math.round(sample.bpm),
          ts: Number.isFinite(sample.ts) ? sample.ts : Date.now(),
        });
      }
    })
      .then((h) => {
        if (removed) {
          void h.remove();
        } else {
          handle = h;
        }
      })
      .catch(() => undefined);

    return () => {
      removed = true;
      if (handle) {
        void handle.remove().catch(() => undefined);
      }
    };
  },
};
