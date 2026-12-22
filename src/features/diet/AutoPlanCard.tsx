import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkPlus,
  Check,
  ChefHat,
  Clock,
  Loader2,
  Pin,
  Plus,
  RefreshCw,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import { formatDisplayDate } from '../../lib/date';
import {
  calculatePriorityMealPlan,
  selectSmartDailyFoods,
} from '../../lib/diet/autoPlanner';
import {
  DEFAULT_RICE_WATER_RATIO,
  calculateSteamedRice,
  isRawRiceFood,
} from '../../lib/diet/riceFormula';
import { matchRecipesForFoods } from '../../lib/diet/recipeMatcher';
import {
  computeBudgetDelta,
  scalePlanItemByAmount,
  type SavedMealPlan,
  type SavedMealPlanItem,
} from '../../lib/diet/savedPlans';
import { requestDailyRecipePlan } from '../../services/selfHostedClient';
import { useApp } from '../../store/AppContext';
import {
  FOOD_CATEGORY_LABELS,
  MEAL_LABELS,
  type DailyRecipePlan,
  type FoodItem,
  type MacroTargets,
  type MealType,
} from '../../types/domain';

interface AutoPlanCardProps {
  logDate: string;
  targets: MacroTargets;
  consumed: MacroTargets;
  weightKg: number;
  weightUpdatedTick?: number;
  onSavePlan: (plan: SavedMealPlan) => void;
  onClose?: () => void;
}

const STEP_STYLE: Record<
  1 | 2 | 3,
  { badge: string; accent: string; ring: string }
> = {
  1: {
    badge: 'bg-[#C98A3E]/16 text-[#8F591B]',
    accent: 'text-[#8F591B]',
    ring: 'border-[#C98A3E]/30 bg-[#FFFBF5]',
  },
  2: {
    badge: 'bg-[#B85D43]/15 text-[#98422B]',
    accent: 'text-[#98422B]',
    ring: 'border-[#B85D43]/30 bg-[#FDF7F5]',
  },
  3: {
    badge: 'bg-[#5C7C5E]/15 text-[#3F5D41]',
    accent: 'text-[#3F5D41]',
    ring: 'border-[#5C7C5E]/30 bg-[#F4F8F4]',
  },
};

function buildLocalFallbackRecipes(args: {
  staples: Array<{ name: string; amountG: number }>;
  meatEggs: Array<{ name: string; amountG: number }>;
  vegetables: Array<{ name: string; amountG: number }>;
  selectedFoods: FoodItem[];
  riceWaterRatio: number;
}): DailyRecipePlan {
  const s1 = args.staples[0] ?? { name: '全麦主食', amountG: 150 };
  const m1 = args.meatEggs[0] ?? { name: '鸡胸肉/瘦肉', amountG: 150 };
  const m2 = args.meatEggs[1] ?? m1;
  const v1 = args.vegetables[0] ?? { name: '时蔬', amountG: 150 };
  const v2 = args.vegetables[1] ?? v1;
  const rawRiceTotal = args.staples
    .filter((s) => isRawRiceFood(s))
    .reduce((sum, s) => sum + s.amountG, 0);
  const lunchRice = rawRiceTotal > 0 ? Math.round(rawRiceTotal * 0.55) : 0;
  const dinnerRice =
    rawRiceTotal > 0 ? Math.max(0, Math.round(rawRiceTotal - lunchRice)) : 0;

  const matchedCurated = matchRecipesForFoods(
    args.selectedFoods.map((food) => ({ food }))
  ).filter((r) => r.tier === 'ready' || r.tier === 'almost');
  const curatedMain = matchedCurated.find(
    (r) => r.recipe.role === 'main_meat' || r.recipe.role === 'main_staple'
  );
  const curatedVeg = matchedCurated.find((r) => r.recipe.role === 'veg_side');
  const curatedSoup = matchedCurated.find((r) => r.recipe.role === 'soup');

  const curatedNames = [curatedMain, curatedVeg, curatedSoup]
    .filter((r): r is NonNullable<typeof r> => Boolean(r))
    .map((r) => `${r.recipe.code} ${r.recipe.name}`);

  const buildCuratedDish = (
    match: NonNullable<typeof curatedMain>,
    extraIngredients: string[]
  ) => ({
    name: `${match.recipe.name}（收藏 ${match.recipe.code}）`,
    ingredients: [
      ...extraIngredients,
      ...match.matchedCore.map((h) => h.food.name),
    ],
    prepMinutes: match.recipe.prepMinutes,
    steps: match.recipe.cookSteps,
    tips: [
      match.recipe.notes[0] || '',
      match.spiceGuides[0]
        ? `去腥：${match.spiceGuides[0].meatLabel}配${match.spiceGuides[0].spice}`
        : '',
    ]
      .filter(Boolean)
      .join(' · '),
  });

  const lunchDishes = [
    curatedMain
      ? buildCuratedDish(curatedMain, [`${m1.name} ${Math.round(m1.amountG * 0.55)}g`])
      : {
          name: `嫩炒 ${m1.name}`,
          ingredients: [
            `${m1.name} ${Math.round(m1.amountG * 0.55)}g`,
            '蒜末、生抽 1 勺、薄油 3g',
          ],
          prepMinutes: 12,
          steps: [
            `${m1.name} 切均匀薄片，加生抽蒜末腌制 8 分钟，热锅少油滑炒变色全熟出锅。`,
          ],
          tips: '少油快炒既嫩滑又低脂。',
        },
    curatedVeg
      ? buildCuratedDish(curatedVeg, [`${v1.name} ${Math.round(v1.amountG)}g`])
      : {
          name: `蒜蓉水油焖 ${v1.name}`,
          ingredients: [`${v1.name} ${Math.round(v1.amountG)}g`, '蒜片、少许盐'],
          prepMinutes: 6,
          steps: [
            `${v1.name} 洗净切好，蒜片爆香后大火翻炒 2 分钟，加两勺清水焖熟调味。`,
          ],
        },
  ];

  const dinnerDishes = curatedSoup
    ? [
        buildCuratedDish(curatedSoup, [
          `${m1.name} ${Math.round(m1.amountG * 0.45)}g`,
          `${v2.name} ${Math.round(v2.amountG)}g`,
        ]),
      ]
    : [
        {
          name: `葱姜清炖 ${m1.name}`,
          ingredients: [`${m1.name} ${Math.round(m1.amountG * 0.45)}g`, '姜丝、葱花'],
          prepMinutes: 12,
          steps: ['食材加姜丝少油微煎后加少量清水焖熟，出锅撒葱花和薄盐生抽。'],
        },
        {
          name: `白灼 ${v2.name}`,
          ingredients: [`${v2.name} ${Math.round(v2.amountG)}g`, '生抽 1 勺、香醋半勺'],
          prepMinutes: 5,
          steps: ['水开焯熟捞出控水，淋入蒜末生抽香醋汁拌匀即可。'],
        },
      ];

  return {
    summary:
      curatedNames.length > 0
        ? `本机模式已优先采用你的抖音收藏菜谱（${curatedNames.join('、')}）生成今日三餐做法。`
        : `本机离线模式下已根据 ${s1.name}、${m1.name}、${v1.name} 生成三餐家常减脂搭配与做法（登录阿里云端账号可调用大模型定制更多菜谱）。`,
    source: 'builtin',
    meals: [
      {
        mealType: 'breakfast',
        mealName: '元气启动早餐',
        riceNote: '',
        dishes: [
          {
            name: `水煮/香煎 ${m2.name} 配 ${s1.name}`,
            ingredients: [`${m2.name}`, `${s1.name}（约全日 25% 份额）`, '黑胡椒少许'],
            prepMinutes: 8,
            steps: [`${m2.name} 提前煮熟或微煎，搭配适量主食开启全天代谢。`],
            tips: '早餐快手高蛋白，助于全天血糖平稳。',
          },
        ],
      },
      {
        mealType: 'lunch',
        mealName: curatedMain ? '收藏硬菜稳碳水午餐' : '高蛋白稳碳水午餐',
        riceNote:
          lunchRice > 0
            ? `蒸米饭（系数 ×${args.riceWaterRatio}）：${lunchRice}g 生米加 ${Math.round(lunchRice * args.riceWaterRatio)}g 水，熟米饭约 ${Math.round(lunchRice * args.riceWaterRatio)}g`
            : '',
        dishes: lunchDishes,
      },
      {
        mealType: 'dinner',
        mealName: curatedSoup ? '暖胃鲜汤轻脂晚餐' : '轻脂易消化晚餐',
        riceNote:
          dinnerRice > 0
            ? `蒸米饭（系数 ×${args.riceWaterRatio}）：${dinnerRice}g 生米加 ${Math.round(dinnerRice * args.riceWaterRatio)}g 水，熟米饭约 ${Math.round(dinnerRice * args.riceWaterRatio)}g`
            : '',
        dishes: dinnerDishes,
      },
    ],
  };
}

export const AutoPlanCard: React.FC<AutoPlanCardProps> = ({
  logDate,
  targets,
  consumed,
  weightKg,
  weightUpdatedTick = 0,
  onSavePlan,
  onClose,
}) => {
  const {
    foods,
    profile,
    activeFormula,
    backendProvider,
    user,
    dietPlanSource,
    setDietPlanSource,
    setPlannedFoods,
    togglePlannedFood,
    addMealLog,
    addMealLogBatch,
    deleteMealLogBatch,
    setActiveTab,
    openMasterCatalog,
    showToast,
  } = useApp();

  const [planBasis, setPlanBasis] = useState<'total' | 'remaining'>('remaining');
  const [selectedMeal, setSelectedMeal] = useState<MealType | null>(null);
  const [applying, setApplying] = useState(false);
  const applyingRef = useRef(false);
  const [variantIndex, setVariantIndex] = useState(0);
  const [recipePlan, setRecipePlan] = useState<DailyRecipePlan | null>(null);
  const [generatingRecipes, setGeneratingRecipes] = useState(false);
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});
  const [amountOverrides, setAmountOverrides] = useState<Record<string, number>>({});
  const [lastBatch, setLastBatch] = useState<{
    ids: string[];
    mealType: MealType;
    logDate: string;
    caloriesKcal: number;
  } | null>(null);

  const riceWaterRatio =
    activeFormula?.riceWaterRatio && activeFormula.riceWaterRatio > 0
      ? activeFormula.riceWaterRatio
      : DEFAULT_RICE_WATER_RATIO;

  const markedSet = useMemo(
    () => new Set(profile.plannedFoodIds ?? []),
    [profile.plannedFoodIds]
  );

  const markedFoods = useMemo(
    () => foods.filter((f) => markedSet.has(f.id)),
    [foods, markedSet]
  );

  const smartSelection = useMemo(
    () => selectSmartDailyFoods(foods, variantIndex),
    [foods, variantIndex]
  );

  useEffect(() => {
    if (weightUpdatedTick > 0 && markedFoods.length === 0) {
      setDietPlanSource('smart');
    }
  }, [markedFoods.length, setDietPlanSource, weightUpdatedTick]);

  const activeFoods =
    dietPlanSource === 'smart' ? smartSelection.foods : markedFoods;

  const effectiveTargets: MacroTargets = useMemo(() => {
    if (planBasis === 'total') return targets;
    const carbsG = Math.max(
      0,
      Math.round((targets.carbsG - consumed.carbsG) * 10) / 10
    );
    const proteinG = Math.max(
      0,
      Math.round((targets.proteinG - consumed.proteinG) * 10) / 10
    );
    const fatG = Math.max(0, Math.round((targets.fatG - consumed.fatG) * 10) / 10);
    return {
      carbsG,
      proteinG,
      fatG,
      caloriesKcal: Math.round(carbsG * 4 + proteinG * 4 + fatG * 9),
    };
  }, [consumed, planBasis, targets]);

  const plan = useMemo(
    () => calculatePriorityMealPlan(activeFoods, effectiveTargets),
    [activeFoods, effectiveTargets]
  );

  // 每次重新生成配餐组合时重置临时勾选与克数调整
  const planSignature = useMemo(
    () =>
      plan.allocations
        .map((a) => `${a.food.id}:${a.servings ?? a.amountG}`)
        .join('|'),
    [plan.allocations]
  );

  useEffect(() => {
    const nextChecked: Record<string, boolean> = {};
    const nextAmounts: Record<string, number> = {};
    for (const a of plan.allocations) {
      nextChecked[a.food.id] = a.amountG > 0;
      nextAmounts[a.food.id] =
        a.food.basisType === 'per_serving' ? a.servings ?? 1 : a.amountG;
    }
    setCheckedMap(nextChecked);
    setAmountOverrides(nextAmounts);
  }, [planSignature]);

  const resolvedItems: Array<{
    food: (typeof plan.allocations)[number]['food'];
    category: (typeof plan.allocations)[number]['category'];
    inputVal: number;
    checked: boolean;
    scaled: SavedMealPlanItem;
  }> = useMemo(() => {
    return plan.allocations.map((a) => {
      const defaultVal =
        a.food.basisType === 'per_serving' ? a.servings ?? 0 : a.amountG;
      const inputVal =
        amountOverrides[a.food.id] !== undefined
          ? amountOverrides[a.food.id]
          : defaultVal;
      const scaled = scalePlanItemByAmount(a.food, inputVal);
      return {
        food: a.food,
        category: a.category,
        inputVal,
        checked: Boolean(checkedMap[a.food.id]) && scaled.amountG > 0,
        scaled,
      };
    });
  }, [amountOverrides, checkedMap, plan.allocations]);

  const selectedItems = useMemo(
    () => resolvedItems.filter((r) => r.checked),
    [resolvedItems]
  );

  const selectedTotals = useMemo(() => {
    return selectedItems.reduce(
      (acc, r) => ({
        caloriesKcal: acc.caloriesKcal + r.scaled.caloriesKcal,
        carbsG: Math.round((acc.carbsG + r.scaled.carbsG) * 10) / 10,
        proteinG: Math.round((acc.proteinG + r.scaled.proteinG) * 10) / 10,
        fatG: Math.round((acc.fatG + r.scaled.fatG) * 10) / 10,
      }),
      { caloriesKcal: 0, carbsG: 0, proteinG: 0, fatG: 0 }
    );
  }, [selectedItems]);

  const budgetCheck = useMemo(
    () =>
      computeBudgetDelta(
        selectedTotals.caloriesKcal,
        targets.caloriesKcal,
        consumed.caloriesKcal
      ),
    [consumed.caloriesKcal, selectedTotals.caloriesKcal, targets.caloriesKcal]
  );

  const matchedCuratedCount = useMemo(
    () =>
      matchRecipesForFoods(selectedItems.map((r) => ({ food: r.food }))).filter(
        (r) => r.tier === 'ready' || r.tier === 'almost'
      ).length,
    [selectedItems]
  );

  const dateLabel = formatDisplayDate(logDate);

  const handleLockSmartFoods = async () => {
    if (smartSelection.foods.length === 0) return;
    await setPlannedFoods(smartSelection.foods.map((f) => f.id));
    showToast('已锁定当前搭配为「今日要吃」食材');
  };

  const handleSavePlanOnly = () => {
    if (selectedItems.length === 0) {
      showToast('请至少勾选一项要保存的食材', 'info');
      return;
    }
    const newPlan: SavedMealPlan = {
      id: `plan-${Date.now()}`,
      logDate,
      mealType: selectedMeal,
      items: selectedItems.map((r) => r.scaled),
      ...selectedTotals,
      savedAt: new Date().toISOString(),
    };
    onSavePlan(newPlan);
    showToast(
      `已保存 ${dateLabel}${selectedMeal ? ` · ${MEAL_LABELS[selectedMeal]}` : ''} 配餐计划（未计入摄入）`
    );
  };

  const handleConfirmEatenBatch = async () => {
    if (!selectedMeal || selectedItems.length === 0 || applyingRef.current) return;
    applyingRef.current = true;
    setApplying(true);
    try {
      const created = await addMealLogBatch(
        selectedItems.map((r) => ({
          logDate,
          mealType: selectedMeal,
          foodId: r.scaled.foodId,
          foodNameSnapshot: r.scaled.foodName,
          amountG: r.scaled.amountG,
          servings: r.scaled.servings,
          caloriesKcal: r.scaled.caloriesKcal,
          carbsG: r.scaled.carbsG,
          proteinG: r.scaled.proteinG,
          fatG: r.scaled.fatG,
        }))
      );
      if (created.length > 0) {
        setLastBatch({
          ids: created.map((c) => c.id),
          mealType: selectedMeal,
          logDate,
          caloriesKcal: selectedTotals.caloriesKcal,
        });
      }
    } finally {
      applyingRef.current = false;
      setApplying(false);
    }
  };

  const handleLogSingle = async (item: (typeof resolvedItems)[number]) => {
    if (!selectedMeal) {
      showToast('请先在下方选择要记入的餐次（早/午/晚/加餐）', 'info');
      return;
    }
    if (item.scaled.amountG <= 0) return;
    await addMealLog({
      logDate,
      mealType: selectedMeal,
      foodId: item.scaled.foodId,
      foodNameSnapshot: item.scaled.foodName,
      amountG: item.scaled.amountG,
      servings: item.scaled.servings,
      caloriesKcal: item.scaled.caloriesKcal,
      carbsG: item.scaled.carbsG,
      proteinG: item.scaled.proteinG,
      fatG: item.scaled.fatG,
    });
  };

  const handleGenerateRecipes = async () => {
    if (selectedItems.length === 0) {
      showToast('请先勾选主食、肉蛋或蔬菜后再规划三餐菜谱', 'info');
      return;
    }

    const toPayload = (cat: 'staple' | 'meat_egg' | 'vegetable') =>
      selectedItems
        .filter((r) => r.category === cat && r.scaled.amountG > 0)
        .map((r) => ({ name: r.scaled.foodName, amountG: r.scaled.amountG }));

    const payload = {
      staples: toPayload('staple'),
      meatEggs: toPayload('meat_egg'),
      vegetables: toPayload('vegetable'),
      targets: effectiveTargets,
      riceWaterRatio,
    };

    setGeneratingRecipes(true);
    try {
      if (backendProvider === 'selfhosted' && user) {
        const res = await requestDailyRecipePlan(payload);
        setRecipePlan(res);
        showToast(
          res.source === 'ai'
            ? `已调用 ${res.model || 'AI 大模型'} 规划三餐菜谱`
            : '已生成三餐营养菜谱'
        );
      } else {
        setRecipePlan(
          buildLocalFallbackRecipes({
            ...payload,
            selectedFoods: selectedItems.map((r) => r.food),
          })
        );
        showToast('已结合收藏菜谱生成三餐做法');
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : '菜谱生成失败，请稍后重试',
        'error'
      );
    } finally {
      setGeneratingRecipes(false);
    }
  };

  return (
    <section
      aria-label="智能配餐计算"
      className="rounded-2xl border border-[#E8E0D5] bg-white p-4 sm:p-5"
    >
      {/* 标题与折叠控制 */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-[#5C7C5E]" />
            <h2 className="text-base font-semibold text-[#2D2823]">
              智能配餐 · {dateLabel}
            </h2>
          </div>
          <p className="mt-1 text-[13px] text-[#655E55]">
            按 {weightKg} kg 目标遵循：① 主食吃够碳水 → ② 肉蛋类填充 → ③ 蔬菜类补充（生米蒸饭 ×{riceWaterRatio}）
          </p>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="收起智能配餐"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#655E55] hover:bg-[#F3EDE4] hover:text-[#2D2823]"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* 精简来源与口径切换 */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl bg-[#F3EDE4] p-1">
          <button
            type="button"
            onClick={() => setDietPlanSource('smart')}
            className={`min-h-[36px] rounded-lg px-3 text-[13px] font-medium transition ${
              dietPlanSource === 'smart'
                ? 'bg-white text-[#2D2823] shadow-2xs'
                : 'text-[#655E55]'
            }`}
          >
            按体重选配
          </button>
          <button
            type="button"
            onClick={() => setDietPlanSource('marked')}
            className={`min-h-[36px] rounded-lg px-3 text-[13px] font-medium transition ${
              dietPlanSource === 'marked'
                ? 'bg-white text-[#2D2823] shadow-2xs'
                : 'text-[#655E55]'
            }`}
          >
            仅已标记 ({markedFoods.length})
          </button>
        </div>

        <div className="inline-flex rounded-xl bg-[#F3EDE4] p-1">
          <button
            type="button"
            onClick={() => setPlanBasis('remaining')}
            className={`min-h-[36px] rounded-lg px-3 text-[13px] font-medium transition ${
              planBasis === 'remaining'
                ? 'bg-white text-[#2D2823] shadow-2xs'
                : 'text-[#655E55]'
            }`}
          >
            按剩余缺口
          </button>
          <button
            type="button"
            onClick={() => setPlanBasis('total')}
            className={`min-h-[36px] rounded-lg px-3 text-[13px] font-medium transition ${
              planBasis === 'total'
                ? 'bg-white text-[#2D2823] shadow-2xs'
                : 'text-[#655E55]'
            }`}
          >
            按全天目标
          </button>
        </div>

        {dietPlanSource === 'smart' && foods.length > 0 && (
          <>
            <button
              type="button"
              disabled={!smartSelection.hasAlternatives}
              onClick={() => setVariantIndex((v) => v + 1)}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 text-[13px] font-medium text-[#2D2823] hover:bg-[#F3EDE4] disabled:opacity-45"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              换一套
            </button>
            <button
              type="button"
              disabled={smartSelection.foods.length === 0}
              onClick={() => void handleLockSmartFoods()}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 text-[13px] font-medium text-[#3F5D41] hover:bg-[#EEF4EE] disabled:opacity-45"
            >
              <Pin className="h-3.5 w-3.5" />
              设为今日要吃
            </button>
          </>
        )}
      </div>

      {/* 空状态引导 */}
      {foods.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#D8CEC0] bg-[#FAF7F2] p-5 text-center">
          <p className="text-sm font-medium text-[#2D2823]">
            「我的饮食库」中还没有食材
          </p>
          <p className="mt-1 text-[13px] text-[#655E55]">
            先从「总库」勾选常见主食、肉蛋、蔬菜加入即可自动配餐
          </p>
          <button
            type="button"
            onClick={() => openMasterCatalog('all')}
            className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#5C7C5E] px-4 py-2 text-sm font-medium text-white hover:bg-[#4E6B50]"
          >
            去总库挑选食材
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : dietPlanSource === 'marked' && markedFoods.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#D8CEC0] bg-[#FAF7F2] p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[13px] font-medium text-[#2D2823]">
              尚未标记「今日要吃」食材，可点选下方快捷食材或切回按体重选配：
            </p>
            <button
              type="button"
              onClick={() => setDietPlanSource('smart')}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-[#5C7C5E] px-3.5 text-[13px] font-medium text-white hover:bg-[#4E6B50]"
            >
              切回按体重选配
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {foods.slice(0, 8).map((food) => (
              <button
                key={food.id}
                type="button"
                onClick={() => void togglePlannedFood(food.id)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-[#E8E0D5] bg-white px-3 text-[13px] font-medium text-[#2D2823] hover:border-[#5C7C5E] hover:text-[#3F5D41]"
              >
                <Plus className="h-3.5 w-3.5" />
                {food.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setActiveTab('foods')}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-[#5C7C5E]/40 bg-white px-3.5 text-[13px] font-medium text-[#3F5D41]"
            >
              管理饮食库
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {dietPlanSource === 'smart' &&
            smartSelection.skippedAbnormal.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-[#C98A3E]/35 bg-[#FFFBF5] px-3.5 py-2.5 text-[13px] text-[#8F591B]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  已跳过每 100g 营养素异常的「
                  {smartSelection.skippedAbnormal.map((f) => f.name).join('、')}
                  」，建议在饮食库核对。
                </span>
              </div>
            )}

          {/* 严格按 ① 主食 -> ② 肉蛋 -> ③ 蔬菜 展示，支持勾选与改克数 */}
          <div className="grid gap-3 lg:grid-cols-3">
            {plan.steps.map((step) => {
              const st = STEP_STYLE[step.priority];
              const stepItems = resolvedItems.filter(
                (r) => r.category === step.category
              );
              const statusLabel =
                step.status === 'met'
                  ? '食材已配'
                  : step.status === 'missing_food'
                    ? '缺食材'
                    : step.status === 'under'
                      ? '略不足'
                      : '略偏高';

              return (
                <div
                  key={step.priority}
                  className={`flex flex-col rounded-xl border p-3.5 ${st.ring}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.badge}`}
                    >
                      {step.label}
                    </span>
                    <span className="text-xs font-medium text-[#655E55]">
                      {statusLabel}
                    </span>
                  </div>

                  <div className="mt-2 border-b border-[#E8E0D5]/80 pb-2">
                    <div className="text-sm font-semibold text-[#2D2823]">
                      {step.plannedText}
                    </div>
                    <div className="mt-0.5 text-xs text-[#655E55]">
                      {step.targetText}
                    </div>
                  </div>

                  <div className="mt-2.5 flex-1 space-y-2">
                    {stepItems.length === 0 ? (
                      <div className="space-y-2 rounded-xl border border-dashed border-[#D8CEC0] bg-white/70 p-3 text-center">
                        <p className="text-[13px] text-[#655E55]">
                          暂无「{FOOD_CATEGORY_LABELS[step.category]}」
                        </p>
                        <button
                          type="button"
                          onClick={() => openMasterCatalog(step.category)}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#5C7C5E]/12 px-3 text-[13px] font-medium text-[#3F5D41] hover:bg-[#5C7C5E]/20"
                        >
                          去总库加入{FOOD_CATEGORY_LABELS[step.category]}
                        </button>
                      </div>
                    ) : (
                      stepItems.map((item) => {
                        const isServing = item.food.basisType === 'per_serving';
                        const unit = isServing
                          ? '份'
                          : item.food.basisType === 'per_100ml'
                            ? 'mL'
                            : 'g';
                        const rawRiceInfo =
                          item.category === 'staple' &&
                          isRawRiceFood(item.food) &&
                          item.scaled.amountG > 0
                            ? calculateSteamedRice(
                                item.scaled.amountG,
                                riceWaterRatio
                              )
                            : null;

                        return (
                          <div
                            key={item.food.id}
                            className={`rounded-xl bg-white p-2.5 ring-1 transition ${
                              item.checked
                                ? 'ring-[#5C7C5E]/35'
                                : 'opacity-65 ring-[#E8E0D5]'
                            }`}
                          >
                            <div className="flex items-start gap-2">
                              <input
                                type="checkbox"
                                aria-label={`选择 ${item.food.name}`}
                                checked={item.checked}
                                onChange={(e) =>
                                  setCheckedMap((prev) => ({
                                    ...prev,
                                    [item.food.id]: e.target.checked,
                                  }))
                                }
                                className="mt-1 h-4 w-4 shrink-0 accent-[#5C7C5E]"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate text-sm font-medium text-[#2D2823]">
                                    {item.food.name}
                                  </span>
                                  <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[#2D2823]">
                                    {item.scaled.caloriesKcal} kcal
                                  </span>
                                </div>
                                <div className="mt-0.5 text-xs tabular-nums text-[#655E55]">
                                  碳 {item.scaled.carbsG} · 蛋{' '}
                                  {item.scaled.proteinG} · 脂 {item.scaled.fatG}g
                                </div>
                                <div className="mt-2 flex items-center justify-between gap-2">
                                  <div className="inline-flex items-center gap-1">
                                    <input
                                      type="number"
                                      step={isServing ? '0.5' : '10'}
                                      min="0"
                                      aria-label={`${item.food.name} 份量`}
                                      value={item.inputVal}
                                      onChange={(e) => {
                                        const val = Math.max(
                                          0,
                                          Number(e.target.value) || 0
                                        );
                                        setAmountOverrides((prev) => ({
                                          ...prev,
                                          [item.food.id]: val,
                                        }));
                                        if (val > 0) {
                                          setCheckedMap((prev) => ({
                                            ...prev,
                                            [item.food.id]: true,
                                          }));
                                        }
                                      }}
                                      className="min-h-[34px] w-16 rounded-lg border border-[#E8E0D5] bg-[#F8F5F0] px-2 text-center text-[13px] font-semibold tabular-nums text-[#2D2823] outline-none focus:border-[#5C7C5E]"
                                    />
                                    <span className="text-xs text-[#655E55]">
                                      {unit}
                                    </span>
                                  </div>

                                  {item.scaled.amountG > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => void handleLogSingle(item)}
                                      className="min-h-[34px] rounded-lg bg-[#EEF4EE] px-2.5 text-xs font-medium text-[#3F5D41] hover:bg-[#DCE7DC]"
                                    >
                                      {selectedMeal
                                        ? `记入${MEAL_LABELS[selectedMeal]}`
                                        : '选餐次后记入'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>

                            {rawRiceInfo && (
                              <div className="mt-2 rounded-lg border border-[#C98A3E]/25 bg-[#FFFBF5] px-2.5 py-1.5 text-xs text-[#8F591B]">
                                蒸米公式 (×{rawRiceInfo.ratio})：加{' '}
                                <strong>{rawRiceInfo.waterG}g</strong> 水 · 熟重约{' '}
                                <strong>{rawRiceInfo.cookedRiceG}g</strong>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 写入前确认区：明确餐次 + 总量 + 预算差额 + 保存计划 vs 确认已吃 */}
          <div className="space-y-3 rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm font-semibold text-[#2D2823]">
                第 1 步：选择要归入的餐次
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('foods')}
                className="inline-flex items-center gap-1 self-start text-[13px] font-medium text-[#3F5D41] hover:underline"
              >
                <Utensils className="h-3.5 w-3.5" />
                去调整饮食库
              </button>
            </div>

            <div
              role="group"
              aria-label="选择配餐归入餐次"
              className="grid grid-cols-4 gap-2"
            >
              {(Object.keys(MEAL_LABELS) as MealType[]).map((m) => {
                const active = selectedMeal === m;
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedMeal(m)}
                    className={`min-h-[44px] rounded-xl border text-sm transition ${
                      active
                        ? 'border-[#5C7C5E] bg-[#EEF4EE] font-semibold text-[#3F5D41]'
                        : 'border-[#E8E0D5] bg-white font-medium text-[#2D2823] hover:bg-[#F3EDE4]'
                    }`}
                  >
                    {MEAL_LABELS[m]}
                  </button>
                );
              })}
            </div>

            {/* 明确差额提示（未确认前绝不用绿色对勾误导超额） */}
            <div
              className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[13px] tabular-nums ${
                budgetCheck.isOver
                  ? 'border-[#C98A3E]/50 bg-[#FFF7ED] text-[#9A4A1C]'
                  : 'border-[#E8E0D5] bg-white text-[#2D2823]'
              }`}
            >
              {budgetCheck.isOver && (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B85D43]" />
              )}
              <div className="space-y-0.5">
                <div className="font-semibold">
                  {dateLabel} ·{' '}
                  {selectedMeal ? MEAL_LABELS[selectedMeal] : '未选餐次'} ·{' '}
                  {selectedItems.length} 项 · {selectedTotals.caloriesKcal} kcal
                  {selectedItems.length > 0 && (
                    <span>
                      {budgetCheck.isOver
                        ? `，比剩余额度多 ${budgetCheck.delta} kcal`
                        : `，记入后还余 ${Math.abs(budgetCheck.delta)} kcal`}
                    </span>
                  )}
                </div>
                <div
                  className={
                    budgetCheck.isOver ? 'text-[#9A4A1C]' : 'text-[#655E55]'
                  }
                >
                  碳水 {selectedTotals.carbsG}g · 蛋白 {selectedTotals.proteinG}g · 脂肪{' '}
                  {selectedTotals.fatG}g（当前剩余额度 {budgetCheck.remainingBefore} kcal）
                </div>
              </div>
            </div>

            {/* 双操作区分：仅保存计划 vs 确认已吃并记入 */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={selectedItems.length === 0}
                onClick={handleSavePlanOnly}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#5C7C5E] bg-white px-4 text-sm font-semibold text-[#3F5D41] transition hover:bg-[#EEF4EE] disabled:opacity-45"
              >
                <BookmarkPlus className="h-4 w-4" />
                仅保存计划（不计入摄入）
              </button>

              <button
                type="button"
                disabled={
                  !selectedMeal || selectedItems.length === 0 || applying
                }
                onClick={() => void handleConfirmEatenBatch()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#5C7C5E] px-4 text-sm font-semibold text-white transition hover:bg-[#4E6B50] disabled:opacity-45"
              >
                <Check className="h-4 w-4" />
                {applying
                  ? '正在写入...'
                  : selectedMeal
                    ? `确认已吃并记入${MEAL_LABELS[selectedMeal]}`
                    : '请先选择上方餐次'}
              </button>
            </div>

            {lastBatch && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#5C7C5E]/30 bg-[#EEF4EE] px-3.5 py-2.5 text-[13px] text-[#365338]">
                <span className="font-medium">
                  已记入 {formatDisplayDate(lastBatch.logDate)} ·{' '}
                  {MEAL_LABELS[lastBatch.mealType]}（{lastBatch.ids.length} 项，
                  {lastBatch.caloriesKcal} kcal）
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const ids = lastBatch.ids;
                    setLastBatch(null);
                    void deleteMealLogBatch(ids);
                  }}
                  className="min-h-[34px] rounded-lg bg-white px-3 text-[13px] font-semibold text-[#3F5D41] ring-1 ring-[#5C7C5E]/25 hover:bg-[#F8F5F0]"
                >
                  整批撤销
                </button>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                disabled={generatingRecipes || selectedItems.length === 0}
                onClick={() => void handleGenerateRecipes()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#C98A3E]/40 bg-white px-3.5 text-[13px] font-medium text-[#8F591B] transition hover:bg-[#FFFBF5] disabled:opacity-50"
              >
                {generatingRecipes ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ChefHat className="h-4 w-4" />
                )}
                {generatingRecipes
                  ? '正在生成三餐做法...'
                  : recipePlan
                    ? '重新规划三餐菜谱'
                    : matchedCuratedCount > 0
                      ? `AI 结合收藏菜谱规划三餐（命中 ${matchedCuratedCount} 道）`
                      : 'AI 规划今日三餐菜谱与做法'}
              </button>
            </div>
          </div>

          {/* AI 今日一日三餐菜名与做法规划区 */}
          {recipePlan && (
            <div className="space-y-3 rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <ChefHat className="h-4 w-4 text-[#C98A3E]" />
                <h3 className="text-sm font-semibold text-[#2D2823]">
                  今日一日三餐菜谱与做法
                </h3>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    recipePlan.source === 'ai'
                      ? 'bg-[#5C7C5E]/15 text-[#3F5D41]'
                      : 'bg-[#C98A3E]/15 text-[#8F591B]'
                  }`}
                >
                  {recipePlan.source === 'ai'
                    ? `AI 规划 · ${recipePlan.model || 'qwen'}`
                    : '内置家常减脂菜谱'}
                </span>
              </div>

              <p className="text-[13px] text-[#655E55]">{recipePlan.summary}</p>
              {recipePlan.fallbackReason && (
                <p className="text-xs text-[#8F591B]">
                  说明：{recipePlan.fallbackReason}
                </p>
              )}

              <div className="grid gap-3 lg:grid-cols-3">
                {recipePlan.meals.map((meal) => (
                  <div
                    key={meal.mealType}
                    className="flex flex-col rounded-xl border border-[#E8E0D5] bg-white p-3.5"
                  >
                    <div className="border-b border-[#E8E0D5] pb-2">
                      <div className="text-sm font-semibold text-[#2D2823]">
                        {MEAL_LABELS[meal.mealType]} · {meal.mealName}
                      </div>
                      {meal.riceNote && (
                        <div className="mt-1 rounded-lg bg-[#FFFBF5] px-2 py-1 text-xs text-[#8F591B]">
                          {meal.riceNote}
                        </div>
                      )}
                    </div>
                    <div className="mt-2.5 space-y-3">
                      {meal.dishes.map((dish, idx) => (
                        <div key={idx} className="space-y-1 text-[13px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#2D2823]">
                              {dish.name}
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1 text-xs text-[#655E55]">
                              <Clock className="h-3 w-3" />
                              {dish.prepMinutes}m
                            </span>
                          </div>
                          <div className="text-xs text-[#655E55]">
                            用料：{dish.ingredients.join('、')}
                          </div>
                          <ol className="list-inside list-decimal space-y-0.5 text-xs leading-relaxed text-[#2D2823]">
                            {dish.steps.map((s, sIdx) => (
                              <li key={sIdx}>{s}</li>
                            ))}
                          </ol>
                          {dish.tips && (
                            <div className="text-xs text-[#3F5D41]">
                              贴士：{dish.tips}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
