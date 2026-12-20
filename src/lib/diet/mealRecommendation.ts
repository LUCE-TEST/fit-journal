import type { FoodItem } from '../../types/domain';
import { normalizeFoodCategory } from './foodCategory';

export interface RemainingBudget {
  caloriesKcal: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
}

export type DrivingNutrient = 'carbs' | 'protein' | 'fat' | 'calories';

export interface PortionPreset {
  value: string;
  label: string;
}

export interface MealPortionRecommendation {
  drivingNutrient: DrivingNutrient;
  drivingLabel: string;
  remainingDriverAmount: number;
  remainingDriverUnit: 'g' | 'kcal';
  recommendedValue: number;
  unitLabel: 'g' | 'mL' | '份';
  alreadyMet: boolean;
  isCappedVegetable: boolean;
  presets: PortionPreset[];
}

const DRIVING_LABELS: Record<DrivingNutrient, string> = {
  carbs: '碳水',
  protein: '蛋白质',
  fat: '脂肪',
  calories: '热量',
};

function roundValue(val: number, isServing: boolean): number {
  if (isServing) {
    return Math.round(val * 10) / 10;
  }
  return Math.round(val);
}

function defaultPresets(isServing: boolean, unitLabel: 'g' | 'mL' | '份'): PortionPreset[] {
  if (isServing) {
    return [
      { value: '0.5', label: `0.5 ${unitLabel}` },
      { value: '1', label: `1 ${unitLabel}` },
      { value: '2', label: `2 ${unitLabel}` },
    ];
  }
  return [
    { value: '50', label: `50 ${unitLabel}` },
    { value: '100', label: `100 ${unitLabel}` },
    { value: '150', label: `150 ${unitLabel}` },
    { value: '200', label: `200 ${unitLabel}` },
  ];
}

function pickDrivingNutrient(food: FoodItem): DrivingNutrient {
  const category = normalizeFoodCategory(food.category, food);

  if (category === 'staple' && food.carbsG > 0) {
    return 'carbs';
  }
  if (category === 'meat_egg') {
    if (food.proteinG > 0 && food.proteinG * 4 >= food.fatG * 9) {
      return 'protein';
    }
    if (food.fatG > 0) {
      return 'fat';
    }
    if (food.proteinG > 0) {
      return 'protein';
    }
  }
  if (category === 'vegetable' && food.caloriesKcal > 0) {
    return 'calories';
  }

  // Fallback chain
  if (food.carbsG > 0) return 'carbs';
  if (food.proteinG > 0) return 'protein';
  if (food.fatG > 0) return 'fat';
  return 'calories';
}

function getNutrientFields(
  nutrient: DrivingNutrient,
  food: FoodItem,
  remaining: RemainingBudget
): { perBase: number; remainingAmount: number; unit: 'g' | 'kcal' } {
  switch (nutrient) {
    case 'carbs':
      return {
        perBase: food.carbsG,
        remainingAmount: remaining.carbsG,
        unit: 'g',
      };
    case 'protein':
      return {
        perBase: food.proteinG,
        remainingAmount: remaining.proteinG,
        unit: 'g',
      };
    case 'fat':
      return {
        perBase: food.fatG,
        remainingAmount: remaining.fatG,
        unit: 'g',
      };
    case 'calories':
    default:
      return {
        perBase: food.caloriesKcal,
        remainingAmount: remaining.caloriesKcal,
        unit: 'kcal',
      };
  }
}

export function recommendMealPortion(
  food: FoodItem,
  remaining: RemainingBudget
): MealPortionRecommendation {
  const category = normalizeFoodCategory(food.category, food);
  const isServing = food.basisType === 'per_serving';
  const unitLabel: 'g' | 'mL' | '份' = isServing
    ? '份'
    : food.basisType === 'per_100ml'
      ? 'mL'
      : 'g';
  const base = isServing ? 1 : 100;

  const drivingNutrient = pickDrivingNutrient(food);
  const { perBase, remainingAmount, unit } = getNutrientFields(
    drivingNutrient,
    food,
    remaining
  );
  const roundedRemaining =
    unit === 'kcal'
      ? Math.round(remainingAmount)
      : Math.round(remainingAmount * 10) / 10;

  if (roundedRemaining <= 0 || perBase <= 0) {
    return {
      drivingNutrient,
      drivingLabel: DRIVING_LABELS[drivingNutrient],
      remainingDriverAmount: Math.max(0, roundedRemaining),
      remainingDriverUnit: unit,
      recommendedValue: 0,
      unitLabel,
      alreadyMet: roundedRemaining <= 0,
      isCappedVegetable: false,
      presets: defaultPresets(isServing, unitLabel),
    };
  }

  const rawAmount = (remainingAmount / perBase) * base;
  const maxAllowed =
    category === 'vegetable' ? (isServing ? 3 : 300) : isServing ? 20 : 2000;
  const minAllowed = isServing ? 0.1 : 1;

  const isCappedVegetable = category === 'vegetable' && rawAmount > maxAllowed;
  const clamped = Math.min(maxAllowed, Math.max(minAllowed, rawAmount));
  const recommendedValue = roundValue(clamped, isServing);

  // Build up to 4 smart quick-select presets, deduplicated by numeric value
  const candidates: PortionPreset[] = [];
  const seen = new Set<number>();
  const pushPreset = (num: number, label: string) => {
    const rounded = roundValue(num, isServing);
    if (rounded < minAllowed || seen.has(rounded)) return;
    seen.add(rounded);
    candidates.push({ value: String(rounded), label });
  };

  const oneThird = roundValue(recommendedValue / 3, isServing);
  const half = roundValue(recommendedValue / 2, isServing);
  const std = isServing ? 1 : 100;

  pushPreset(oneThird, `1/3 · ${oneThird}${unitLabel}`);
  pushPreset(half, `一半 · ${half}${unitLabel}`);
  pushPreset(
    recommendedValue,
    isCappedVegetable ? `推荐 ${recommendedValue}${unitLabel}` : `吃满 ${recommendedValue}${unitLabel}`
  );
  pushPreset(std, `${std} ${unitLabel}`);

  // Keep full/recommended option if list exceeds 4 (it's capped at 4 anyway)
  const presets = candidates
    .slice(0, 4)
    .sort((a, b) => Number(a.value) - Number(b.value));

  return {
    drivingNutrient,
    drivingLabel: DRIVING_LABELS[drivingNutrient],
    remainingDriverAmount: roundedRemaining,
    remainingDriverUnit: unit,
    recommendedValue,
    unitLabel,
    alreadyMet: false,
    isCappedVegetable,
    presets,
  };
}

export function computeRemainingAfterMeal(
  remaining: RemainingBudget,
  meal: RemainingBudget
): RemainingBudget {
  return {
    caloriesKcal: Math.round(remaining.caloriesKcal - meal.caloriesKcal),
    carbsG: Math.round((remaining.carbsG - meal.carbsG) * 10) / 10,
    proteinG: Math.round((remaining.proteinG - meal.proteinG) * 10) / 10,
    fatG: Math.round((remaining.fatG - meal.fatG) * 10) / 10,
  };
}
