import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChefHat,
  ClipboardList,
  Clock,
  Loader2,
  Pin,
  Plus,
  RefreshCw,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { formatDisplayDate } from '../../lib/date';
import {
  calculatePriorityMealPlan,
  selectSmartDailyFoods,
  type PlannedFoodAllocation,
} from '../../lib/diet/autoPlanner';
import {
  DEFAULT_RICE_WATER_RATIO,
  calculateSteamedRice,
  isRawRiceFood,
} from '../../lib/diet/riceFormula';
import { requestDailyRecipePlan } from '../../services/selfHostedClient';
import { useApp } from '../../store/AppContext';
import {
  FOOD_CATEGORY_LABELS,
  MEAL_LABELS,
  type DailyRecipePlan,
  type MacroTargets,
  type MealType,
} from '../../types/domain';

interface AutoPlanCardProps {
  logDate: string;
  targets: MacroTargets;
  consumed: MacroTargets;
  weightKg: number;
  weightUpdatedTick?: number;
  onCloseModal?: () => void;
}

const STEP_STYLE: Record<
  1 | 2 | 3,
  { badge: string; accent: string; ring: string }
> = {
  1: {
    badge: 'bg-carbs/15 text-carbs-strong',
    accent: 'text-carbs-strong',
    ring: 'border-carbs/30 bg-subtle',
  },
  2: {
    badge: 'bg-protein/15 text-protein-strong',
    accent: 'text-protein-strong',
    ring: 'border-protein/30 bg-protein-soft/75',
  },
  3: {
    badge: 'bg-accent/15 text-accent-strong',
    accent: 'text-accent-strong',
    ring: 'border-accent/30 bg-accent-soft/75',
  },
};

function buildLocalFallbackRecipes(args: {
  staples: Array<{ name: string; amountG: number }>;
  meatEggs: Array<{ name: string; amountG: number }>;
  vegetables: Array<{ name: string; amountG: number }>;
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

  return {
    summary: `本机离线模式下已根据 ${s1.name}、${m1.name}、${v1.name} 为你生成三餐家常减脂搭配与做法（登录云端账号可调用大模型定制更多变式菜谱）。`,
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
            steps: [
              `${m2.name} 提前煮熟或微煎，搭配适量主食开启全天代谢。`,
            ],
            tips: '早餐快手高蛋白，助于全天血糖平稳。',
          },
        ],
      },
      {
        mealType: 'lunch',
        mealName: '高蛋白稳碳水午餐',
        riceNote:
          lunchRice > 0
            ? `蒸米饭（系数 ×${args.riceWaterRatio}）：${lunchRice}g 生米加 ${Math.round(lunchRice * args.riceWaterRatio)}g 水，熟米饭约 ${Math.round(lunchRice * args.riceWaterRatio)}g`
            : '',
        dishes: [
          {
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
          {
            name: `蒜蓉水油焖 ${v1.name}`,
            ingredients: [`${v1.name} ${Math.round(v1.amountG)}g`, '蒜片、少许盐'],
            prepMinutes: 6,
            steps: [
              `${v1.name} 洗净切好，蒜片爆香后大火翻炒 2 分钟，加两勺清水焖熟调味。`,
            ],
          },
        ],
      },
      {
        mealType: 'dinner',
        mealName: '轻脂易消化晚餐',
        riceNote:
          dinnerRice > 0
            ? `蒸米饭（系数 ×${args.riceWaterRatio}）：${dinnerRice}g 生米加 ${Math.round(dinnerRice * args.riceWaterRatio)}g 水，熟米饭约 ${Math.round(dinnerRice * args.riceWaterRatio)}g`
            : '',
        dishes: [
          {
            name: `葱姜清炖 ${m1.name}`,
            ingredients: [`${m1.name} ${Math.round(m1.amountG * 0.45)}g`, '姜丝、葱花'],
            prepMinutes: 12,
            steps: [
              '食材加姜丝少油微煎后加少量清水焖熟，出锅撒葱花和薄盐生抽。',
            ],
          },
          {
            name: `白灼 ${v2.name}`,
            ingredients: [`${v2.name} ${Math.round(v2.amountG)}g`, '生抽 1 勺、香醋半勺'],
            prepMinutes: 5,
            steps: ['水开焯熟捞出控水，淋入蒜末生抽香醋汁拌匀即可。'],
          },
        ],
      },
    ],
  };
}

function assignMealForAllocation(
  item: PlannedFoodAllocation,
  index: number,
  mode: 'split' | MealType
): MealType {
  if (mode !== 'split') return mode;
  if (item.category === 'staple') {
    return index % 2 === 0 ? 'lunch' : 'dinner';
  }
  if (item.category === 'meat_egg') {
    return index === 0 ? 'breakfast' : index % 2 === 1 ? 'lunch' : 'dinner';
  }
  return index % 2 === 0 ? 'lunch' : 'dinner';
}

export const AutoPlanCard: React.FC<AutoPlanCardProps> = ({
  logDate,
  targets,
  consumed,
  weightKg,
  weightUpdatedTick = 0,
  onCloseModal,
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
    addMealLogsBatch,
    saveDailyPlan,
    markDailyPlanConfirmed,
    setActiveTab,
    openMasterCatalog,
    showToast,
  } = useApp();

  const [planBasis, setPlanBasis] = useState<'total' | 'remaining'>('total');
  const [singleMeal, setSingleMeal] = useState<MealType>('lunch');
  const [batchMealMode, setBatchMealMode] = useState<'split' | MealType>('split');
  const [confirmPanelOpen, setConfirmPanelOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const [variantIndex, setVariantIndex] = useState(0);
  const [recipePlan, setRecipePlan] = useState<DailyRecipePlan | null>(null);
  const [generatingRecipes, setGeneratingRecipes] = useState(false);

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

  const nonZeroAllocations = useMemo(
    () => plan.allocations.filter((a) => a.amountG > 0),
    [plan.allocations]
  );

  const projectedAfterPlan = Math.round(
    consumed.caloriesKcal + plan.totals.caloriesKcal
  );
  const budgetDiffAfterPlan = Math.round(
    targets.caloriesKcal - projectedAfterPlan
  );

  const handleLockSmartFoods = async () => {
    if (smartSelection.foods.length === 0) return;
    await setPlannedFoods(smartSelection.foods.map((f) => f.id));
    showToast('已锁定当前智能搭配为「今日要吃」食材');
  };

  const handleGenerateRecipes = async () => {
    if (plan.allocations.length === 0) {
      showToast('请先搭配主食、肉蛋或蔬菜后再规划三餐菜谱', 'info');
      return;
    }

    const toPayload = (cat: 'staple' | 'meat_egg' | 'vegetable') =>
      plan.allocations
        .filter((a) => a.category === cat && a.amountG > 0)
        .map((a) => ({ name: a.food.name, amountG: a.amountG }));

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
            ? `已调用 ${res.model || 'AI 大模型'} 规划今日三餐菜谱`
            : '已生成今日三餐营养菜谱'
        );
      } else {
        setRecipePlan(buildLocalFallbackRecipes(payload));
        showToast('已生成今日三餐营养菜谱');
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

  const handleLogSingle = async (item: PlannedFoodAllocation) => {
    if (item.amountG <= 0) return;
    await addMealLog({
      logDate,
      mealType: singleMeal,
      foodId: item.food.id,
      foodNameSnapshot: item.food.name,
      amountG: item.amountG,
      servings: item.servings,
      caloriesKcal: item.caloriesKcal,
      carbsG: item.carbsG,
      proteinG: item.proteinG,
      fatG: item.fatG,
    });
  };

  const handleSaveAsPlan = () => {
    if (nonZeroAllocations.length === 0) {
      showToast('当前没有可保存的配餐项目', 'info');
      return;
    }
    saveDailyPlan({
      id: `${logDate}-${Date.now()}`,
      logDate,
      savedAt: new Date().toISOString(),
      source: dietPlanSource,
      basis: planBasis,
      allocations: nonZeroAllocations.map((a) => ({
        foodId: a.food.id,
        foodName: a.food.name,
        category: a.category,
        basisType: a.food.basisType,
        amountG: a.amountG,
        servings: a.servings,
        caloriesKcal: a.caloriesKcal,
        carbsG: a.carbsG,
        proteinG: a.proteinG,
        fatG: a.fatG,
      })),
      totals: plan.totals,
      confirmedMealIds: [],
      confirmedAt: null,
    });
    onCloseModal?.();
  };

  const handleConfirmBatchLog = async () => {
    if (nonZeroAllocations.length === 0) {
      showToast('当前没有可记入的非零分量食材', 'info');
      return;
    }
    setApplying(true);
    try {
      const batchPayload = nonZeroAllocations.map((item, idx) => ({
        logDate,
        mealType: assignMealForAllocation(item, idx, batchMealMode),
        foodId: item.food.id,
        foodNameSnapshot: item.food.name,
        amountG: item.amountG,
        servings: item.servings,
        caloriesKcal: item.caloriesKcal,
        carbsG: item.carbsG,
        proteinG: item.proteinG,
        fatG: item.fatG,
      }));
      const modeText =
        batchMealMode === 'split'
          ? '早/午/晚分餐'
          : MEAL_LABELS[batchMealMode];
      const created = await addMealLogsBatch(
        batchPayload,
        `已记入 ${formatDisplayDate(logDate)} ${modeText}（${batchPayload.length} 项）`
      );
      markDailyPlanConfirmed(
        logDate,
        created.map((m) => m.id)
      );
      setConfirmPanelOpen(false);
      onCloseModal?.();
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 精简头部说明与两组切换 */}
      <div className="flex flex-col gap-3 border-b border-line pb-4 lg:flex-row lg:items-center lg:justify-between">
        <p className="text-xs text-muted">
          按 <strong className="text-ink">{weightKg} kg</strong> 体重计算：主食补碳水 → 肉蛋补蛋白脂肪 → 蔬菜补充纤维（生米蒸饭 ×{riceWaterRatio}）
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <div className="segmented" role="group" aria-label="配餐食材来源">
            <button
              type="button"
              aria-pressed={dietPlanSource === 'smart'}
              onClick={() => setDietPlanSource('smart')}
            >
              按体重智能选配
            </button>
            <button
              type="button"
              aria-pressed={dietPlanSource === 'marked'}
              onClick={() => setDietPlanSource('marked')}
            >
              已标记 ({markedFoods.length})
            </button>
          </div>

          <div className="segmented" role="group" aria-label="配餐热量基准">
            <button
              type="button"
              aria-pressed={planBasis === 'total'}
              onClick={() => setPlanBasis('total')}
            >
              按今日总目标
            </button>
            <button
              type="button"
              aria-pressed={planBasis === 'remaining'}
              onClick={() => setPlanBasis('remaining')}
            >
              按剩余缺口
            </button>
          </div>
        </div>
      </div>

      {/* 智能选配操作条 */}
      {dietPlanSource === 'smart' && foods.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-accent-line bg-accent-soft px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-accent-strong">
            <span className="font-semibold">
              已从「我的饮食库」选配 {smartSelection.foods.length} 项食材
            </span>
            {weightUpdatedTick > 0 && (
              <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-white">
                已随体重重算
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!smartSelection.hasAlternatives}
              onClick={() => setVariantIndex((v) => v + 1)}
              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-accent-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-45"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              换一套
            </button>

            <button
              type="button"
              disabled={smartSelection.foods.length === 0}
              onClick={() => void handleLockSmartFoods()}
              className="inline-flex min-h-9 items-center gap-1 rounded-full bg-surface px-3 text-xs font-semibold text-accent-strong ring-1 ring-accent-line transition-colors hover:bg-accent hover:text-white disabled:opacity-45"
            >
              <Pin className="h-3.5 w-3.5" />
              锁定今日食材
            </button>

            <button
              type="button"
              onClick={() => {
                onCloseModal?.();
                setActiveTab('foods');
              }}
              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink hover:border-ink"
            >
              <Utensils className="h-3.5 w-3.5 text-accent" />
              饮食库
            </button>

            {smartSelection.missingCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  onCloseModal?.();
                  openMasterCatalog(cat);
                }}
                className="inline-flex min-h-9 items-center gap-1 rounded-full bg-carbs px-3 text-xs font-semibold text-white hover:bg-carbs-strong"
              >
                拉取{FOOD_CATEGORY_LABELS[cat]}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 「我的饮食库」为空 或 「仅用已标记」且无标记食材时的引导 */}
      {foods.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong bg-subtle p-5 text-center">
          <p className="text-sm font-semibold text-ink">
            「我的饮食库」中还没有食材
          </p>
          <p className="mt-1 text-xs text-muted">
            可以从「食物热量总库」勾选常见主食、肉蛋、蔬菜一键拉取
          </p>
          <button
            type="button"
            onClick={() => {
              onCloseModal?.();
              openMasterCatalog('all');
            }}
            className="btn btn-primary btn-sm mt-3"
          >
            打开食物热量总库
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : dietPlanSource === 'marked' && markedFoods.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong bg-subtle p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs font-medium text-ink">
              尚未标记「今日要吃」的食材，点选下方快捷食材或切回智能选配：
            </p>
            <button
              type="button"
              onClick={() => setDietPlanSource('smart')}
              className="btn btn-primary btn-sm shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              切回智能选配
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {foods.slice(0, 9).map((food) => (
              <button
                key={food.id}
                type="button"
                onClick={() => void togglePlannedFood(food.id)}
                className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink hover:border-accent hover:text-accent"
              >
                <Plus className="h-3 w-3" />
                {food.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                onCloseModal?.();
                setActiveTab('foods');
              }}
              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-accent-line bg-surface px-3.5 text-xs font-semibold text-accent hover:bg-accent-soft"
            >
              打开饮食库
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {dietPlanSource === 'smart' &&
            smartSelection.skippedAbnormal.length > 0 && (
              <div className="flex items-start gap-2 rounded-2xl border border-carbs/30 bg-subtle px-3.5 py-2.5 text-xs text-carbs-strong">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  已跳过每 100g 营养素异常的「
                  {smartSelection.skippedAbnormal.map((f) => f.name).join('、')}
                  」，可在饮食库核对或从总库重新拉取。
                </span>
              </div>
            )}

          {/* 单项快速记入餐别选择器（显式标注，避免盲记午餐） */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-subtle px-3.5 py-2 text-xs">
            <span className="font-medium text-muted">
              点击下方单项「记入」时，将写入{' '}
              <strong className="text-ink">{formatDisplayDate(logDate)}</strong>{' '}
              的：
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(MEAL_LABELS) as MealType[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSingleMeal(m)}
                  className={`min-h-8 rounded-full px-2.5 text-xs font-semibold transition-colors ${
                    singleMeal === m
                      ? 'bg-accent text-white'
                      : 'border border-line bg-surface text-ink hover:border-ink'
                  }`}
                >
                  {MEAL_LABELS[m]}
                </button>
              ))}
            </div>
          </div>

          {/* ① 主食类 -> ② 肉蛋类 -> ③ 蔬菜类 */}
          <div className="grid gap-3 lg:grid-cols-3">
            {plan.steps.map((step) => {
              const st = STEP_STYLE[step.priority];
              const statusBadge =
                step.status === 'met'
                  ? '已配齐'
                  : step.status === 'missing_food'
                    ? '待补充食材'
                    : step.status === 'under'
                      ? '待补足'
                      : '略偏高';

              return (
                <div
                  key={step.priority}
                  className={`flex flex-col rounded-2xl border p-4 ${st.ring}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.badge}`}
                    >
                      {step.label}
                    </span>
                    <span className="text-xs font-medium text-muted">
                      {statusBadge}
                    </span>
                  </div>

                  <div className="mt-2.5 border-b border-line/80 pb-2.5">
                    <div className="num text-sm font-bold text-ink">
                      {step.plannedText}
                    </div>
                    <div className="num mt-0.5 text-xs text-muted">
                      {step.targetText}
                    </div>
                  </div>

                  <div className="mt-3 flex-1 space-y-2">
                    {step.allocations.length === 0 ? (
                      <div className="space-y-2 rounded-xl border border-dashed border-line-strong bg-surface/80 p-3 text-center">
                        <p className="text-xs text-muted">
                          暂无「{FOOD_CATEGORY_LABELS[step.category]}」食材
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            onCloseModal?.();
                            openMasterCatalog(step.category);
                          }}
                          className="inline-flex min-h-9 items-center gap-1 rounded-full bg-accent-soft px-3 text-xs font-semibold text-accent-strong hover:bg-accent hover:text-white"
                        >
                          去总库拉取{FOOD_CATEGORY_LABELS[step.category]}
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      step.allocations.map((item) => {
                        const rawRiceInfo =
                          item.category === 'staple' &&
                          isRawRiceFood(item.food) &&
                          item.amountG > 0
                            ? calculateSteamedRice(item.amountG, riceWaterRatio)
                            : null;

                        return (
                          <div
                            key={item.food.id}
                            className="rounded-xl bg-surface px-3 py-2.5 ring-1 ring-line"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="truncate text-xs font-semibold text-ink">
                                  {item.food.name}
                                </div>
                                <div className="num mt-0.5 text-xs text-muted">
                                  碳 {item.carbsG}g · 蛋 {item.proteinG}g · 脂{' '}
                                  {item.fatG}g
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <span className={`num text-xs font-bold ${st.accent}`}>
                                  {item.servings !== null
                                    ? `${item.servings}份 (${item.amountG}g)`
                                    : item.food.basisType === 'per_100ml'
                                      ? `${item.amountG} mL`
                                      : `${item.amountG} g`}
                                </span>
                                {item.amountG > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => void handleLogSingle(item)}
                                    className="min-h-8 rounded-full border border-line bg-subtle px-2.5 text-xs font-semibold text-ink transition-colors hover:border-accent hover:text-accent"
                                  >
                                    记入{MEAL_LABELS[singleMeal]}
                                  </button>
                                )}
                              </div>
                            </div>

                            {rawRiceInfo && (
                              <div className="mt-1.5 rounded-lg border border-carbs/25 bg-subtle px-2.5 py-1 text-xs text-carbs-strong">
                                🍚 蒸米 (×{rawRiceInfo.ratio})：加水{' '}
                                <strong>{rawRiceInfo.waterG}g</strong> · 熟米饭约{' '}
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

          {plan.notices.length > 0 && (
            <div className="space-y-1.5 rounded-2xl border border-carbs/30 bg-subtle px-3.5 py-2.5 text-xs text-carbs-strong">
              {plan.notices.map((notice, idx) => (
                <div key={idx} className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{notice}</span>
                </div>
              ))}
            </div>
          )}

          {/* 方案预计合计 + 预算差额提示（明确未写入记录） */}
          <div className="space-y-3 rounded-2xl border border-line bg-subtle p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="num flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink">
                <span className="inline-flex items-center gap-1.5 font-bold text-ink">
                  <ClipboardList className="h-4 w-4 text-accent" />
                  方案预计合计：{plan.totals.caloriesKcal} kcal
                </span>
                <span>碳水 {plan.totals.carbsG}g</span>
                <span>蛋白 {plan.totals.proteinG}g</span>
                <span>脂肪 {plan.totals.fatG}g</span>
              </div>

              <span
                className={`num text-xs font-semibold ${
                  budgetDiffAfterPlan < 0
                    ? 'text-protein-strong'
                    : 'text-accent-strong'
                }`}
              >
                {budgetDiffAfterPlan >= 0
                  ? `记入后预计还可吃 ${budgetDiffAfterPlan} kcal`
                  : `记入后将超出当日预算 ${Math.abs(budgetDiffAfterPlan)} kcal`}
              </span>
            </div>

            {budgetDiffAfterPlan < 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-protein/30 bg-protein-soft px-3 py-2 text-xs font-medium text-protein-strong">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="num">
                  若将本方案全部记入 {formatDisplayDate(logDate)}，全天总热量将达{' '}
                  {projectedAfterPlan} kcal，超出预算 {Math.abs(budgetDiffAfterPlan)}{' '}
                  kcal（当前已吃 {Math.round(consumed.caloriesKcal)} kcal）。建议切到「按剩余缺口」重算，或先保存计划再按实际吃下的份量记入。
                </span>
              </div>
            )}

            {/* 主操作：区分「菜谱」「保存计划」与「确认已吃并记入」 */}
            <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                disabled={generatingRecipes || plan.allocations.length === 0}
                onClick={() => void handleGenerateRecipes()}
                className="btn btn-secondary btn-sm"
              >
                {generatingRecipes ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ChefHat className="h-3.5 w-3.5 text-carbs" />
                )}
                {generatingRecipes
                  ? '正在规划菜谱...'
                  : recipePlan
                    ? '重新生成三餐菜谱'
                    : '生成三餐菜谱与做法'}
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={nonZeroAllocations.length === 0}
                  onClick={handleSaveAsPlan}
                  className="btn btn-secondary btn-sm"
                >
                  保存为今日计划
                </button>
                <button
                  type="button"
                  disabled={nonZeroAllocations.length === 0}
                  onClick={() => setConfirmPanelOpen((v) => !v)}
                  className="btn btn-primary btn-sm"
                >
                  <Check className="h-3.5 w-3.5" />
                  确认已吃并记入
                </button>
              </div>
            </div>

            {/* 记入前确认面板：显式展示日期、餐别、总量与预算差额 */}
            {confirmPanelOpen && (
              <div className="space-y-3 rounded-2xl border border-accent-line bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-bold text-ink">
                    确认记入 {formatDisplayDate(logDate)} · 共{' '}
                    {nonZeroAllocations.length} 项（{plan.totals.caloriesKcal}{' '}
                    kcal）
                  </div>
                  <div
                    className={`num text-xs font-semibold ${
                      budgetDiffAfterPlan < 0
                        ? 'text-protein'
                        : 'text-accent'
                    }`}
                  >
                    {budgetDiffAfterPlan >= 0
                      ? `记入后剩余 ${budgetDiffAfterPlan} kcal`
                      : `将超出预算 ${Math.abs(budgetDiffAfterPlan)} kcal`}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-medium text-muted">
                    选择记入餐别（默认分摊到早 / 午 / 晚，避免单餐堆积）
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBatchMealMode('split')}
                      className={`min-h-9 rounded-full px-3 text-xs font-semibold transition-colors ${
                        batchMealMode === 'split'
                          ? 'bg-accent text-white'
                          : 'border border-line bg-subtle text-ink'
                      }`}
                    >
                      按早 / 午 / 晚分餐记入
                    </button>
                    {(Object.keys(MEAL_LABELS) as MealType[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setBatchMealMode(m)}
                        className={`min-h-9 rounded-full px-3 text-xs font-semibold transition-colors ${
                          batchMealMode === m
                            ? 'bg-accent text-white'
                            : 'border border-line bg-subtle text-ink'
                        }`}
                      >
                        全部记入{MEAL_LABELS[m]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="num text-xs text-muted">
                  碳水 {plan.totals.carbsG}g · 蛋白质 {plan.totals.proteinG}g ·
                  脂肪 {plan.totals.fatG}g（记入后可在提示栏一键撤销）
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmPanelOpen(false)}
                    className="btn btn-secondary btn-sm"
                  >
                    返回修改
                  </button>
                  <button
                    type="button"
                    disabled={applying}
                    onClick={() => void handleConfirmBatchLog()}
                    className="btn btn-primary btn-sm"
                  >
                    {applying ? '记入中...' : '确认记入已吃'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* AI 今日一日三餐菜名与做法规划区 */}
          {recipePlan && (
            <div className="space-y-3 rounded-2xl border border-line bg-subtle p-4">
              <div className="flex flex-wrap items-center gap-2">
                <ChefHat className="h-4 w-4 text-carbs" />
                <h3 className="text-sm font-bold text-ink">
                  今日一日三餐菜谱与做法
                </h3>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    recipePlan.source === 'ai'
                      ? 'bg-accent-soft text-accent-strong'
                      : 'bg-carbs/15 text-carbs-strong'
                  }`}
                >
                  {recipePlan.source === 'ai'
                    ? `AI 规划 · ${recipePlan.model || 'qwen'}`
                    : '内置家常减脂菜谱'}
                </span>
              </div>

              <p className="text-xs text-muted">{recipePlan.summary}</p>
              {recipePlan.fallbackReason && (
                <p className="text-xs text-carbs-strong">
                  说明：{recipePlan.fallbackReason}
                </p>
              )}

              <div className="grid gap-3 lg:grid-cols-3">
                {recipePlan.meals.map((meal) => (
                  <div
                    key={meal.mealType}
                    className="flex flex-col rounded-2xl border border-line bg-surface p-3.5"
                  >
                    <div className="border-b border-line pb-2">
                      <div className="text-xs font-bold text-ink">
                        {MEAL_LABELS[meal.mealType]} · {meal.mealName}
                      </div>
                      {meal.riceNote && (
                        <div className="mt-1 rounded-lg bg-subtle px-2 py-1 text-xs text-carbs-strong">
                          🍚 {meal.riceNote}
                        </div>
                      )}
                    </div>

                    <div className="mt-2.5 space-y-3">
                      {meal.dishes.map((dish, idx) => (
                        <div key={idx} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-ink">
                              {dish.name}
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-0.5 text-xs text-muted">
                              <Clock className="h-3 w-3" />
                              {dish.prepMinutes} 分钟
                            </span>
                          </div>

                          {dish.ingredients.length > 0 && (
                            <div className="text-xs font-medium text-accent-strong">
                              用料：{dish.ingredients.join(' · ')}
                            </div>
                          )}

                          <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-muted">
                            {dish.steps.map((stepText, sIdx) => (
                              <li key={sIdx}>{stepText}</li>
                            ))}
                          </ol>

                          {dish.tips && (
                            <div className="text-xs text-carbs-strong">
                              💡 {dish.tips}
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
    </div>
  );
};
