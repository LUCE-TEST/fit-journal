import { describe, expect, it } from 'vitest';
import type { DietFormula, MealLog, UserProfile, WeightLog, WorkoutLog } from '../../types/domain';
import { getLastNDates } from '../date';
import { analyzeProgress } from './analyzer';

const baseProfile: UserProfile = {
  id: 'u1',
  currentWeightKg: 70,
  targetWeightKg: 62,
  activeFormulaId: 'f1',
  dailyStairGoalMin: 30,
  plannedFoodIds: [],
  updatedAt: '2026-12-13T00:00:00Z',
};

const baseFormulas: DietFormula[] = [
  {
    id: 'f1',
    name: '标准减脂',
    description: '',
    mode: 'multiplier',
    carbsExpr: 'weight * 2.0',
    proteinExpr: 'weight * 1.8',
    fatExpr: 'weight * 0.7',
    isPreset: true,
    createdAt: '2026-12-01T00:00:00Z',
  },
];

describe('Progress Analytics & Attribution Engine', () => {
  it('handles sparse/empty data with onboarding guidance', () => {
    const res = analyzeProgress({
      weightLogs: [],
      mealLogs: [],
      workoutLogs: [],
      formulas: baseFormulas,
      profile: baseProfile,
      rangeDays: 7,
      today: '2026-12-13',
    });
    expect(res.series).toHaveLength(7);
    expect(res.heatmap28).toHaveLength(28);
    expect(res.insights[0].id).toBe('onboarding');
  });

  it('detects healthy fat loss when diet and stair climbing are consistent', () => {
    const dates = getLastNDates(7, '2026-12-13');
    const weightLogs: WeightLog[] = dates.map((d, i) => ({
      id: `w${i}`,
      logDate: d,
      weightKg: 70 - i * 0.1, // -0.6 kg over 6 days (~ -0.7 kg/week)
      notes: '',
      createdAt: d,
    }));
    const mealLogs: MealLog[] = dates.map((d, i) => ({
      id: `m${i}`,
      logDate: d,
      mealType: 'lunch',
      foodId: null,
      foodNameSnapshot: '标准餐',
      amountG: 400,
      servings: null,
      caloriesKcal: 1480,
      carbsG: 135,
      proteinG: 125,
      fatG: 48,
      createdAt: d,
    }));
    const workoutLogs: WorkoutLog[] = dates.map((d, i) => ({
      id: `wk${i}`,
      logDate: d,
      exerciseType: 'stair_climbing',
      durationSeconds: 1800,
      startedAt: null,
      endedAt: null,
      estimatedKcal: 280,
      createdAt: d,
    }));

    const res = analyzeProgress({
      weightLogs,
      mealLogs,
      workoutLogs,
      formulas: baseFormulas,
      profile: baseProfile,
      rangeDays: 7,
      today: '2026-12-13',
    });

    expect(res.summary.currentStreak).toBe(7);
    expect(res.insights.some((i) => i.id === 'healthy-cut')).toBe(true);
    expect(res.series[6].weight7dAvg).toBe(69.7);
  });

  it('flags calorie/carb surplus, low protein, and low cardio', () => {
    const dates = getLastNDates(7, '2026-12-13');
    const weightLogs: WeightLog[] = [
      { id: 'w1', logDate: dates[0], weightKg: 70, notes: '', createdAt: dates[0] },
      { id: 'w2', logDate: dates[6], weightKg: 70.5, notes: '', createdAt: dates[6] },
    ];
    const mealLogs: MealLog[] = dates.map((d, i) => ({
      id: `m${i}`,
      logDate: d,
      mealType: 'dinner',
      foodId: null,
      foodNameSnapshot: '高碳大餐',
      amountG: 600,
      servings: null,
      caloriesKcal: 2400,
      carbsG: 310,
      proteinG: 50,
      fatG: 90,
      createdAt: d,
    }));

    const res = analyzeProgress({
      weightLogs,
      mealLogs,
      workoutLogs: [],
      formulas: baseFormulas,
      profile: baseProfile,
      rangeDays: 7,
      today: '2026-12-13',
    });

    expect(res.insights.some((i) => i.id === 'calorie-carb-surplus')).toBe(true);
    expect(res.insights.some((i) => i.id === 'low-protein')).toBe(true);
    expect(res.insights.some((i) => i.id === 'low-cardio')).toBe(true);
  });

  it('flags plateau when adherence and stair completion are high with flat weight', () => {
    const dates = getLastNDates(7, '2026-12-13');
    const weightLogs: WeightLog[] = dates.map((d, i) => ({
      id: `w${i}`,
      logDate: d,
      weightKg: 70,
      notes: '',
      createdAt: d,
    }));
    const mealLogs: MealLog[] = dates.map((d, i) => ({
      id: `m${i}`,
      logDate: d,
      mealType: 'lunch',
      foodId: null,
      foodNameSnapshot: '标准餐',
      amountG: 400,
      servings: null,
      caloriesKcal: 1450,
      carbsG: 135,
      proteinG: 120,
      fatG: 45,
      createdAt: d,
    }));
    const workoutLogs: WorkoutLog[] = dates.map((d, i) => ({
      id: `wk${i}`,
      logDate: d,
      exerciseType: 'stair_climbing',
      durationSeconds: 1860,
      startedAt: null,
      endedAt: null,
      estimatedKcal: 290,
      createdAt: d,
    }));

    const res = analyzeProgress({
      weightLogs,
      mealLogs,
      workoutLogs,
      formulas: baseFormulas,
      profile: baseProfile,
      rangeDays: 7,
      today: '2026-12-13',
    });

    expect(res.insights.some((i) => i.id === 'plateau-check')).toBe(true);
  });
});
