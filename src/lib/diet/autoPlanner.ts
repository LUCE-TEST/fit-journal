import type { FoodCategory, FoodItem, MacroTargets } from '../../types/domain';
import { normalizeFoodCategory } from './foodCategory';

export type MacroRole = 'carbs' | 'protein' | 'fat';

export interface PlannedFoodAllocation {
  food: FoodItem;
  category: FoodCategory;
  /** 建议食用克数/毫升数（对于按份计价的食物为 servings * servingSizeG） */
  amountG: number;
  /** 若为 per_serving，则为份数；否则为 null */
  servings: number | null;
  caloriesKcal: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
}

export interface PriorityStepSummary {
  priority: 1 | 2 | 3;
  category: FoodCategory;
  label: string;
  targetText: string;
  plannedText: string;
  status: 'met' | 'under' | 'over' | 'missing_food';
  allocations: PlannedFoodAllocation[];
}

export interface AutoDietPlanResult {
  steps: PriorityStepSummary[];
  allocations: PlannedFoodAllocation[];
  totals: MacroTargets;
  targets: MacroTargets;
  notices: string[];
}

export interface SmartFoodSelectionResult {
  foods: FoodItem[];
  skippedAbnormal: FoodItem[];
  missingCategories: FoodCategory[];
  hasAlternatives: boolean;
}

export function isAbnormalPer100Food(food: FoodItem): boolean {
  return (
    (food.basisType === 'per_100g' || food.basisType === 'per_100ml') &&
    food.carbsG + food.proteinG + food.fatG > 105
  );
}

/**
 * 从「我的饮食库」按类别自动智能搭配一套今日食材：
 * ① 主食类 1 项（优先凑够碳水）
 * ② 肉蛋类 1 项高蛋白 + 1 项蛋脂类（若都有则各选 1 项，否则选可用项）
 * ③ 蔬菜类 1~2 项
 * 会自动跳过每 100g 营养素之和 > 105g 的异常记录，除非该分类没有其他干净食材。
 */
export function selectSmartDailyFoods(
  myFoods: FoodItem[],
  variantIndex = 0
): SmartFoodSelectionResult {
  const staples: FoodItem[] = [];
  const meatEggs: FoodItem[] = [];
  const vegetables: FoodItem[] = [];

  for (const food of myFoods) {
    const cat = normalizeFoodCategory(food.category, food);
    if (cat === 'staple') staples.push(food);
    else if (cat === 'meat_egg') meatEggs.push(food);
    else vegetables.push(food);
  }

  const skippedAbnormal: FoodItem[] = [];
  const filterClean = (items: FoodItem[]): FoodItem[] => {
    const clean = items.filter((f) => !isAbnormalPer100Food(f));
    const abnormal = items.filter((f) => isAbnormalPer100Food(f));
    if (clean.length > 0) {
      skippedAbnormal.push(...abnormal);
      return clean;
    }
    return items;
  };

  const stapleCandidates = filterClean(staples).filter((f) => f.carbsG > 0.05);
  const meatEggCandidates = filterClean(meatEggs);
  const vegCandidates = filterClean(vegetables);

  const idx = Math.max(0, Math.floor(variantIndex));
  const selected: FoodItem[] = [];

  if (stapleCandidates.length > 0) {
    selected.push(stapleCandidates[idx % stapleCandidates.length]);
  }

  const leanProteins = meatEggCandidates.filter(
    (f) => f.proteinG * 4 >= f.fatG * 9 && f.proteinG > 0.05
  );
  const fattyOrEggs = meatEggCandidates.filter(
    (f) => f.fatG * 9 > f.proteinG * 4 && f.fatG > 0.05
  );

  let selectedMeatCount = 0;
  if (leanProteins.length > 0 && fattyOrEggs.length > 0) {
    selected.push(leanProteins[idx % leanProteins.length]);
    selected.push(fattyOrEggs[idx % fattyOrEggs.length]);
    selectedMeatCount = 2;
  } else if (leanProteins.length > 0) {
    selected.push(leanProteins[idx % leanProteins.length]);
    selectedMeatCount = 1;
  } else if (fattyOrEggs.length > 0) {
    selected.push(fattyOrEggs[idx % fattyOrEggs.length]);
    selectedMeatCount = 1;
  }

  let selectedVegCount = 0;
  if (vegCandidates.length === 1) {
    selected.push(vegCandidates[0]);
    selectedVegCount = 1;
  } else if (vegCandidates.length >= 2) {
    const first = vegCandidates[idx % vegCandidates.length];
    const second = vegCandidates[(idx + 1) % vegCandidates.length];
    selected.push(first);
    if (second.id !== first.id) {
      selected.push(second);
    }
    selectedVegCount = 2;
  }

  const missingCategories: FoodCategory[] = [];
  if (stapleCandidates.length === 0) missingCategories.push('staple');
  if (selectedMeatCount === 0) missingCategories.push('meat_egg');
  if (selectedVegCount === 0) missingCategories.push('vegetable');

  const hasAlternatives =
    stapleCandidates.length > 1 ||
    leanProteins.length > 1 ||
    fattyOrEggs.length > 1 ||
    vegCandidates.length > 2;

  return {
    foods: selected,
    skippedAbnormal,
    missingCategories,
    hasAlternatives,
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function classifyFoodRole(food: FoodItem): MacroRole {
  const cCal = Math.max(0, food.carbsG) * 4;
  const pCal = Math.max(0, food.proteinG) * 4;
  const fCal = Math.max(0, food.fatG) * 9;

  if (cCal >= pCal && cCal >= fCal) return 'carbs';
  if (pCal >= cCal && pCal >= fCal) return 'protein';
  return 'fat';
}

function solve2x2(
  a11: number,
  a12: number,
  b1: number,
  a21: number,
  a22: number,
  b2: number
): [number, number] | null {
  const det = a11 * a22 - a12 * a21;
  if (Math.abs(det) < 1e-8) return null;
  const x1 = (b1 * a22 - a12 * b2) / det;
  const x2 = (a11 * b2 - b1 * a21) / det;
  if (!Number.isFinite(x1) || !Number.isFinite(x2)) return null;
  return [x1, x2];
}

function buildAllocation(
  food: FoodItem,
  category: FoodCategory,
  rawUnits: number,
  gramStep: 0.1 | 1 | 10
): PlannedFoodAllocation {
  const clampedUnits = Math.max(0, rawUnits);
  let ratio = clampedUnits;
  let amountG = 0;
  let servings: number | null = null;

  if (food.basisType === 'per_serving') {
    const roundedServings = Math.round(clampedUnits * 2) / 2;
    servings = roundedServings;
    ratio = roundedServings;
    amountG = round1((food.servingSizeG ?? 100) * roundedServings);
  } else {
    const rawGrams = clampedUnits * 100;
    const roundedGrams =
      gramStep === 0.1
        ? round1(rawGrams)
        : Math.round(rawGrams / gramStep) * gramStep;
    amountG = roundedGrams;
    ratio = roundedGrams / 100;
  }

  return {
    food,
    category,
    amountG,
    servings,
    caloriesKcal: Math.round(food.caloriesKcal * ratio),
    carbsG: round1(food.carbsG * ratio),
    proteinG: round1(food.proteinG * ratio),
    fatG: round1(food.fatG * ratio),
  };
}

function buildGroupUnitPF(
  foods: FoodItem[],
  primaryField: 'proteinG' | 'fatG'
): { p: number; f: number } | null {
  const valid = foods.filter((item) => item[primaryField] > 0.05);
  if (valid.length === 0) return null;
  const k = valid.length;
  let p = 0;
  let f = 0;
  for (const item of valid) {
    const base = item[primaryField];
    p += item.proteinG / base / k;
    f += item.fatG / base / k;
  }
  return { p, f };
}

/**
 * 三阶段顺序配餐计算：
 * ① 主食类（优先精确满足目标碳水化合物）
 * ② 肉蛋类（扣除主食自带蛋白与脂肪后，填充剩余蛋白质与脂肪）
 * ③ 蔬菜类（根据剩余热量空间，补充 200g~400g 蔬菜）
 */
export function calculatePriorityMealPlan(
  selectedFoods: FoodItem[],
  rawTargets: MacroTargets
): AutoDietPlanResult {
  const targets: MacroTargets = {
    carbsG: Math.max(0, round1(rawTargets.carbsG)),
    proteinG: Math.max(0, round1(rawTargets.proteinG)),
    fatG: Math.max(0, round1(rawTargets.fatG)),
    caloriesKcal: Math.max(0, Math.round(rawTargets.caloriesKcal)),
  };

  const stapleFoods: FoodItem[] = [];
  const meatEggFoods: FoodItem[] = [];
  const vegetableFoods: FoodItem[] = [];

  for (const food of selectedFoods) {
    const cat = normalizeFoodCategory(food.category, food);
    if (cat === 'staple') stapleFoods.push(food);
    else if (cat === 'meat_egg') meatEggFoods.push(food);
    else vegetableFoods.push(food);
  }

  // =========================================================================
  // ① 主食类：优先严格满足碳水目标（如 275g / 75g * 100 = 366.7g）
  // =========================================================================
  const validStaples = stapleFoods.filter((f) => f.carbsG > 0.05);
  const stapleAllocations: PlannedFoodAllocation[] =
    validStaples.length > 0
      ? validStaples.map((food) => {
          const carbShare = targets.carbsG / validStaples.length;
          const rawUnits = carbShare / food.carbsG;
          return buildAllocation(food, 'staple', rawUnits, 0.1);
        })
      : [];

  const stapleCarbs = round1(
    stapleAllocations.reduce((s, a) => s + a.carbsG, 0)
  );
  const stapleProtein = round1(
    stapleAllocations.reduce((s, a) => s + a.proteinG, 0)
  );
  const stapleFat = round1(stapleAllocations.reduce((s, a) => s + a.fatG, 0));
  const stapleKcal = stapleAllocations.reduce((s, a) => s + a.caloriesKcal, 0);

  // =========================================================================
  // ② 肉蛋类：扣除主食顺带提供的蛋白与脂肪后，填充剩余蛋白质与脂肪
  // =========================================================================
  const remProtein = Math.max(0, round1(targets.proteinG - stapleProtein));
  const remFat = Math.max(0, round1(targets.fatG - stapleFat));

  const proteinPrimary = meatEggFoods.filter(
    (f) => f.proteinG * 4 >= f.fatG * 9 && f.proteinG > 0.05
  );
  const fatPrimary = meatEggFoods.filter(
    (f) => f.fatG * 9 > f.proteinG * 4 && f.fatG > 0.05
  );

  const vP = buildGroupUnitPF(proteinPrimary, 'proteinG');
  const vF = buildGroupUnitPF(fatPrimary, 'fatG');

  let aP = 0;
  let aF = 0;

  if (vP && vF) {
    const sol = solve2x2(vP.p, vF.p, remProtein, vP.f, vF.f, remFat);
    if (sol && sol[0] >= -1e-4 && sol[1] >= -1e-4) {
      aP = Math.max(0, sol[0]);
      aF = Math.max(0, sol[1]);
    } else if (sol && sol[1] < 0) {
      // 仅靠瘦肉蛋白就已经接近/超出脂肪目标：优先补齐蛋白质，油脂设为 0
      aP = remProtein / vP.p;
      aF = 0;
    } else {
      aP = 0;
      aF = remFat / vF.f;
    }
  } else if (vP) {
    aP = remProtein / vP.p;
  } else if (vF) {
    // 只有蛋类/坚果等偏脂肉蛋：若含较高蛋白质（如全蛋），优先满足剩余蛋白质
    const hasHighProtein = fatPrimary.some((f) => {
      const cal = Math.max(1, f.carbsG * 4 + f.proteinG * 4 + f.fatG * 9);
      return (f.proteinG * 4) / cal >= 0.25;
    });
    if (hasHighProtein && vF.p > 0.05) {
      aF = remProtein / vF.p;
    } else {
      aF = remFat / vF.f;
    }
  }

  const validPFoods = proteinPrimary.filter((f) => f.proteinG > 0.05);
  const validFFoods = fatPrimary.filter((f) => f.fatG > 0.05);

  const meatEggAllocations: PlannedFoodAllocation[] = [
    ...validPFoods.map((food) =>
      buildAllocation(food, 'meat_egg', aP / validPFoods.length / food.proteinG, 1)
    ),
    ...validFFoods.map((food) =>
      buildAllocation(food, 'meat_egg', aF / validFFoods.length / food.fatG, 1)
    ),
  ];

  const meatProtein = round1(
    meatEggAllocations.reduce((s, a) => s + a.proteinG, 0)
  );
  const meatFat = round1(meatEggAllocations.reduce((s, a) => s + a.fatG, 0));
  const meatKcal = meatEggAllocations.reduce((s, a) => s + a.caloriesKcal, 0);

  // =========================================================================
  // ③ 蔬菜类：在主食与肉蛋填充完成后，按剩余热量空间补充 200g~400g 蔬菜
  // =========================================================================
  const remKcalAfterStep2 = targets.caloriesKcal - (stapleKcal + meatKcal);
  const totalVegGrams =
    remKcalAfterStep2 >= 120 ? 400 : remKcalAfterStep2 >= 40 ? 300 : 200;

  const vegetableAllocations: PlannedFoodAllocation[] =
    vegetableFoods.length > 0
      ? vegetableFoods.map((food) => {
          const shareGrams = totalVegGrams / vegetableFoods.length;
          const rawUnits =
            food.basisType === 'per_serving'
              ? shareGrams / (food.servingSizeG ?? 100)
              : shareGrams / 100;
          return buildAllocation(food, 'vegetable', rawUnits, 10);
        })
      : [];

  const vegTotalGrams = round1(
    vegetableAllocations.reduce((s, a) => s + a.amountG, 0)
  );

  const allocations = [
    ...stapleAllocations,
    ...meatEggAllocations,
    ...vegetableAllocations,
  ];

  const totals: MacroTargets = {
    carbsG: round1(allocations.reduce((s, a) => s + a.carbsG, 0)),
    proteinG: round1(allocations.reduce((s, a) => s + a.proteinG, 0)),
    fatG: round1(allocations.reduce((s, a) => s + a.fatG, 0)),
    caloriesKcal: Math.round(
      allocations.reduce((s, a) => s + a.caloriesKcal, 0)
    ),
  };

  const stapleStatus: PriorityStepSummary['status'] =
    stapleAllocations.length === 0
      ? 'missing_food'
      : Math.abs(stapleCarbs - targets.carbsG) <= Math.max(5, targets.carbsG * 0.1)
        ? 'met'
        : stapleCarbs < targets.carbsG
          ? 'under'
          : 'over';

  const totalProteinAfterStep2 = round1(stapleProtein + meatProtein);
  const totalFatAfterStep2 = round1(stapleFat + meatFat);
  const meatStatus: PriorityStepSummary['status'] =
    meatEggAllocations.length === 0
      ? 'missing_food'
      : totalProteinAfterStep2 >= targets.proteinG * 0.88 &&
          totalFatAfterStep2 <= Math.max(targets.fatG * 1.15, targets.fatG + 5)
        ? 'met'
        : totalProteinAfterStep2 < targets.proteinG * 0.88
          ? 'under'
          : 'over';

  const vegStatus: PriorityStepSummary['status'] =
    vegetableAllocations.length === 0 ? 'missing_food' : 'met';

  const steps: PriorityStepSummary[] = [
    {
      priority: 1,
      category: 'staple',
      label: '① 主食类 · 优先满足碳水',
      targetText: `碳水目标 ${targets.carbsG}g`,
      plannedText: `主食碳水 ${stapleCarbs}g`,
      status: stapleStatus,
      allocations: stapleAllocations,
    },
    {
      priority: 2,
      category: 'meat_egg',
      label: '② 肉蛋类 · 填充蛋白与脂肪',
      targetText: `剩余蛋白 ${remProtein}g · 脂肪 ${remFat}g`,
      plannedText: `蛋白 +${meatProtein}g · 脂肪 +${meatFat}g`,
      status: meatStatus,
      allocations: meatEggAllocations,
    },
    {
      priority: 3,
      category: 'vegetable',
      label: '③ 蔬菜类 · 膳食纤维填充',
      targetText: `建议蔬菜 ${totalVegGrams}g`,
      plannedText: `已配蔬菜 ${vegTotalGrams}g`,
      status: vegStatus,
      allocations: vegetableAllocations,
    },
  ];

  const notices: string[] = [];
  if (selectedFoods.length === 0) {
    notices.push('请先在「食物热量库」按主食类 / 肉蛋类 / 蔬菜类标记今天要吃的食材。');
  } else {
    for (const food of selectedFoods) {
      if (
        (food.basisType === 'per_100g' || food.basisType === 'per_100ml') &&
        food.carbsG + food.proteinG + food.fatG > 105
      ) {
        notices.push(
          `「${food.name}」的每 100g 营养素之和已超过 100g（当前碳水 ${food.carbsG}g），可能误录成了整份数据，请去食物库点击编辑核对。`
        );
      }
    }

    if (stapleAllocations.length === 0 && targets.carbsG > 5) {
      notices.push('尚未标记「主食类」食材（如熟白米饭、生大米、燕麦），无法优先满足碳水需求。');
    }
    if (meatEggAllocations.length === 0 && (remProtein > 5 || remFat > 5)) {
      notices.push('尚未标记「肉蛋类」食材（如鸡胸肉、全蛋、希腊酸奶、坚果），建议补选以填充蛋白质和脂肪。');
    }
    if (vegetableAllocations.length === 0) {
      notices.push('尚未标记「蔬菜类」食材（如西兰花、生菜、圣女果），建议添加蔬菜增加饱腹感。');
    }
    if (
      meatEggAllocations.length > 0 &&
      totalFatAfterStep2 - targets.fatG > 5 &&
      validFFoods.length > 0
    ) {
      notices.push('主食与高蛋白肉类提供的脂肪已达上限，已自动减少额外高脂食材用量。');
    }
  }

  return {
    steps,
    allocations,
    totals,
    targets,
    notices,
  };
}
