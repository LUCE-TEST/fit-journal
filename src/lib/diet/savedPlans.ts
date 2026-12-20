import type { MealType } from '../../types/domain';

export interface SavedMealPlanItem {
  foodId: string;
  foodName: string;
  basisType: 'per_100g' | 'per_100ml' | 'per_serving';
  servingSizeG: number | null;
  amountG: number;
  servings: number | null;
  caloriesKcal: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
}

export interface SavedMealPlan {
  id: string;
  logDate: string;
  mealType: MealType | null;
  items: SavedMealPlanItem[];
  caloriesKcal: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
  savedAt: string;
}

const STORAGE_PREFIX = 'fitjournal_saved_plans_v1_';

export function computeBudgetDelta(
  plannedKcal: number,
  targetKcal: number,
  consumedKcal: number
): {
  remainingBefore: number;
  delta: number;
  isOver: boolean;
  afterRemaining: number;
} {
  const remainingBefore = Math.round(targetKcal - consumedKcal);
  const delta = Math.round(plannedKcal - remainingBefore);
  return {
    remainingBefore,
    delta,
    isOver: delta > 0,
    afterRemaining: remainingBefore - Math.round(plannedKcal),
  };
}

export function loadSavedMealPlans(userKey: string): SavedMealPlan[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${userKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedMealPlan[]) : [];
  } catch {
    return [];
  }
}

export function persistSavedMealPlans(
  userKey: string,
  plans: SavedMealPlan[]
): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${userKey}`, JSON.stringify(plans));
  } catch {
    // 忽略隐私模式或配额限制
  }
}

export function scalePlanItemByAmount(
  food: {
    id: string;
    name: string;
    basisType: 'per_100g' | 'per_100ml' | 'per_serving';
    servingSizeG: number | null;
    caloriesKcal: number;
    carbsG: number;
    proteinG: number;
    fatG: number;
  },
  rawInputValue: number
): SavedMealPlanItem {
  const safeVal = Math.max(0, Number.isFinite(rawInputValue) ? rawInputValue : 0);
  const isServing = food.basisType === 'per_serving';
  const ratio = isServing ? safeVal : safeVal / 100;
  const amountG = isServing
    ? Math.round((food.servingSizeG ?? 100) * safeVal * 10) / 10
    : Math.round(safeVal * 10) / 10;

  return {
    foodId: food.id,
    foodName: food.name,
    basisType: food.basisType,
    servingSizeG: food.servingSizeG,
    amountG,
    servings: isServing ? Math.round(safeVal * 100) / 100 : null,
    caloriesKcal: Math.round(food.caloriesKcal * ratio),
    carbsG: Math.round(food.carbsG * ratio * 10) / 10,
    proteinG: Math.round(food.proteinG * ratio * 10) / 10,
    fatG: Math.round(food.fatG * ratio * 10) / 10,
  };
}
