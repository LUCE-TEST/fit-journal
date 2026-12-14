import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RICE_WATER_RATIO,
  calculateSteamedRice,
  isRawRiceFood,
} from './riceFormula';

describe('riceFormula (蒸米饭公式，仅生米有效)', () => {
  it('matches raw rice items only and excludes cooked rice & other foods', () => {
    expect(isRawRiceFood({ name: '生大米（粳米）' })).toBe(true);
    expect(isRawRiceFood({ name: '生大米' })).toBe(true);
    expect(isRawRiceFood({ name: '糙米（生）' })).toBe(true);
    expect(isRawRiceFood({ name: '黑米（生）' })).toBe(true);

    expect(isRawRiceFood({ name: '熟白米饭' })).toBe(false);
    expect(isRawRiceFood({ name: '熟糙米饭' })).toBe(false);
    expect(isRawRiceFood({ name: '碱水挂面' })).toBe(false);
    expect(isRawRiceFood({ name: '即食纯燕麦片' })).toBe(false);
    expect(isRawRiceFood({ name: '土豆（马铃薯）' })).toBe(false);
    expect(isRawRiceFood({ name: '红薯（鲜红心）' })).toBe(false);
    expect(isRawRiceFood({ name: '鸡胸肉（生）' })).toBe(false);
  });

  it('calculates 100g raw rice * 1.5 = 150g water & 150g cooked weight', () => {
    expect(DEFAULT_RICE_WATER_RATIO).toBe(1.5);
    expect(calculateSteamedRice(100, 1.5)).toEqual({
      rawRiceG: 100,
      waterG: 150,
      cookedRiceG: 150,
      ratio: 1.5,
    });
    expect(calculateSteamedRice(200, 1.8)).toEqual({
      rawRiceG: 200,
      waterG: 360,
      cookedRiceG: 360,
      ratio: 1.8,
    });
  });
});
