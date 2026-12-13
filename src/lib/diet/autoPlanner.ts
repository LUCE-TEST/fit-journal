import type { FoodItem, MacroTargets } from '../../types/domain';

export type MacroRole = 'carbs' | 'protein' | 'fat';

export interface PlannedFoodAllocation {
  food: FoodItem;
  role: MacroRole;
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
  role: MacroRole;
  label: string;
  targetG: number;
  plannedG: number;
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

interface MacroVec {
  c: number;
  p: number;
  f: number;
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

function getPrimaryMacro(food: FoodItem, role: MacroRole): number {
  if (role === 'carbs') return Math.max(0, food.carbsG);
  if (role === 'protein') return Math.max(0, food.proteinG);
  return Math.max(0, food.fatG);
}

function buildGroupUnitVector(foods: FoodItem[], role: MacroRole): MacroVec | null {
  const valid = foods.filter((f) => getPrimaryMacro(f, role) > 0.05);
  if (valid.length === 0) return null;

  const k = valid.length;
  let c = 0;
  let p = 0;
  let f = 0;
  for (const item of valid) {
    const primary = getPrimaryMacro(item, role);
    c += item.carbsG / primary / k;
    p += item.proteinG / primary / k;
    f += item.fatG / primary / k;
  }
  return { c, p, f };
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

function det3(m: number[][]): number {
  return (
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  );
}

function solve3x3(
  v1: MacroVec,
  v2: MacroVec,
  v3: MacroVec,
  t: MacroVec
): [number, number, number] | null {
  const A = [
    [v1.c, v2.c, v3.c],
    [v1.p, v2.p, v3.p],
    [v1.f, v2.f, v3.f],
  ];
  const d = det3(A);
  if (Math.abs(d) < 1e-8) return null;

  const d1 = det3([
    [t.c, v2.c, v3.c],
    [t.p, v2.p, v3.p],
    [t.f, v2.f, v3.f],
  ]);
  const d2 = det3([
    [v1.c, t.c, v3.c],
    [v1.p, t.p, v3.p],
    [v1.f, t.f, v3.f],
  ]);
  const d3 = det3([
    [v1.c, v2.c, t.c],
    [v1.p, v2.p, t.p],
    [v1.f, v2.f, t.f],
  ]);

  const x1 = d1 / d;
  const x2 = d2 / d;
  const x3 = d3 / d;
  if (!Number.isFinite(x1) || !Number.isFinite(x2) || !Number.isFinite(x3)) {
    return null;
  }
  return [x1, x2, x3];
}

function roundAllocation(
  food: FoodItem,
  role: MacroRole,
  rawUnits: number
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
    // 高密度油脂（如食用油、坚果）精确到 1g，常规食材按 5g 取整更实用
    const step = food.fatG >= 40 ? 1 : 5;
    const roundedGrams = Math.round(rawGrams / step) * step;
    amountG = roundedGrams;
    ratio = roundedGrams / 100;
  }

  return {
    food,
    role,
    amountG,
    servings,
    caloriesKcal: Math.round(food.caloriesKcal * ratio),
    carbsG: round1(food.carbsG * ratio),
    proteinG: round1(food.proteinG * ratio),
    fatG: round1(food.fatG * ratio),
  };
}

function evalStepStatus(
  hasFoods: boolean,
  plannedG: number,
  targetG: number
): PriorityStepSummary['status'] {
  if (!hasFoods) return 'missing_food';
  if (targetG <= 0) return plannedG <= 2 ? 'met' : 'over';
  const ratio = plannedG / targetG;
  if (ratio < 0.88 && targetG - plannedG > 3) return 'under';
  if (ratio > 1.12 && plannedG - targetG > 3) return 'over';
  return 'met';
}

/**
 * 按严格优先级（① 碳水化合物 → ② 蛋白质 → ③ 脂肪）从标记的食物库中自动计算食用分量。
 * 会自动扣除高优先级食物附带的次要营养素贡献（例如燕麦的蛋白/脂肪、全蛋的脂肪），
 * 优先求解非负联立均衡解，若某高优先级食物本身已超出低优先级上限，则按 ①→②→③ 顺序退化保底。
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

  const carbsFoods: FoodItem[] = [];
  const proteinFoods: FoodItem[] = [];
  const fatFoods: FoodItem[] = [];

  for (const food of selectedFoods) {
    const role = classifyFoodRole(food);
    if (role === 'carbs') carbsFoods.push(food);
    else if (role === 'protein') proteinFoods.push(food);
    else fatFoods.push(food);
  }

  // 若用户未单独勾选高蛋白肉类，但勾选了蛋类等兼具较高蛋白质的食物，将其提升满足第二优先级（蛋白质）
  if (proteinFoods.length === 0 && fatFoods.length > 0) {
    for (let i = fatFoods.length - 1; i >= 0; i--) {
      const f = fatFoods[i];
      const totalCal = Math.max(
        1,
        f.carbsG * 4 + f.proteinG * 4 + f.fatG * 9
      );
      if (f.proteinG > 0 && (f.proteinG * 4) / totalCal >= 0.25) {
        proteinFoods.push(f);
        fatFoods.splice(i, 1);
      }
    }
  }

  const vC = buildGroupUnitVector(carbsFoods, 'carbs');
  const vP = buildGroupUnitVector(proteinFoods, 'protein');
  const vF = buildGroupUnitVector(fatFoods, 'fat');

  const tVec: MacroVec = {
    c: targets.carbsG,
    p: targets.proteinG,
    f: targets.fatG,
  };

  let aC = 0;
  let aP = 0;
  let aF = 0;

  if (vC && vP && vF) {
    const sol3 = solve3x3(vC, vP, vF, tVec);
    if (sol3 && sol3[0] >= -1e-4 && sol3[1] >= -1e-4 && sol3[2] >= -1e-4) {
      aC = Math.max(0, sol3[0]);
      aP = Math.max(0, sol3[1]);
      aF = Math.max(0, sol3[2]);
    } else {
      // 3×3 不可行（常见原因是碳水/蛋白食材附带脂肪已接近或超过脂肪目标），退化为优先满足 ①碳水 + ②蛋白
      const solCP = solve2x2(vC.c, vP.c, tVec.c, vC.p, vP.p, tVec.p);
      if (solCP && solCP[0] >= -1e-4 && solCP[1] >= -1e-4) {
        aC = Math.max(0, solCP[0]);
        aP = Math.max(0, solCP[1]);
      } else {
        aC = tVec.c / vC.c;
        const remP = Math.max(0, tVec.p - aC * vC.p);
        aP = remP / vP.p;
      }
      const remF = Math.max(0, tVec.f - aC * vC.f - aP * vP.f);
      aF = remF / vF.f;
    }
  } else if (vC && vP) {
    const solCP = solve2x2(vC.c, vP.c, tVec.c, vC.p, vP.p, tVec.p);
    if (solCP && solCP[0] >= -1e-4 && solCP[1] >= -1e-4) {
      aC = Math.max(0, solCP[0]);
      aP = Math.max(0, solCP[1]);
    } else {
      aC = tVec.c / vC.c;
      const remP = Math.max(0, tVec.p - aC * vC.p);
      aP = remP / vP.p;
    }
  } else if (vC && vF) {
    const solCF = solve2x2(vC.c, vF.c, tVec.c, vC.f, vF.f, tVec.f);
    if (solCF && solCF[0] >= -1e-4 && solCF[1] >= -1e-4) {
      aC = Math.max(0, solCF[0]);
      aF = Math.max(0, solCF[1]);
    } else {
      aC = tVec.c / vC.c;
      const remF = Math.max(0, tVec.f - aC * vC.f);
      aF = remF / vF.f;
    }
  } else if (vP && vF) {
    const solPF = solve2x2(vP.p, vF.p, tVec.p, vP.f, vF.f, tVec.f);
    if (solPF && solPF[0] >= -1e-4 && solPF[1] >= -1e-4) {
      aP = Math.max(0, solPF[0]);
      aF = Math.max(0, solPF[1]);
    } else {
      aP = tVec.p / vP.p;
      const remF = Math.max(0, tVec.f - aP * vP.f);
      aF = remF / vF.f;
    }
  } else if (vC) {
    aC = tVec.c / vC.c;
  } else if (vP) {
    aP = tVec.p / vP.p;
  } else if (vF) {
    aF = tVec.f / vF.f;
  }

  const buildAllocations = (
    foods: FoodItem[],
    role: MacroRole,
    totalPrimaryG: number
  ): PlannedFoodAllocation[] => {
    const valid = foods.filter((f) => getPrimaryMacro(f, role) > 0.05);
    if (valid.length === 0) return [];
    const sharePerFood = totalPrimaryG / valid.length;
    return valid.map((food) => {
      const rawUnits = sharePerFood / getPrimaryMacro(food, role);
      return roundAllocation(food, role, rawUnits);
    });
  };

  const carbsAllocations = buildAllocations(carbsFoods, 'carbs', aC);
  const proteinAllocations = buildAllocations(proteinFoods, 'protein', aP);
  const fatAllocations = buildAllocations(fatFoods, 'fat', aF);

  const allocations = [
    ...carbsAllocations,
    ...proteinAllocations,
    ...fatAllocations,
  ];

  const totals: MacroTargets = {
    carbsG: round1(allocations.reduce((s, a) => s + a.carbsG, 0)),
    proteinG: round1(allocations.reduce((s, a) => s + a.proteinG, 0)),
    fatG: round1(allocations.reduce((s, a) => s + a.fatG, 0)),
    caloriesKcal: Math.round(
      allocations.reduce((s, a) => s + a.caloriesKcal, 0)
    ),
  };

  const steps: PriorityStepSummary[] = [
    {
      priority: 1,
      role: 'carbs',
      label: '优先 · 碳水化合物',
      targetG: targets.carbsG,
      plannedG: totals.carbsG,
      status: evalStepStatus(carbsAllocations.length > 0, totals.carbsG, targets.carbsG),
      allocations: carbsAllocations,
    },
    {
      priority: 2,
      role: 'protein',
      label: '第二 · 蛋白质',
      targetG: targets.proteinG,
      plannedG: totals.proteinG,
      status: evalStepStatus(
        proteinAllocations.length > 0,
        totals.proteinG,
        targets.proteinG
      ),
      allocations: proteinAllocations,
    },
    {
      priority: 3,
      role: 'fat',
      label: '第三 · 脂肪',
      targetG: targets.fatG,
      plannedG: totals.fatG,
      status: evalStepStatus(fatAllocations.length > 0, totals.fatG, targets.fatG),
      allocations: fatAllocations,
    },
  ];

  const notices: string[] = [];
  if (selectedFoods.length === 0) {
    notices.push('请先在「食物热量库」标记今天打算吃的食物。');
  } else {
    if (carbsAllocations.length === 0 && targets.carbsG > 5) {
      notices.push('当前未标记高碳水主食（如米饭、燕麦、吐司），第一优先级碳水暂由其他食材顺带补充。');
    }
    if (proteinAllocations.length === 0 && targets.proteinG > 5) {
      notices.push('当前未标记高蛋白食物（如鸡胸肉、酸奶、鸡蛋），建议到食物库补充勾选。');
    }
    if (
      fatAllocations.length === 0 &&
      targets.fatG - totals.fatG > 8
    ) {
      notices.push(
        `脂肪尚缺 ${round1(targets.fatG - totals.fatG)}g，可在食物库标记坚果、橄榄油或全蛋以补齐第三优先级。`
      );
    }
    if (totals.fatG - targets.fatG > 5 && fatAllocations.every((a) => a.amountG === 0)) {
      notices.push(
        '碳水与蛋白质食材本身附带的脂肪已超过今日脂肪上限，已按优先级自动将额外油脂设为 0g。'
      );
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
