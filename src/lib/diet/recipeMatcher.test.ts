import { describe, expect, it } from 'vitest';
import { MASTER_FOOD_CATALOG } from '../../data/masterFoodCatalog';
import {
  MEAT_SPICE_GUIDES,
  RECIPE_CATALOG,
} from '../../data/recipeCatalog';
import type { FoodCategory, FoodItem } from '../../types/domain';
import {
  buildTodayRecommendedMenu,
  matchRecipesForFoods,
} from './recipeMatcher';

function makeFood(
  id: string,
  name: string,
  category: FoodCategory
): FoodItem {
  return {
    id,
    name,
    brand: '',
    category,
    basisType: 'per_100g',
    servingSizeG: 100,
    caloriesKcal: 120,
    carbsG: 10,
    proteinG: 10,
    fatG: 3,
    source: 'manual',
    rawOcrText: null,
    createdAt: '2026-12-22T00:00:00.000Z',
  };
}

describe('RECIPE_CATALOG integrity', () => {
  it('contains all 16 curated recipes and 5 meat spice guides with valid masterFoodIds', () => {
    expect(RECIPE_CATALOG).toHaveLength(16);
    expect(MEAT_SPICE_GUIDES).toHaveLength(5);

    const ids = new Set<string>();
    const codes = new Set<string>();
    const masterIds = new Set(MASTER_FOOD_CATALOG.map((m) => m.id));

    for (const recipe of RECIPE_CATALOG) {
      expect(ids.has(recipe.id)).toBe(false);
      expect(codes.has(recipe.code)).toBe(false);
      ids.add(recipe.id);
      codes.add(recipe.code);

      expect(recipe.ingredients.some((i) => i.isCore)).toBe(true);
      expect(recipe.douyinUrl).toMatch(/^https:\/\/www\.douyin\.com\/video\//);

      for (const slot of recipe.ingredients) {
        expect(masterIds.has(slot.masterFoodId)).toBe(true);
        expect(slot.keywords.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('recipeMatcher', () => {
  it('matches beef + potato as #06 ready and #05 almost with beef spice guide', () => {
    const results = matchRecipesForFoods([
      { food: makeFood('f1', '牛腱子（瘦·生）', 'meat_egg'), amountG: 200 },
      { food: makeFood('f2', '土豆（马铃薯）', 'staple'), amountG: 300 },
    ]);

    const r06 = results.find((r) => r.recipe.code === '#06');
    const r05 = results.find((r) => r.recipe.code === '#05');

    expect(r06?.tier).toBe('ready');
    expect(r06?.spiceGuides.some((g) => g.type === 'beef')).toBe(true);
    expect(r05?.tier).toBe('almost');
    expect(r05?.missingCore.map((s) => s.key)).toEqual(['tomato']);
  });

  it('matches ribs + winter melon, zucchini + egg, romaine, cabbage + tofu, lamb + noodles + tomato, and shrimp', () => {
    const ribsRes = matchRecipesForFoods([
      { food: makeFood('r1', '猪排骨（肋排·可食部）', 'meat_egg') },
      { food: makeFood('r2', '冬瓜', 'vegetable') },
    ]);
    expect(ribsRes.find((r) => r.recipe.code === '#08')?.tier).toBe('ready');
    expect(ribsRes.find((r) => r.recipe.code === '#10')?.tier).toBe('ready');
    expect(
      ribsRes
        .find((r) => r.recipe.code === '#08')
        ?.spiceGuides.some((g) => g.type === 'pork')
    ).toBe(true);

    const vegEggRes = matchRecipesForFoods([
      { food: makeFood('v1', '西葫芦', 'vegetable') },
      { food: makeFood('v2', '水煮鸡胸肉', 'meat_egg') },
    ]);
    expect(vegEggRes.find((r) => r.recipe.code === '#16')?.tier).toBe('almost');
    const vegEggExact = matchRecipesForFoods([
      { food: makeFood('v1', '西葫芦', 'vegetable') },
      { food: makeFood('v2', '水煮全蛋', 'meat_egg') },
    ]);
    expect(vegEggExact.find((r) => r.recipe.code === '#16')?.tier).toBe('ready');

    const romaineRes = matchRecipesForFoods([
      { food: makeFood('g1', '油麦菜', 'vegetable') },
    ]);
    expect(romaineRes.find((r) => r.recipe.code === '#04')?.tier).toBe('ready');

    const soupRes = matchRecipesForFoods([
      { food: makeFood('s1', '大白菜', 'vegetable') },
      { food: makeFood('s2', '北豆腐（老豆腐）', 'meat_egg') },
      { food: makeFood('s3', '鸡蛋', 'meat_egg') },
    ]);
    expect(soupRes.find((r) => r.recipe.code === '#01')?.tier).toBe('ready');
    expect(soupRes.find((r) => r.recipe.code === '#01')?.matchedOptional).toHaveLength(1);

    const lagmanRes = matchRecipesForFoods([
      { food: makeFood('l1', '羊腿肉（瘦·生）', 'meat_egg') },
      { food: makeFood('l2', '干挂面（标准粉）', 'staple') },
      { food: makeFood('l3', '番茄（西红柿）', 'vegetable') },
    ]);
    expect(lagmanRes.find((r) => r.recipe.code === '#02')?.tier).toBe('ready');
    expect(
      lagmanRes
        .find((r) => r.recipe.code === '#02')
        ?.spiceGuides.some((g) => g.type === 'lamb')
    ).toBe(true);

    const shrimpRes = matchRecipesForFoods([
      { food: makeFood('x1', '鲜虾仁/基围虾', 'meat_egg') },
    ]);
    expect(shrimpRes.find((r) => r.recipe.code === '#11')?.tier).toBe('ready');
  });

  it('builds balanced combo menu with raw rice water calculation and fallback when unmatched', () => {
    const balanced = buildTodayRecommendedMenu(
      [
        { food: makeFood('b1', '生大米（粳米）', 'staple'), amountG: 120 },
        { food: makeFood('b2', '牛腱子（瘦·生）', 'meat_egg'), amountG: 200 },
        { food: makeFood('b3', '土豆（马铃薯）', 'staple'), amountG: 200 },
        { food: makeFood('b4', '油麦菜', 'vegetable'), amountG: 200 },
        { food: makeFood('b5', '大白菜', 'vegetable'), amountG: 200 },
        { food: makeFood('b6', '北豆腐（老豆腐）', 'meat_egg'), amountG: 150 },
      ],
      1.5
    );

    expect(balanced.hasMatchedRecipes).toBe(true);
    expect(balanced.featuredCombo.length).toBe(3);
    const roles = balanced.featuredCombo.map((r) => r.recipe.role);
    expect(roles).toContain('main_meat');
    expect(roles).toContain('veg_side');
    expect(roles).toContain('soup');
    expect(balanced.stapleNote).toContain('生米 120g');
    expect(balanced.stapleNote).toContain('加水 180g');
    expect(balanced.activeSpiceGuides.some((g) => g.type === 'beef')).toBe(true);

    const unmatched = buildTodayRecommendedMenu([
      { food: makeFood('u1', '希腊酸奶', 'meat_egg'), amountG: 150 },
    ]);
    expect(unmatched.hasMatchedRecipes).toBe(false);
    expect(unmatched.featuredCombo.map((r) => r.recipe.code)).toEqual([
      '#06',
      '#04',
      '#01',
    ]);
  });
});
