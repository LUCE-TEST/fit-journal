import {
  Capacitor,
  registerPlugin,
  type PluginListenerHandle,
} from '@capacitor/core';
import { TARGET_HR_MAX, TARGET_HR_MIN } from './watchBridge';

export const HR_ALERT_COOLDOWN_MS = 15_000;

export type BleHrZoneAlert = 'low' | 'high' | null;

export interface BleDeviceInfo {
  address: string;
  name: string;
  rssi: number;
  hasHrService: boolean;
  bonded?: boolean;
}

export interface BleHrState {
  supported: boolean;
  bluetoothEnabled: boolean;
  connected: boolean;
  connecting: boolean;
  scanning: boolean;
  deviceName: string;
  deviceAddress: string;
  lastDeviceName: string;
  lastDeviceAddress: string;
}

export interface BleHrSample {
  bpm: number;
  ts: number;
  deviceName: string;
  deviceAddress: string;
}

export interface BleConnectionEvent {
  state: 'connected' | 'connecting' | 'disconnected';
  deviceName: string;
  deviceAddress: string;
  error?: string;
}

interface BleHeartRateNativePlugin {
  getState(): Promise<BleHrState>;
  startScan(): Promise<{ scanning: boolean }>;
  stopScan(): Promise<{ scanning: boolean }>;
  connect(options: {
    address: string;
    name?: string;
  }): Promise<{ started: boolean; deviceName: string; deviceAddress: string }>;
  disconnect(): Promise<{ ok: boolean }>;
  triggerHrZoneAlert(options: {
    zone: 'low' | 'high';
    bpm: number;
  }): Promise<{ ok: boolean }>;
  addListener(
    eventName: 'deviceFound',
    listenerFunc: (device: BleDeviceInfo) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'heartRate',
    listenerFunc: (sample: BleHrSample) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'connectionState',
    listenerFunc: (event: BleConnectionEvent) => void
  ): Promise<PluginListenerHandle>;
}

const BleHeartRateNative =
  registerPlugin<BleHeartRateNativePlugin>('BleHeartRate');

/**
 * 解析 Bluetooth SIG 标准 Heart Rate Measurement (0x2A37) 字节流。
 */
export function parseHeartRateMeasurementBytes(bytes: number[]): number | null {
  if (!Array.isArray(bytes) || bytes.length < 2) return null;
  const flags = bytes[0] & 0xff;
  const isUint16 = (flags & 0x01) !== 0;
  let bpm: number;
  if (isUint16) {
    if (bytes.length < 3) return null;
    bpm = (bytes[1] & 0xff) | ((bytes[2] & 0xff) << 8);
  } else {
    bpm = bytes[1] & 0xff;
  }
  if (!Number.isFinite(bpm) || bpm < 30 || bpm > 240) return null;
  return bpm;
}

/**
 * 110~150 BPM 双向心率预警防抖判定：
 * - 进入新的越界区间（low / high）时立即触发；
 * - 停留在同一越界区间时按 15 秒冷却重复提醒；
 * - 回到 110~150 BPM 区间后立即清空冷却状态。
 */
export function shouldTriggerHrZoneAlert(params: {
  bpm: number;
  monitoringActive: boolean;
  lastZone: 'low' | 'optimal' | 'high' | 'idle';
  lastAlertMs: number;
  nowMs: number;
  cooldownMs?: number;
}): {
  alert: BleHrZoneAlert;
  nextZone: 'low' | 'optimal' | 'high';
  nextAlertMs: number;
} {
  const {
    bpm,
    monitoringActive,
    lastZone,
    lastAlertMs,
    nowMs,
    cooldownMs = HR_ALERT_COOLDOWN_MS,
  } = params;

  if (bpm >= TARGET_HR_MIN && bpm <= TARGET_HR_MAX) {
    return { alert: null, nextZone: 'optimal', nextAlertMs: 0 };
  }

  const zone: 'low' | 'high' = bpm < TARGET_HR_MIN ? 'low' : 'high';
  if (!monitoringActive) {
    return { alert: null, nextZone: zone, nextAlertMs: lastAlertMs };
  }

  if (lastZone !== zone || nowMs - lastAlertMs >= cooldownMs) {
    return { alert: zone, nextZone: zone, nextAlertMs: nowMs };
  }

  return { alert: null, nextZone: zone, nextAlertMs: lastAlertMs };
}

export const bleHeartRateBridge = {
  isNativeAndroid(): boolean {
    try {
      return (
        Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
      );
    } catch {
      return false;
    }
  },

  async getState(): Promise<BleHrState> {
    if (!this.isNativeAndroid()) {
      return {
        supported: false,
        bluetoothEnabled: false,
        connected: false,
        connecting: false,
        scanning: false,
        deviceName: '',
        deviceAddress: '',
        lastDeviceName: '',
        lastDeviceAddress: '',
      };
    }
    return BleHeartRateNative.getState();
  },

  async startScan(): Promise<void> {
    if (!this.isNativeAndroid()) {
      throw new Error('蓝牙心率广播直连仅在安卓 APK 内可用');
    }
    await BleHeartRateNative.startScan();
  },

  async stopScan(): Promise<void> {
    if (!this.isNativeAndroid()) return;
    await BleHeartRateNative.stopScan();
  },

  async connect(address: string, name?: string): Promise<void> {
    if (!this.isNativeAndroid()) return;
    await BleHeartRateNative.connect({ address, name });
  },

  async disconnect(): Promise<void> {
    if (!this.isNativeAndroid()) return;
    await BleHeartRateNative.disconnect();
  },

  async triggerHrZoneAlert(zone: 'low' | 'high', bpm: number): Promise<void> {
    if (!this.isNativeAndroid()) {
      try {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(zone === 'high' ? [220, 120, 220] : [180]);
        }
      } catch {
        // 忽略
      }
      return;
    }
    await BleHeartRateNative.triggerHrZoneAlert({ zone, bpm });
  },

  subscribeDeviceFound(onDevice: (device: BleDeviceInfo) => void): () => void {
    if (!this.isNativeAndroid()) return () => undefined;
    let removed = false;
    let handle: PluginListenerHandle | null = null;
    void BleHeartRateNative.addListener('deviceFound', (d) => {
      if (!removed) onDevice(d);
    })
      .then((h) => {
        if (removed) void h.remove();
        else handle = h;
      })
      .catch(() => undefined);
    return () => {
      removed = true;
      if (handle) void handle.remove().catch(() => undefined);
    };
  },

  subscribeHeartRate(onSample: (sample: BleHrSample) => void): () => void {
    if (!this.isNativeAndroid()) return () => undefined;
    let removed = false;
    let handle: PluginListenerHandle | null = null;
    void BleHeartRateNative.addListener('heartRate', (s) => {
      if (!removed) onSample(s);
    })
      .then((h) => {
        if (removed) void h.remove();
        else handle = h;
      })
      .catch(() => undefined);
    return () => {
      removed = true;
      if (handle) void handle.remove().catch(() => undefined);
    };
  },

  subscribeConnectionState(
    onEvent: (event: BleConnectionEvent) => void
  ): () => void {
    if (!this.isNativeAndroid()) return () => undefined;
    let removed = false;
    let handle: PluginListenerHandle | null = null;
    void BleHeartRateNative.addListener('connectionState', (ev) => {
      if (!removed) onEvent(ev);
    })
      .then((h) => {
        if (removed) void h.remove();
        else handle = h;
      })
      .catch(() => undefined);
    return () => {
      removed = true;
      if (handle) void handle.remove().catch(() => undefined);
    };
  },
};
