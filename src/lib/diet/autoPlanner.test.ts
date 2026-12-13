import { describe, expect, it } from 'vitest';
import { createStarterFoods } from '../../services/seedData';
import type { MacroTargets } from '../../types/domain';
import { calculatePriorityMealPlan, classifyFoodRole } from './autoPlanner';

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

describe('Priority Auto Diet Planner (Carbs -> Protein -> Fat)', () => {
  it('classifies foods by dominant calorie macro share', () => {
    expect(classifyFoodRole(byId('food-steamed-rice'))).toBe('carbs');
    expect(classifyFoodRole(byId('food-oatmeal'))).toBe('carbs');
    expect(classifyFoodRole(byId('food-chicken-breast'))).toBe('protein');
    expect(classifyFoodRole(byId('food-boiled-egg'))).toBe('fat');
    expect(classifyFoodRole(byId('food-olive-oil'))).toBe('fat');
    expect(classifyFoodRole(byId('food-mixed-nuts'))).toBe('fat');
  });

  it('balances all 3 macros accurately when carbs, protein, and fat foods are marked', () => {
    const plan = calculatePriorityMealPlan(
      [
        byId('food-steamed-rice'),
        byId('food-chicken-breast'),
        byId('food-olive-oil'),
      ],
      targets65Kg
    );

    expect(plan.steps.map((s) => s.priority)).toEqual([1, 2, 3]);
    expect(Math.abs(plan.totals.carbsG - targets65Kg.carbsG)).toBeLessThanOrEqual(4);
    expect(Math.abs(plan.totals.proteinG - targets65Kg.proteinG)).toBeLessThanOrEqual(4);
    expect(Math.abs(plan.totals.fatG - targets65Kg.fatG)).toBeLessThanOrEqual(2);
  });

  it('accounts for secondary protein/fat in multi-macro foods like rice, chicken, and nuts', () => {
    const plan = calculatePriorityMealPlan(
      [
        byId('food-steamed-rice'),
        byId('food-chicken-breast'),
        byId('food-mixed-nuts'),
      ],
      targets65Kg
    );

    expect(Math.abs(plan.totals.carbsG - targets65Kg.carbsG)).toBeLessThanOrEqual(5);
    expect(Math.abs(plan.totals.proteinG - targets65Kg.proteinG)).toBeLessThanOrEqual(5);
    expect(Math.abs(plan.totals.fatG - targets65Kg.fatG)).toBeLessThanOrEqual(3);
  });

  it('splits carbs across multiple marked carb foods', () => {
    const plan = calculatePriorityMealPlan(
      [
        byId('food-steamed-rice'),
        byId('food-oatmeal'),
        byId('food-chicken-breast'),
        byId('food-olive-oil'),
      ],
      targets65Kg
    );

    const carbAllocs = plan.steps[0].allocations;
    expect(carbAllocs).toHaveLength(2);
    expect(carbAllocs[0].amountG).toBeGreaterThan(0);
    expect(carbAllocs[1].amountG).toBeGreaterThan(0);
    expect(Math.abs(plan.totals.carbsG - targets65Kg.carbsG)).toBeLessThanOrEqual(5);
  });

  it('prioritizes carbs and protein and zeros extra oil when fat target is very low', () => {
    const lowFatTargets: MacroTargets = {
      carbsG: 150,
      proteinG: 140,
      fatG: 10,
      caloriesKcal: 1250,
    };

    const plan = calculatePriorityMealPlan(
      [
        byId('food-steamed-rice'),
        byId('food-chicken-breast'),
        byId('food-olive-oil'),
      ],
      lowFatTargets
    );

    const oilAlloc = plan.allocations.find((a) => a.food.id === 'food-olive-oil');
    expect(oilAlloc?.amountG).toBe(0);
    expect(Math.abs(plan.totals.carbsG - 150)).toBeLessThanOrEqual(4);
    expect(Math.abs(plan.totals.proteinG - 140)).toBeLessThanOrEqual(4);
    expect(plan.notices.some((n) => n.includes('额外油脂设为 0g'))).toBe(true);
  });

  it('promotes whole eggs to priority 2 protein if no dedicated protein food is marked', () => {
    const plan = calculatePriorityMealPlan(
      [byId('food-steamed-rice'), byId('food-boiled-egg')],
      { carbsG: 120, proteinG: 60, fatG: 35, caloriesKcal: 1035 }
    );

    expect(plan.steps[0].allocations[0].food.id).toBe('food-steamed-rice');
    expect(plan.steps[1].allocations[0].food.id).toBe('food-boiled-egg');
    expect(plan.steps[1].plannedG).toBeGreaterThan(45);
  });

  it('reports missing food notice clearly when only carbs + protein are marked and fat falls short', () => {
    const plan = calculatePriorityMealPlan(
      [byId('food-steamed-rice'), byId('food-chicken-breast')],
      targets65Kg
    );

    expect(plan.steps[2].status).toBe('missing_food');
    expect(plan.notices.some((n) => n.includes('脂肪尚缺'))).toBe(true);
  });

  it('handles empty selection gracefully', () => {
    const plan = calculatePriorityMealPlan([], targets65Kg);
    expect(plan.allocations).toHaveLength(0);
    expect(plan.totals.caloriesKcal).toBe(0);
    expect(plan.notices).toHaveLength(1);
  });
});
