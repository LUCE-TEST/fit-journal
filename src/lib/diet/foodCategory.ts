import type { FoodCategory, FoodItem } from '../../types/domain';

const VEGETABLE_RE =
  /西兰花|生菜|油麦菜|菠菜|黄瓜|番茄|西红柿|圣女果|青菜|小白菜|大白菜|娃娃菜|芹菜|冬瓜|芦笋|蘑菇|金针菇|菌|蔬菜|沙拉菜|羽衣甘蓝|秋葵|豆芽|甘蓝|胡萝卜|茄子|苦瓜|丝瓜|菜心|空心菜|茼蒿/;

export function normalizeFoodCategory(
  raw: unknown,
  fallbackFood?: Pick<FoodItem, 'name' | 'carbsG' | 'proteinG' | 'fatG' | 'caloriesKcal'>
): FoodCategory {
  if (raw === 'staple' || raw === 'meat_egg' || raw === 'vegetable') {
    return raw;
  }
  return fallbackFood ? inferFoodCategory(fallbackFood) : 'staple';
}

export function inferFoodCategory(
  food: Pick<FoodItem, 'name' | 'carbsG' | 'proteinG' | 'fatG' | 'caloriesKcal'>
): FoodCategory {
  if (VEGETABLE_RE.test(food.name)) {
    return 'vegetable';
  }
  const cCal = Math.max(0, food.carbsG) * 4;
  const pCal = Math.max(0, food.proteinG) * 4;
  const fCal = Math.max(0, food.fatG) * 9;

  if (cCal >= pCal && cCal >= fCal) {
    return 'staple';
  }
  return 'meat_egg';
}
