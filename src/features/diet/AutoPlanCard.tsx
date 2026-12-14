import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Loader2,
  Pin,
  Plus,
  RefreshCw,
  Sparkles,
  Utensils,
} from 'lucide-react';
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
}

const STEP_STYLE: Record<
  1 | 2 | 3,
  { badge: string; accent: string; ring: string }
> = {
  1: {
    badge: 'bg-[#C98A3E]/15 text-[#9F6824]',
    accent: 'text-[#C98A3E]',
    ring: 'border-[#C98A3E]/30 bg-[#FFFBF5]',
  },
  2: {
    badge: 'bg-[#B85D43]/15 text-[#98422B]',
    accent: 'text-[#B85D43]',
    ring: 'border-[#B85D43]/30 bg-[#FDF7F5]',
  },
  3: {
    badge: 'bg-[#5C7C5E]/15 text-[#3F5D41]',
    accent: 'text-[#5C7C5E]',
    ring: 'border-[#5C7C5E]/30 bg-[#F4F8F4]',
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
    summary: `本机离线模式下已根据 ${s1.name}、${m1.name}、${v1.name} 为你生成三餐家常减脂搭配与做法（登录阿里云端账号可调用大模型定制更多变式菜谱）。`,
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

export const AutoPlanCard: React.FC<AutoPlanCardProps> = ({
  logDate,
  targets,
  consumed,
  weightKg,
  weightUpdatedTick = 0,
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
    setActiveTab,
    openMasterCatalog,
    showToast,
  } = useApp();

  const [planBasis, setPlanBasis] = useState<'total' | 'remaining'>('total');
  const [targetMeal, setTargetMeal] = useState<MealType>('lunch');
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

  // 当用户输入或更新当日体重后，若尚未标记食材则自动切换/保持为智能选配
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
      mealType: targetMeal,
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

  const handleApplyAll = async () => {
    const nonZero = plan.allocations.filter((a) => a.amountG > 0);
    if (nonZero.length === 0) {
      showToast('当前没有可记入的非零分量食材', 'info');
      return;
    }
    setApplying(true);
    try {
      for (const item of nonZero) {
        await addMealLog({
          logDate,
          mealType: targetMeal,
          foodId: item.food.id,
          foodNameSnapshot: item.food.name,
          amountG: item.amountG,
          servings: item.servings,
          caloriesKcal: item.caloriesKcal,
          carbsG: item.carbsG,
          proteinG: item.proteinG,
          fatG: item.fatG,
        });
      }
      showToast(`已将 ${nonZero.length} 项配餐记入${MEAL_LABELS[targetMeal]}`);
    } finally {
      setApplying(false);
    }
  };

  return (
    <section className="rounded-3xl border border-[#E8E0D5] bg-white p-5 shadow-2xs sm:p-6">
      {/* 标题与切换控制栏 */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#5C7C5E]" />
            <h2 className="text-base font-semibold text-[#2D2823]">
              智能配餐计算（① 主食吃够碳水 → ② 肉蛋类填充 → ③ 蔬菜类补充）
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#7A7066]">
            当前按 <span className="font-semibold text-[#2D2823]">{weightKg} kg</span> 体重目标，从「我的饮食库」优先用主食满足碳水后，再用肉蛋类和蔬菜类补充（生米蒸饭系数 ×{riceWaterRatio}）
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 食材来源切换：智能选配 vs 仅用已标记 */}
          <div className="inline-flex rounded-xl bg-[#F3EDE4] p-1">
            <button
              type="button"
              onClick={() => setDietPlanSource('smart')}
              className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                dietPlanSource === 'smart'
                  ? 'bg-white text-[#2D2823] shadow-2xs'
                  : 'text-[#7A7066]'
              }`}
            >
              ✨ 按体重智能选配
            </button>
            <button
              type="button"
              onClick={() => setDietPlanSource('marked')}
              className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                dietPlanSource === 'marked'
                  ? 'bg-white text-[#2D2823] shadow-2xs'
                  : 'text-[#7A7066]'
              }`}
            >
              ✓ 仅用已标记 ({markedFoods.length})
            </button>
          </div>

          <div className="inline-flex rounded-xl bg-[#F3EDE4] p-1">
            <button
              type="button"
              onClick={() => setPlanBasis('total')}
              className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                planBasis === 'total'
                  ? 'bg-white text-[#2D2823] shadow-2xs'
                  : 'text-[#7A7066]'
              }`}
            >
              按今日总目标
            </button>
            <button
              type="button"
              onClick={() => setPlanBasis('remaining')}
              className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                planBasis === 'remaining'
                  ? 'bg-white text-[#2D2823] shadow-2xs'
                  : 'text-[#7A7066]'
              }`}
            >
              按当前剩余缺口
            </button>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('foods')}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-1.5 text-xs font-medium text-[#2D2823] hover:bg-[#F3EDE4]"
          >
            <Utensils className="h-3.5 w-3.5 text-[#5C7C5E]" />
            管理我的饮食库
          </button>
        </div>
      </div>

      {/* 智能选配操作条 */}
      {dietPlanSource === 'smart' && foods.length > 0 && (
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#5C7C5E]/25 bg-[#F4F8F4] px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#3F5D41]">
            <span className="font-medium">
              已按 {weightKg} kg 目标从「我的饮食库」智能搭配 {smartSelection.foods.length} 项食材
            </span>
            {weightUpdatedTick > 0 && (
              <span className="rounded-full bg-[#5C7C5E] px-2 py-0.5 text-[10px] font-medium text-white">
                体重已更新并重算
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!smartSelection.hasAlternatives}
              onClick={() => setVariantIndex((v) => v + 1)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#D4DFD4] bg-white px-3 py-1.5 text-xs font-medium text-[#2D2823] transition hover:border-[#5C7C5E] hover:text-[#5C7C5E] disabled:opacity-45"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              换一套搭配
            </button>

            <button
              type="button"
              disabled={smartSelection.foods.length === 0}
              onClick={() => void handleLockSmartFoods()}
              className="inline-flex items-center gap-1 rounded-xl bg-[#5C7C5E]/12 px-3 py-1.5 text-xs font-medium text-[#3F5D41] transition hover:bg-[#5C7C5E]/20 disabled:opacity-45"
            >
              <Pin className="h-3.5 w-3.5" />
              锁定为今日食材
            </button>

            {smartSelection.missingCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => openMasterCatalog(cat)}
                className="inline-flex items-center gap-1 rounded-xl bg-[#C98A3E] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#B27732]"
              >
                去总库拉取{FOOD_CATEGORY_LABELS[cat]}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 「我的饮食库」为空 或 「仅用已标记」且无标记食材时的引导 */}
      {foods.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-[#D8CEC0] bg-[#F8F5F0]/75 p-5 text-center">
          <p className="text-sm font-medium text-[#2D2823]">
            「我的饮食库」中还没有食材
          </p>
          <p className="mt-1 text-xs text-[#7A7066]">
            可以从「食物热量总库」直接勾选常见主食、肉蛋、蔬菜一键拉取到你的饮食库
          </p>
          <button
            type="button"
            onClick={() => openMasterCatalog('all')}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#5C7C5E] px-4 py-2 text-xs font-medium text-white hover:bg-[#4E6B50]"
          >
            打开食物热量总库
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : dietPlanSource === 'marked' && markedFoods.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-[#D8CEC0] bg-[#F8F5F0]/75 p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs font-medium text-[#2D2823]">
              你尚未在「我的饮食库」标记「今日要吃」的食材，可以直接点选下方快捷食材或切换回智能选配：
            </p>
            <button
              type="button"
              onClick={() => setDietPlanSource('smart')}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#5C7C5E] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#4E6B50]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              切回按体重智能选配
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {foods.slice(0, 9).map((food) => (
              <button
                key={food.id}
                type="button"
                onClick={() => void togglePlannedFood(food.id)}
                className="inline-flex items-center gap-1 rounded-full border border-[#E8E0D5] bg-white px-3 py-1.5 text-xs font-medium text-[#2D2823] transition hover:border-[#5C7C5E] hover:text-[#5C7C5E]"
              >
                <Plus className="h-3 w-3" />
                {food.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setActiveTab('foods')}
              className="inline-flex items-center gap-1 rounded-full border border-[#5C7C5E]/40 bg-white px-3.5 py-1.5 text-xs font-medium text-[#5C7C5E] hover:bg-[#F4F8F4]"
            >
              打开我的饮食库
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* 若智能选配跳过了数值异常的食物，温和提示 */}
          {dietPlanSource === 'smart' &&
            smartSelection.skippedAbnormal.length > 0 && (
              <div className="flex items-start gap-2 rounded-2xl border border-[#C98A3E]/30 bg-[#C98A3E]/8 px-3.5 py-2.5 text-xs text-[#7D531E]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  智能选配已自动跳过每 100g 营养素异常的「
                  {smartSelection.skippedAbnormal.map((f) => f.name).join('、')}
                  」，建议在「我的饮食库」核对或从热量总库重新拉取标准值。
                </span>
              </div>
            )}

          {/* 严格按 ① 主食类 -> ② 肉蛋类 -> ③ 蔬菜类 展示 */}
          <div className="grid gap-3 lg:grid-cols-3">
            {plan.steps.map((step) => {
              const st = STEP_STYLE[step.priority];
              const statusBadge =
                step.status === 'met'
                  ? '已匹配'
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
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${st.badge}`}
                    >
                      {step.label}
                    </span>
                    <span className="text-[11px] font-medium text-[#7A7066]">
                      {statusBadge}
                    </span>
                  </div>

                  <div className="mt-2.5 border-b border-[#E8E0D5]/80 pb-2.5">
                    <div className="text-sm font-bold text-[#2D2823]">
                      {step.plannedText}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#7A7066]">
                      {step.targetText}
                    </div>
                  </div>

                  <div className="mt-3 flex-1 space-y-2">
                    {step.allocations.length === 0 ? (
                      <div className="space-y-2 rounded-xl border border-dashed border-[#D8CEC0] bg-white/60 p-3 text-center">
                        <p className="text-xs text-[#7A7066]">
                          当前方案中暂无「{FOOD_CATEGORY_LABELS[step.category]}」食材
                        </p>
                        <button
                          type="button"
                          onClick={() => openMasterCatalog(step.category)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#5C7C5E]/12 px-2.5 py-1 text-[11px] font-medium text-[#3F5D41] hover:bg-[#5C7C5E]/20"
                        >
                          去热量总库拉取{FOOD_CATEGORY_LABELS[step.category]}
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
                            className="rounded-xl bg-white/90 px-3 py-2 ring-1 ring-[#E8E0D5]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="truncate text-xs font-semibold text-[#2D2823]">
                                  {item.food.name}
                                </div>
                                <div className="mt-0.5 text-[10px] text-[#7A7066]">
                                  碳 {item.carbsG}g · 蛋 {item.proteinG}g · 脂{' '}
                                  {item.fatG}g
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <span className={`text-xs font-bold ${st.accent}`}>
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
                                    title={`单独记入${MEAL_LABELS[targetMeal]}`}
                                    className="rounded-lg bg-[#5C7C5E]/12 px-2 py-1 text-[10px] font-medium text-[#5C7C5E] hover:bg-[#5C7C5E]/20"
                                  >
                                    记入
                                  </button>
                                )}
                              </div>
                            </div>

                            {rawRiceInfo && (
                              <div className="mt-1.5 rounded-lg border border-[#C98A3E]/25 bg-[#FFFBF5] px-2.5 py-1 text-[11px] text-[#9F6824]">
                                🍚 蒸米公式 (×{rawRiceInfo.ratio}，仅生米有效)：需加水{' '}
                                <strong>{rawRiceInfo.waterG}g</strong> · 熟米饭重约{' '}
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

          {/* 提示与异常校验说明 */}
          {plan.notices.length > 0 && (
            <div className="space-y-1.5 rounded-2xl border border-[#C98A3E]/30 bg-[#C98A3E]/8 px-3.5 py-2.5 text-xs text-[#7D531E]">
              {plan.notices.map((notice, idx) => (
                <div key={idx} className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{notice}</span>
                </div>
              ))}
            </div>
          )}

          {/* 合计与一键记入 */}
          <div className="flex flex-col gap-3 rounded-2xl bg-[#F8F5F0] p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#2D2823]">
              <span className="inline-flex items-center gap-1 font-semibold text-[#5C7C5E]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                配餐合计：{plan.totals.caloriesKcal} kcal
              </span>
              <span>碳水 {plan.totals.carbsG}g</span>
              <span>蛋白 {plan.totals.proteinG}g</span>
              <span>脂肪 {plan.totals.fatG}g</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={generatingRecipes || plan.allocations.length === 0}
                onClick={() => void handleGenerateRecipes()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#C98A3E]/40 bg-white px-3.5 py-2 text-xs font-semibold text-[#9F6824] transition hover:bg-[#FFFBF5] disabled:opacity-50"
              >
                {generatingRecipes ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ChefHat className="h-3.5 w-3.5" />
                )}
                {generatingRecipes
                  ? 'AI 规划三餐做法中...'
                  : recipePlan
                    ? '重新规划三餐菜谱'
                    : 'AI 规划今日三餐菜谱与做法'}
              </button>

              <select
                aria-label="选择记入餐次"
                value={targetMeal}
                onChange={(e) => setTargetMeal(e.target.value as MealType)}
                className="rounded-xl border border-[#E8E0D5] bg-white px-2.5 py-2 text-xs font-medium text-[#2D2823] outline-none"
              >
                {(Object.keys(MEAL_LABELS) as MealType[]).map((m) => (
                  <option key={m} value={m}>
                    记入{MEAL_LABELS[m]}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={applying}
                onClick={() => void handleApplyAll()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C7C5E] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#4E6B50] disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                {applying ? '记入中...' : '一键全部记入饮食'}
              </button>
            </div>
          </div>

          {/* AI 今日一日三餐菜名与做法规划区 */}
          {recipePlan && (
            <div className="space-y-3 rounded-2xl border border-[#E8E0D5] bg-[#FAF7F2] p-4">
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <ChefHat className="h-4 w-4 text-[#C98A3E]" />
                  <h3 className="text-sm font-semibold text-[#2D2823]">
                    今日一日三餐菜谱与做法
                  </h3>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      recipePlan.source === 'ai'
                        ? 'bg-[#5C7C5E]/15 text-[#3F5D41]'
                        : 'bg-[#C98A3E]/15 text-[#9F6824]'
                    }`}
                  >
                    {recipePlan.source === 'ai'
                      ? `AI 大模型规划 · ${recipePlan.model || 'qwen'}`
                      : '内置家常减脂菜谱'}
                  </span>
                </div>
              </div>

              <p className="text-xs text-[#7A7066]">{recipePlan.summary}</p>
              {recipePlan.fallbackReason && (
                <p className="text-[11px] text-[#9F6824]">
                  说明：{recipePlan.fallbackReason}
                </p>
              )}

              <div className="grid gap-3 lg:grid-cols-3">
                {recipePlan.meals.map((meal) => (
                  <div
                    key={meal.mealType}
                    className="flex flex-col rounded-2xl border border-[#E8E0D5] bg-white p-3.5"
                  >
                    <div className="border-b border-[#E8E0D5] pb-2">
                      <div className="text-xs font-bold text-[#2D2823]">
                        {MEAL_LABELS[meal.mealType]} · {meal.mealName}
                      </div>
                      {meal.riceNote && (
                        <div className="mt-1 rounded-lg bg-[#FFFBF5] px-2 py-1 text-[11px] text-[#9F6824]">
                          🍚 {meal.riceNote}
                        </div>
                      )}
                    </div>

                    <div className="mt-2.5 space-y-3">
                      {meal.dishes.map((dish, idx) => (
                        <div key={idx} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#2D2823]">
                              {dish.name}
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] text-[#7A7066]">
                              <Clock className="h-3 w-3" />
                              {dish.prepMinutes} 分钟
                            </span>
                          </div>

                          {dish.ingredients.length > 0 && (
                            <div className="text-[11px] text-[#5C7C5E]">
                              用料：{dish.ingredients.join(' · ')}
                            </div>
                          )}

                          <ol className="list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-[#7A7066]">
                            {dish.steps.map((stepText, sIdx) => (
                              <li key={sIdx}>{stepText}</li>
                            ))}
                          </ol>

                          {dish.tips && (
                            <div className="text-[10px] text-[#9F6824]">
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
    </section>
  );
};
