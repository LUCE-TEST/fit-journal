import { Capacitor, registerPlugin } from '@capacitor/core';

interface WaterReminderNativePlugin {
  syncSchedule(options: {
    enabled: boolean;
    times: string[];
    cupMl: number;
  }): Promise<{ ok: boolean; count: number }>;
  testNotification(options: { cupMl: number }): Promise<{ ok: boolean }>;
  cancelAll(): Promise<{ ok: boolean }>;
}

const WaterReminder = registerPlugin<WaterReminderNativePlugin>('WaterReminder');

export const waterReminderBridge = {
  isNativeAndroid(): boolean {
    try {
      return (
        Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
      );
    } catch {
      return false;
    }
  },

  async syncNativeSchedule(options: {
    enabled: boolean;
    times: string[];
    cupMl: number;
  }): Promise<boolean> {
    if (!this.isNativeAndroid()) return false;
    try {
      const res = await WaterReminder.syncSchedule(options);
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  },

  async sendNativeTestPush(cupMl: number): Promise<boolean> {
    if (!this.isNativeAndroid()) return false;
    try {
      const res = await WaterReminder.testNotification({ cupMl });
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  },
};
