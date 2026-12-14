import { describe, expect, it } from 'vitest';
import {
  TARGET_HR_MAX,
  TARGET_HR_MIN,
  classifyHeartRateZone,
  computeHeartRateStats,
} from './watchBridge';

describe('vivo WATCH GT 2 heart-rate zone & stats helpers', () => {
  it('classifies heart rate into low (<110), optimal (110~150), and high (>150)', () => {
    expect(TARGET_HR_MIN).toBe(110);
    expect(TARGET_HR_MAX).toBe(150);

    expect(classifyHeartRateZone(95).zone).toBe('low');
    expect(classifyHeartRateZone(110).zone).toBe('optimal');
    expect(classifyHeartRateZone(135).zone).toBe('optimal');
    expect(classifyHeartRateZone(150).zone).toBe('optimal');
    expect(classifyHeartRateZone(158).zone).toBe('high');
  });

  it('computes empty and populated heart-rate sample statistics accurately', () => {
    expect(computeHeartRateStats([])).toEqual({
      latestBpm: null,
      avgBpm: null,
      maxBpm: null,
      minBpm: null,
    });

    const stats = computeHeartRateStats([
      { bpm: 112, ts: 1000 },
      { bpm: 138, ts: 2000 },
      { bpm: 126, ts: 3000 },
    ]);
    expect(stats).toEqual({
      latestBpm: 126,
      avgBpm: 125,
      maxBpm: 138,
      minBpm: 112,
    });
  });
});
