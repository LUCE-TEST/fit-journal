import { describe, expect, it } from 'vitest';
import {
  parseHeartRateMeasurementBytes,
  shouldTriggerHrZoneAlert,
} from './bleHeartRate';

describe('bleHeartRate helpers', () => {
  it('parses standard 8-bit and 16-bit 0x2A37 heart rate measurement packets', () => {
    // flags=0x00 (UINT8), bpm=128
    expect(parseHeartRateMeasurementBytes([0x00, 128])).toBe(128);
    // flags=0x06 (UINT8 + sensor contact bits), bpm=145
    expect(parseHeartRateMeasurementBytes([0x06, 145])).toBe(145);
    // flags=0x01 (UINT16 LE), bpm=162 (0xA2, 0x00)
    expect(parseHeartRateMeasurementBytes([0x01, 0xa2, 0x00])).toBe(162);
    // invalid / short / out of physiological bounds
    expect(parseHeartRateMeasurementBytes([0x00])).toBeNull();
    expect(parseHeartRateMeasurementBytes([0x01, 100])).toBeNull();
    expect(parseHeartRateMeasurementBytes([0x00, 15])).toBeNull();
    expect(parseHeartRateMeasurementBytes([0x00, 250])).toBeNull();
  });

  it('triggers alerts on low/high zone entry, respects 15s cooldown, and resets in optimal range', () => {
    // Initial drop below 110 while monitoring active -> fires immediately
    const r1 = shouldTriggerHrZoneAlert({
      bpm: 98,
      monitoringActive: true,
      lastZone: 'idle',
      lastAlertMs: 0,
      nowMs: 1000,
    });
    expect(r1).toEqual({ alert: 'low', nextZone: 'low', nextAlertMs: 1000 });

    // Still low within 15s -> muted
    const r2 = shouldTriggerHrZoneAlert({
      bpm: 102,
      monitoringActive: true,
      lastZone: r1.nextZone,
      lastAlertMs: r1.nextAlertMs,
      nowMs: 10_000,
    });
    expect(r2.alert).toBeNull();

    // Still low after 15s -> fires again
    const r3 = shouldTriggerHrZoneAlert({
      bpm: 100,
      monitoringActive: true,
      lastZone: r2.nextZone,
      lastAlertMs: r2.nextAlertMs,
      nowMs: 16_000,
    });
    expect(r3.alert).toBe('low');

    // Enters 110~150 optimal band -> resets cooldown
    const r4 = shouldTriggerHrZoneAlert({
      bpm: 132,
      monitoringActive: true,
      lastZone: r3.nextZone,
      lastAlertMs: r3.nextAlertMs,
      nowMs: 18_000,
    });
    expect(r4).toEqual({ alert: null, nextZone: 'optimal', nextAlertMs: 0 });

    // Spikes above 150 -> fires immediately
    const r5 = shouldTriggerHrZoneAlert({
      bpm: 158,
      monitoringActive: true,
      lastZone: r4.nextZone,
      lastAlertMs: r4.nextAlertMs,
      nowMs: 19_000,
    });
    expect(r5).toEqual({ alert: 'high', nextZone: 'high', nextAlertMs: 19_000 });

    // Monitoring inactive -> never vibrates
    const r6 = shouldTriggerHrZoneAlert({
      bpm: 165,
      monitoringActive: false,
      lastZone: 'optimal',
      lastAlertMs: 0,
      nowMs: 20_000,
    });
    expect(r6.alert).toBeNull();
  });
});
