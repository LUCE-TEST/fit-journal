import {
  RECIPE_CATALOG,
  getMeatSpiceGuidesForTypes,
  type CuratedRecipe,
  type MeatSpiceGuide,
  type RecipeIngredientSlot,
} from '../../data/recipeCatalog';
import type { FoodItem } from '../../types/domain';
import {
  DEFAULT_RICE_WATER_RATIO,
  calculateSteamedRice,
  isRawRiceFood,
} from './riceFormula';

export interface DailyFoodInput {
  food: FoodItem;
  amountG?: number;
}

export type RecipeMatchTier = 'ready' | 'almost' | 'partial' | 'unmatched';

export interface MatchedIngredientItem {
  slot: RecipeIngredientSlot;
  food: FoodItem;
  amountG?: number;
}

export interface RecipeMatchResult {
  recipe: CuratedRecipe;
  tier: RecipeMatchTier;
  score: number;
  coreCoverage: number;
  matchedCore: MatchedIngredientItem[];
  missingCore: RecipeIngredientSlot[];
  matchedOptional: MatchedIngredientItem[];
  missingOptional: RecipeIngredientSlot[];
  riceSynergy: boolean;
  spiceGuides: MeatSpiceGuide[];
}

export interface TodayRecipeRecommendation {
  hasMatchedRecipes: boolean;
  featuredCombo: RecipeMatchResult[];
  readyRecipes: RecipeMatchResult[];
  almostRecipes: RecipeMatchResult[];
  partialRecipes: RecipeMatchResult[];
  allMatches: RecipeMatchResult[];
  stapleNote: string;
  activeSpiceGuides: MeatSpiceGuide[];
}

const RICE_KEYWORD_RE = /大米|米饭|生米|粳米|籼米|香米|糙米|黑米/;
const COOKED_RICE_RE = /熟|米饭|炒饭|粥/;
const NOODLE_KEYWORD_RE = /挂面|面条|拉条子|荞麦面|拌面|手工面/;

export function matchFoodToSlot(
  food: FoodItem,
  slot: RecipeIngredientSlot
): boolean {
  const name = food.name.trim().toLowerCase();
  if (!name) return false;
  return slot.keywords.some((kw) => name.includes(kw.toLowerCase()));
}

function findBestFoodForSlot(
  dailyFoods: DailyFoodInput[],
  slot: RecipeIngredientSlot
): DailyFoodInput | undefined {
  return dailyFoods.find((item) => matchFoodToSlot(item.food, slot));
}

export function matchRecipesForFoods(
  dailyFoods: DailyFoodInput[]
): RecipeMatchResult[] {
  const hasRice = dailyFoods.some((item) => RICE_KEYWORD_RE.test(item.food.name));

  const results: RecipeMatchResult[] = RECIPE_CATALOG.map((recipe) => {
    const coreSlots = recipe.ingredients.filter((s) => s.isCore);
    const optionalSlots = recipe.ingredients.filter((s) => !s.isCore);

    const matchedCore: MatchedIngredientItem[] = [];
    const missingCore: RecipeIngredientSlot[] = [];

    for (const slot of coreSlots) {
      const hit = findBestFoodForSlot(dailyFoods, slot);
      if (hit) {
        matchedCore.push({ slot, food: hit.food, amountG: hit.amountG });
      } else {
        missingCore.push(slot);
      }
    }

    const matchedOptional: MatchedIngredientItem[] = [];
    const missingOptional: RecipeIngredientSlot[] = [];

    for (const slot of optionalSlots) {
      const hit = findBestFoodForSlot(dailyFoods, slot);
      if (hit) {
        matchedOptional.push({ slot, food: hit.food, amountG: hit.amountG });
      } else {
        missingOptional.push(slot);
      }
    }

    const coreCoverage =
      coreSlots.length > 0 ? matchedCore.length / coreSlots.length : 0;

    let tier: RecipeMatchTier;
    if (coreSlots.length > 0 && missingCore.length === 0) {
      tier = 'ready';
    } else if (matchedCore.length >= 1 && missingCore.length === 1) {
      tier = 'almost';
    } else if (matchedCore.length >= 1 && missingCore.length >= 2) {
      tier = 'partial';
    } else {
      tier = 'unmatched';
    }

    const tierBase =
      tier === 'ready'
        ? 1000
        : tier === 'almost'
          ? 500
          : tier === 'partial'
            ? 200
            : 0;

    const riceSynergy = recipe.pairsWithRice && hasRice;

    const score =
      tierBase +
      Math.round(coreCoverage * 100) +
      matchedCore.length * 25 +
      matchedOptional.length * 10 +
      (riceSynergy ? 12 : 0);

    return {
      recipe,
      tier,
      score,
      coreCoverage,
      matchedCore,
      missingCore,
      matchedOptional,
      missingOptional,
      riceSynergy,
      spiceGuides: getMeatSpiceGuidesForTypes(recipe.meatTypes),
    };
  });

  results.sort(
    (a, b) => b.score - a.score || a.recipe.code.localeCompare(b.recipe.code)
  );
  return results;
}

const STARTER_RECIPE_CODES = ['#06', '#04', '#01'] as const;

export function buildTodayRecommendedMenu(
  dailyFoods: DailyFoodInput[],
  riceWaterRatio = DEFAULT_RICE_WATER_RATIO
): TodayRecipeRecommendation {
  const allMatches = matchRecipesForFoods(dailyFoods);
  const readyRecipes = allMatches.filter((r) => r.tier === 'ready');
  const almostRecipes = allMatches.filter((r) => r.tier === 'almost');
  const partialRecipes = allMatches.filter((r) => r.tier === 'partial');

  const activeCandidates = [...readyRecipes, ...almostRecipes, ...partialRecipes];
  const hasMatchedRecipes = activeCandidates.length > 0;

  let featuredCombo: RecipeMatchResult[] = [];
  if (hasMatchedRecipes) {
    // 优先按「主菜/主食 + 素炒 + 汤」凑出均衡一桌，不足 3 道时按匹配度补位
    const preferredOrder = readyRecipes.length > 0 ? readyRecipes : activeCandidates;
    const pool = [...preferredOrder, ...activeCandidates];
    const pickedIds = new Set<string>();

    const pickByRoles = (roles: Array<CuratedRecipe['role']>) => {
      const hit = pool.find(
        (item) =>
          !pickedIds.has(item.recipe.id) && roles.includes(item.recipe.role)
      );
      if (hit) {
        pickedIds.add(hit.recipe.id);
        featuredCombo.push(hit);
      }
    };

    pickByRoles(['main_meat', 'main_staple']);
    pickByRoles(['veg_side']);
    pickByRoles(['soup']);

    // 如果凑不足 3 道，则从其余匹配菜中按得分补足
    for (const candidate of activeCandidates) {
      if (featuredCombo.length >= 3) break;
      if (pickedIds.has(candidate.recipe.id)) continue;
      pickedIds.add(candidate.recipe.id);
      featuredCombo.push(candidate);
    }

    // 最终按得分重排（保留主菜在前、素炒/汤在后的自然感）
    featuredCombo = featuredCombo.slice(0, 3);
  } else {
    featuredCombo = STARTER_RECIPE_CODES.map((code) =>
      allMatches.find((r) => r.recipe.code === code)
    ).filter((r): r is RecipeMatchResult => Boolean(r));
  }

  // 主食搭配与蒸米饭提示
  const ratio =
    Number.isFinite(riceWaterRatio) && riceWaterRatio > 0
      ? riceWaterRatio
      : DEFAULT_RICE_WATER_RATIO;

  const rawRiceTotalG = dailyFoods
    .filter((item) => isRawRiceFood(item.food) && (item.amountG ?? 0) > 0)
    .reduce((sum, item) => sum + (item.amountG ?? 0), 0);

  let stapleNote = '';
  if (rawRiceTotalG > 0) {
    const info = calculateSteamedRice(rawRiceTotalG, ratio);
    stapleNote = `今日含生米 ${Math.round(rawRiceTotalG)}g：按公式（×${info.ratio}）加水 ${info.waterG}g，出锅熟米饭约 ${info.cookedRiceG}g，适合搭配今日推荐的下饭菜`;
  } else if (
    dailyFoods.some((item) => COOKED_RICE_RE.test(item.food.name))
  ) {
    stapleNote = '今日已选熟米饭，优先为你置顶适合拌饭、下饭的炖烧与时蔬菜谱';
  } else if (
    dailyFoods.some((item) => NOODLE_KEYWORD_RE.test(item.food.name))
  ) {
    stapleNote = '今日已选面条，可重点查看 #02 新疆正宗辣皮子滚肉拌面';
  }

  // 汇总推荐组合涉及的去腥本命香料贴士（去重）
  const spiceMap = new Map<MeatSpiceGuide['type'], MeatSpiceGuide>();
  for (const item of featuredCombo) {
    for (const guide of item.spiceGuides) {
      if (!spiceMap.has(guide.type)) {
        spiceMap.set(guide.type, guide);
      }
    }
  }

  return {
    hasMatchedRecipes,
    featuredCombo,
    readyRecipes,
    almostRecipes,
    partialRecipes,
    allMatches,
    stapleNote,
    activeSpiceGuides: Array.from(spiceMap.values()),
  };
}
