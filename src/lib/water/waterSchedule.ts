import type { WaterLog } from '../../types/domain';
import { shiftDate } from '../date';

export const DEFAULT_WATER_GOAL_ML = 2500;
export const DEFAULT_WATER_COUNT = 8;
export const DEFAULT_WATER_START_TIME = '08:00';
export const DEFAULT_WATER_END_TIME = '21:30';

export function parseTimeToMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return 8 * 60;
  const h = Math.max(0, Math.min(23, Number(m[1])));
  const min = Math.max(0, Math.min(59, Number(m[2])));
  return h * 60 + min;
}

export function formatMinutesToTime(totalMin: number): string {
  const safe = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMin)));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function generateWaterReminderTimes(
  count: number,
  startTime: string = DEFAULT_WATER_START_TIME,
  endTime: string = DEFAULT_WATER_END_TIME
): string[] {
  const safeCount = Math.max(1, Math.min(24, Math.round(count || DEFAULT_WATER_COUNT)));
  const startMin = parseTimeToMinutes(startTime);
  const rawEndMin = parseTimeToMinutes(endTime);
  const endMin = rawEndMin >= startMin ? rawEndMin : startMin + 60;

  if (safeCount === 1) {
    return [formatMinutesToTime(startMin)];
  }

  const span = Math.max(safeCount - 1, endMin - startMin);
  const result = new Set<string>();
  for (let i = 0; i < safeCount; i++) {
    const t = startMin + Math.round((span * i) / (safeCount - 1));
    result.add(formatMinutesToTime(t));
  }
  return Array.from(result).sort();
}

export function getNextWaterReminder(
  times: string[],
  now: Date = new Date()
): { time: string; inMinutes: number; isTomorrow: boolean } | null {
  const valid = times
    .filter((t) => /^\d{1,2}:\d{2}$/.test(t.trim()))
    .map((t) => formatMinutesToTime(parseTimeToMinutes(t)))
    .sort();
  if (valid.length === 0) return null;

  const nowMin = now.getHours() * 60 + now.getMinutes();
  for (const t of valid) {
    const slotMin = parseTimeToMinutes(t);
    if (slotMin > nowMin) {
      return { time: t, inMinutes: slotMin - nowMin, isTomorrow: false };
    }
  }
  const firstTomorrowMin = parseTimeToMinutes(valid[0]);
  return {
    time: valid[0],
    inMinutes: 24 * 60 - nowMin + firstTomorrowMin,
    isTomorrow: true,
  };
}

export interface WaterDailyStat {
  date: string;
  label: string;
  totalMl: number;
  count: number;
  met: boolean;
}

export function computeWaterPeriodStats(
  logs: WaterLog[],
  goalMl: number,
  days: number,
  todayDate: string
): {
  series: WaterDailyStat[];
  avgMl: number;
  metDays: number;
  totalCount: number;
} {
  const safeGoal = Math.max(200, goalMl || DEFAULT_WATER_GOAL_ML);
  const byDate = new Map<string, { totalMl: number; count: number }>();

  for (const log of logs) {
    const prev = byDate.get(log.logDate) ?? { totalMl: 0, count: 0 };
    byDate.set(log.logDate, {
      totalMl: prev.totalMl + Math.max(0, Math.round(log.amountMl)),
      count: prev.count + 1,
    });
  }

  const series: WaterDailyStat[] = [];
  for (let offset = -(days - 1); offset <= 0; offset++) {
    const d = shiftDate(todayDate, offset);
    const entry = byDate.get(d) ?? { totalMl: 0, count: 0 };
    series.push({
      date: d,
      label: d.slice(5),
      totalMl: entry.totalMl,
      count: entry.count,
      met: entry.totalMl >= safeGoal,
    });
  }

  const totalMlAll = series.reduce((s, x) => s + x.totalMl, 0);
  const metDays = series.filter((x) => x.met).length;
  const totalCount = series.reduce((s, x) => s + x.count, 0);

  return {
    series,
    avgMl: Math.round(totalMlAll / Math.max(1, series.length)),
    metDays,
    totalCount,
  };
}

/**
 * 计算下一次快捷喝水的推荐水量：
 * - 若今日剩余量大于 0 且小于/接近单杯均量（或已是最后 1 杯），直接推荐剩余实际量，避免「8/8 次却仍差 20 mL」
 */
export function getNextCupMl(
  goalMl: number,
  cupCount: number,
  todayTotalMl: number,
  todayCount: number
): { nextMl: number; isFinalRemainder: boolean; avgCupMl: number } {
  const safeGoal = Math.max(200, Math.round(goalMl || DEFAULT_WATER_GOAL_ML));
  const safeCount = Math.max(1, Math.min(24, Math.round(cupCount || DEFAULT_WATER_COUNT)));
  const avgCupMl = Math.max(50, Math.round(safeGoal / safeCount / 10) * 10);
  const remaining = Math.max(0, safeGoal - Math.round(todayTotalMl));
  if (remaining === 0) {
    return { nextMl: avgCupMl, isFinalRemainder: false, avgCupMl };
  }
  const isLastCupSlot = todayCount >= safeCount - 1;
  if (remaining < avgCupMl || (isLastCupSlot && remaining <= avgCupMl * 1.6)) {
    return { nextMl: remaining, isFinalRemainder: true, avgCupMl };
  }
  return { nextMl: avgCupMl, isFinalRemainder: false, avgCupMl };
}
