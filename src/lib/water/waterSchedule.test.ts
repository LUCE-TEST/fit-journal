import { describe, expect, it } from 'vitest';
import type { WaterLog } from '../../types/domain';
import {
  computeNextWaterCupMl,
  computeWaterPeriodStats,
  generateWaterReminderTimes,
  getNextWaterReminder,
} from './waterSchedule';

describe('waterSchedule helpers', () => {
  it('generates evenly spaced ascending reminder times', () => {
    const times = generateWaterReminderTimes(8, '08:00', '22:00');
    expect(times).toHaveLength(8);
    expect(times[0]).toBe('08:00');
    expect(times[times.length - 1]).toBe('22:00');
    for (let i = 1; i < times.length; i++) {
      expect(times[i] > times[i - 1]).toBe(true);
    }
  });

  it('finds next upcoming reminder or wraps to tomorrow', () => {
    const times = ['08:00', '12:00', '18:00'];
    const morning = getNextWaterReminder(times, new Date(2026, 11, 14, 10, 15));
    expect(morning).toEqual({ time: '12:00', inMinutes: 105, isTomorrow: false });

    const lateNight = getNextWaterReminder(times, new Date(2026, 11, 14, 23, 0));
    expect(lateNight).toEqual({ time: '08:00', inMinutes: 540, isTomorrow: true });
  });

  it('computes 7-day hydration totals, average, and goal-met days', () => {
    const logs: WaterLog[] = [
      {
        id: '1',
        logDate: '2026-12-14',
        amountMl: 1500,
        note: '',
        createdAt: '2026-12-14T08:00:00Z',
      },
      {
        id: '2',
        logDate: '2026-12-14',
        amountMl: 1000,
        note: '',
        createdAt: '2026-12-14T12:00:00Z',
      },
      {
        id: '3',
        logDate: '2026-12-13',
        amountMl: 1200,
        note: '',
        createdAt: '2026-12-13T10:00:00Z',
      },
    ];

    const stats = computeWaterPeriodStats(logs, 2500, 7, '2026-12-14');
    expect(stats.series).toHaveLength(7);
    expect(stats.series[6].totalMl).toBe(2500);
    expect(stats.series[6].met).toBe(true);
    expect(stats.metDays).toBe(1);
    expect(stats.totalCount).toBe(3);
    expect(stats.avgMl).toBe(Math.round(3700 / 7));
  });

  it('adjusts the final cup to match actual remaining water goal', () => {
    // 2500 mL / 8 次 -> 常规每杯 310 mL；前 7 次喝 2170 mL，第 8 杯应提示剩余 330 mL
    expect(
      computeNextWaterCupMl({
        goalMl: 2500,
        count: 8,
        todayTotalMl: 0,
        todayCount: 0,
      })
    ).toBe(310);

    expect(
      computeNextWaterCupMl({
        goalMl: 2500,
        count: 8,
        todayTotalMl: 2170,
        todayCount: 7,
      })
    ).toBe(330);

    // 若当天已喝 2350 mL，还差 150 mL（小于常规杯量），直接提示 150 mL
    expect(
      computeNextWaterCupMl({
        goalMl: 2500,
        count: 8,
        todayTotalMl: 2350,
        todayCount: 5,
      })
    ).toBe(150);
  });
});
