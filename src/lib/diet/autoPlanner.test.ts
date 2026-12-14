import { describe, expect, it } from 'vitest';
import { createStarterFoods } from '../../services/seedData';
import type { FoodItem, MacroTargets } from '../../types/domain';
import {
  calculatePriorityMealPlan,
  selectSmartDailyFoods,
} from './autoPlanner';

const foods = createStarterFoods();
const byId = (id: string) => {
  const item = foods.find((f) => f.id === id);
  if (!item) throw new Error(`Missing seed food ${id}`);
  return item;
};

const targets65Kg: MacroTargets = {
  carbsG: 130,
  proteinG: 117,
  fatG: 46,
  caloriesKcal: 1402,
};

describe('Sequential Category Diet Planner (主食类 -> 肉蛋类 -> 蔬菜类)', () => {
  it('computes exact staple grams from carb target (275g carbs / 75g per 100g dry rice = 366.7g)', () => {
    const dryRice: FoodItem = {
      id: 'dry-rice',
      name: '生大米',
      brand: '测试',
      category: 'staple',
      basisType: 'per_100g',
      servingSizeG: 100,
      caloriesKcal: 346,
      carbsG: 75,
      proteinG: 7.4,
      fatG: 0.8,
      source: 'manual',
      rawOcrText: null,
      createdAt: '2026-12-14T00:00:00Z',
    };

    const plan = calculatePriorityMealPlan(
      [dryRice, byId('food-chicken-breast'), byId('food-broccoli')],
      { carbsG: 275, proteinG: 165, fatG: 88, caloriesKcal: 2552 }
    );

    const stapleAlloc = plan.steps[0].allocations[0];
    expect(stapleAlloc.food.name).toBe('生大米');
    expect(stapleAlloc.amountG).toBe(366.7);
    expect(Math.abs(stapleAlloc.carbsG - 275)).toBeLessThanOrEqual(0.2);

    // Step 2 (肉蛋类) fills remaining protein after deducting dryRice protein (~27.1g)
    expect(plan.steps[1].category).toBe('meat_egg');
    expect(plan.steps[1].allocations[0].amountG).toBeGreaterThan(500);

    // Step 3 (蔬菜类) fills vegetable volume
    expect(plan.steps[2].category).toBe('vegetable');
    expect(plan.steps[2].allocations[0].amountG).toBeGreaterThanOrEqual(200);
  });

  it('fills all 3 categories in strict order: staple -> meat_egg (protein+fat) -> vegetable', () => {
    const plan = calculatePriorityMealPlan(
      [
        byId('food-steamed-rice'),
        byId('food-chicken-breast'),
        byId('food-boiled-egg'),
        byId('food-broccoli'),
      ],
      targets65Kg
    );

    expect(plan.steps.map((s) => s.category)).toEqual([
      'staple',
      'meat_egg',
      'vegetable',
    ]);

    // Step 1: 熟白米饭 meets 130g carbs directly
    const rice = plan.steps[0].allocations[0];
    expect(rice.carbsG).toBeCloseTo(130, 0);

    // Step 2: 肉蛋类 (鸡胸肉 + 全蛋) hits remaining protein & fat; Step 3 broccoli adds ~5.6g extra protein
    const step2Protein =
      rice.proteinG +
      plan.steps[1].allocations.reduce((s, a) => s + a.proteinG, 0);
    expect(Math.abs(step2Protein - targets65Kg.proteinG)).toBeLessThanOrEqual(3);
    expect(Math.abs(plan.totals.proteinG - targets65Kg.proteinG)).toBeLessThanOrEqual(7);
    expect(Math.abs(plan.totals.fatG - targets65Kg.fatG)).toBeLessThanOrEqual(5);

    // Step 3: 西兰花 added cleanly
    expect(plan.steps[2].allocations[0].food.id).toBe('food-broccoli');
    expect(plan.steps[2].allocations[0].amountG).toBeGreaterThanOrEqual(200);
  });

  it('warns when a per_100g food has macro sum exceeding 100g (like 187.9g carbs/100g)', () => {
    const badRice: FoodItem = {
      id: 'bad-rice',
      name: '生大米',
      brand: '',
      category: 'staple',
      basisType: 'per_100g',
      servingSizeG: 100,
      caloriesKcal: 832,
      carbsG: 187.9,
      proteinG: 14.6,
      fatG: 2.4,
      source: 'manual',
      rawOcrText: null,
      createdAt: '2026-12-14T00:00:00Z',
    };

    const plan = calculatePriorityMealPlan([badRice], {
      carbsG: 275,
      proteinG: 165,
      fatG: 88,
      caloriesKcal: 2552,
    });

    expect(
      plan.notices.some((n) => n.includes('每 100g 营养素之和已超过 100g'))
    ).toBe(true);
  });

  it('reports missing category notices clearly when only 1 category is marked', () => {
    const plan = calculatePriorityMealPlan(
      [byId('food-steamed-rice')],
      targets65Kg
    );

    expect(plan.steps[0].status).toBe('met');
    expect(plan.steps[1].status).toBe('missing_food');
    expect(plan.steps[2].status).toBe('missing_food');
    expect(plan.notices.some((n) => n.includes('肉蛋类'))).toBe(true);
    expect(plan.notices.some((n) => n.includes('蔬菜类'))).toBe(true);
  });

  it('handles empty selection gracefully', () => {
    const plan = calculatePriorityMealPlan([], targets65Kg);
    expect(plan.allocations).toHaveLength(0);
    expect(plan.totals.caloriesKcal).toBe(0);
    expect(plan.notices).toHaveLength(1);
  });
});

describe('selectSmartDailyFoods (weight-driven auto-selection from personal library)', () => {
  it('picks 1 staple + 1 lean protein + 1 egg/fat + 2 vegetables and hits targets in priority order', () => {
    const result = selectSmartDailyFoods(foods, 0);
    expect(result.missingCategories).toEqual([]);
    expect(result.skippedAbnormal).toEqual([]);
    expect(result.foods.filter((f) => f.category === 'staple')).toHaveLength(1);
    expect(result.foods.filter((f) => f.category === 'meat_egg')).toHaveLength(2);
    expect(result.foods.filter((f) => f.category === 'vegetable')).toHaveLength(2);

    const plan = calculatePriorityMealPlan(result.foods, targets65Kg);
    expect(plan.steps[0].status).toBe('met');
    expect(plan.steps[1].status).toBe('met');
    expect(plan.steps[2].status).toBe('met');
  });

  it('skips abnormal per-100g food (187.9g carbs/100g) when clean staple exists', () => {
    const badRice: FoodItem = {
      id: 'bad-rice',
      name: '生大米',
      brand: '',
      category: 'staple',
      basisType: 'per_100g',
      servingSizeG: 100,
      caloriesKcal: 832,
      carbsG: 187.9,
      proteinG: 14.6,
      fatG: 2.4,
      source: 'manual',
      rawOcrText: null,
      createdAt: '2026-12-14T00:00:00Z',
    };

    const result = selectSmartDailyFoods([badRice, ...foods], 0);
    expect(result.skippedAbnormal.map((f) => f.id)).toContain('bad-rice');
    expect(result.foods.map((f) => f.id)).not.toContain('bad-rice');
  });

  it('rotates combinations when variantIndex changes and reports missing vegetable category', () => {
    const first = selectSmartDailyFoods(foods, 0);
    const second = selectSmartDailyFoods(foods, 1);

    const firstIds = first.foods.map((f) => f.id).join(',');
    const secondIds = second.foods.map((f) => f.id).join(',');
    expect(firstIds).not.toBe(secondIds);

    const noVegFoods = foods.filter((f) => f.category !== 'vegetable');
    const missingResult = selectSmartDailyFoods(noVegFoods, 0);
    expect(missingResult.missingCategories).toEqual(['vegetable']);
  });
});
