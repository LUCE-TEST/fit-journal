import { describe, expect, it } from 'vitest';
import type { FoodItem } from '../../types/domain';
import {
  computeRemainingAfterMeal,
  recommendMealPortion,
  type RemainingBudget,
} from './mealRecommendation';

const makeFood = (overrides: Partial<FoodItem>): FoodItem => ({
  id: 'f1',
  name: '测试食材',
  brand: '',
  category: 'staple',
  basisType: 'per_100g',
  servingSizeG: null,
  caloriesKcal: 100,
  carbsG: 0,
  proteinG: 0,
  fatG: 0,
  source: 'manual',
  rawOcrText: null,
  createdAt: '2026-12-21T00:00:00.000Z',
  ...overrides,
});

const budget: RemainingBudget = {
  caloriesKcal: 2602,
  carbsG: 280,
  proteinG: 168,
  fatG: 90,
};

describe('mealRecommendation helpers', () => {
  it('recommends staple portion from remaining carbs (e.g. raw rice 75g/100g with 280g left -> 373g)', () => {
    const rawRice = makeFood({
      name: '生大米',
      category: 'staple',
      caloriesKcal: 346,
      carbsG: 75,
      proteinG: 7.3,
      fatG: 1.2,
    });
    const rec = recommendMealPortion(rawRice, budget);
    expect(rec.drivingNutrient).toBe('carbs');
    expect(rec.recommendedValue).toBe(373);
    expect(rec.unitLabel).toBe('g');
    expect(rec.alreadyMet).toBe(false);
    expect(rec.presets.some((p) => p.value === '373')).toBe(true);
  });

  it('recommends meat_egg portion from remaining protein when protein dominates', () => {
    const chicken = makeFood({
      name: '鸡胸肉',
      category: 'meat_egg',
      caloriesKcal: 133,
      carbsG: 0,
      proteinG: 24,
      fatG: 3.5,
    });
    const rec = recommendMealPortion(chicken, {
      ...budget,
      proteinG: 120,
    });
    expect(rec.drivingNutrient).toBe('protein');
    expect(rec.recommendedValue).toBe(500);
  });

  it('recommends high-fat meat_egg portion from remaining fat when fat calories dominate', () => {
    const porkBelly = makeFood({
      name: '五花肉',
      category: 'meat_egg',
      caloriesKcal: 395,
      carbsG: 0,
      proteinG: 13,
      fatG: 37,
    });
    const rec = recommendMealPortion(porkBelly, {
      ...budget,
      fatG: 45,
    });
    expect(rec.drivingNutrient).toBe('fat');
    expect(rec.recommendedValue).toBe(122);
  });

  it('caps vegetable recommendation at a realistic 300g per day', () => {
    const broccoli = makeFood({
      name: '西兰花',
      category: 'vegetable',
      caloriesKcal: 34,
      carbsG: 4.3,
      proteinG: 4.1,
      fatG: 0.6,
    });
    const rec = recommendMealPortion(broccoli, budget);
    expect(rec.drivingNutrient).toBe('calories');
    expect(rec.recommendedValue).toBe(300);
    expect(rec.isCappedVegetable).toBe(true);
  });

  it('marks alreadyMet when remaining driver nutrient is <= 0', () => {
    const rice = makeFood({
      name: '熟白米饭',
      category: 'staple',
      caloriesKcal: 116,
      carbsG: 25.6,
    });
    const rec = recommendMealPortion(rice, {
      ...budget,
      carbsG: -10,
    });
    expect(rec.alreadyMet).toBe(true);
    expect(rec.recommendedValue).toBe(0);
    expect(rec.presets.length).toBe(4);
  });

  it('supports per_serving rounding to 1 decimal place', () => {
    const bar = makeFood({
      name: '蛋白棒',
      category: 'meat_egg',
      basisType: 'per_serving',
      servingSizeG: 50,
      caloriesKcal: 180,
      carbsG: 15,
      proteinG: 20,
      fatG: 4,
    });
    const rec = recommendMealPortion(bar, {
      ...budget,
      proteinG: 50,
    });
    expect(rec.unitLabel).toBe('份');
    expect(rec.recommendedValue).toBe(2.5);
  });

  it('computes post-meal remaining macros including negative exceeded values', () => {
    const after = computeRemainingAfterMeal(budget, {
      caloriesKcal: 832,
      carbsG: 75,
      proteinG: 14.6,
      fatG: 2.4,
    });
    expect(after).toEqual({
      caloriesKcal: 1770,
      carbsG: 205,
      proteinG: 153.4,
      fatG: 87.6,
    });

    const over = computeRemainingAfterMeal(
      { caloriesKcal: 500, carbsG: 50, proteinG: 20, fatG: 10 },
      { caloriesKcal: 700, carbsG: 60.5, proteinG: 20, fatG: 15.2 }
    );
    expect(over).toEqual({
      caloriesKcal: -200,
      carbsG: -10.5,
      proteinG: 0,
      fatG: -5.2,
    });
  });
});
