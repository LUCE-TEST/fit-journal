import { DEFAULT_FORMULA_PRESETS } from '../lib/formula/evaluator';
import { todayString } from '../lib/date';
import type {
  DietFormula,
  FoodItem,
  UserProfile,
} from '../types/domain';

export function createStarterProfile(): UserProfile {
  return {
    id: 'local-user',
    currentWeightKg: 65,
    targetWeightKg: 60,
    activeFormulaId: 'preset-standard',
    dailyStairGoalMin: 30,
    plannedFoodIds: [],
    updatedAt: new Date().toISOString(),
  };
}

export function createStarterFormulas(): DietFormula[] {
  const now = new Date().toISOString();
  const ids = [
    'preset-standard',
    'preset-lowcarb',
    'preset-highcarb',
    'preset-maintain',
  ];
  return DEFAULT_FORMULA_PRESETS.map((preset, idx) => ({
    ...preset,
    id: ids[idx] ?? `preset-${idx}`,
    createdAt: now,
  }));
}

export function createStarterFoods(): FoodItem[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'food-chicken-breast',
      name: '水煮鸡胸肉',
      brand: '常见生鲜',
      basisType: 'per_100g',
      servingSizeG: 100,
      caloriesKcal: 133,
      carbsG: 2.5,
      proteinG: 24.6,
      fatG: 2.8,
      source: 'manual',
      rawOcrText: null,
      createdAt: now,
    },
    {
      id: 'food-oatmeal',
      name: '即食纯燕麦片',
      brand: '谷物主食',
      basisType: 'per_100g',
      servingSizeG: 100,
      caloriesKcal: 367,
      carbsG: 61.6,
      proteinG: 13.7,
      fatG: 6.7,
      source: 'manual',
      rawOcrText: null,
      createdAt: now,
    },
    {
      id: 'food-wholewheat-toast',
      name: '全麦切片吐司',
      brand: '烘焙',
      basisType: 'per_100g',
      servingSizeG: 100,
      caloriesKcal: 246,
      carbsG: 43.2,
      proteinG: 9.8,
      fatG: 3.2,
      source: 'manual',
      rawOcrText: null,
      createdAt: now,
    },
    {
      id: 'food-greek-yogurt',
      name: '无糖希腊酸奶',
      brand: '乳制品',
      basisType: 'per_100g',
      servingSizeG: 100,
      caloriesKcal: 86,
      carbsG: 4.5,
      proteinG: 9.2,
      fatG: 3.4,
      source: 'manual',
      rawOcrText: null,
      createdAt: now,
    },
    {
      id: 'food-boiled-egg',
      name: '水煮全蛋',
      brand: '常见食材',
      basisType: 'per_serving',
      servingSizeG: 50,
      caloriesKcal: 72,
      carbsG: 0.6,
      proteinG: 6.3,
      fatG: 4.8,
      source: 'manual',
      rawOcrText: null,
      createdAt: now,
    },
    {
      id: 'food-steamed-rice',
      name: '熟白米饭',
      brand: '日常主食',
      basisType: 'per_100g',
      servingSizeG: 100,
      caloriesKcal: 116,
      carbsG: 25.6,
      proteinG: 2.6,
      fatG: 0.3,
      source: 'manual',
      rawOcrText: null,
      createdAt: now,
    },
    {
      id: 'food-mixed-nuts',
      name: '原味混合坚果',
      brand: '健康油脂',
      basisType: 'per_100g',
      servingSizeG: 100,
      caloriesKcal: 594,
      carbsG: 15.0,
      proteinG: 21.0,
      fatG: 50.0,
      source: 'manual',
      rawOcrText: null,
      createdAt: now,
    },
    {
      id: 'food-olive-oil',
      name: '特级初榨橄榄油',
      brand: '烹饪油脂',
      basisType: 'per_100g',
      servingSizeG: 100,
      caloriesKcal: 884,
      carbsG: 0,
      proteinG: 0,
      fatG: 100.0,
      source: 'manual',
      rawOcrText: null,
      createdAt: now,
    },
  ];
}

export function createStarterWeightLog() {
  return [
    {
      id: 'weight-init',
      logDate: todayString(),
      weightKg: 65,
      notes: '初始基准体重',
      createdAt: new Date().toISOString(),
    },
  ];
}
