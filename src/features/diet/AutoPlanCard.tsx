import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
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
import { useApp } from '../../store/AppContext';
import {
  FOOD_CATEGORY_LABELS,
  MEAL_LABELS,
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
    const fatG = Math.max(
      0,
      Math.round((targets.fatG - consumed.fatG) * 10) / 10
    );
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
            当前按 <span className="font-semibold text-[#2D2823]">{weightKg} kg</span> 体重目标，从「我的饮食库」优先用主食满足碳水后，再用肉蛋类和蔬菜类补充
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
                      step.allocations.map((item) => (
                        <div
                          key={item.food.id}
                          className="flex items-center justify-between gap-2 rounded-xl bg-white/90 px-3 py-2 ring-1 ring-[#E8E0D5]"
                        >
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
                      ))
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
              <select
                aria-label="选择记入餐次"
                value={targetMeal}
                onChange={(e) => setTargetMeal(e.target.value as MealType)}
                className="rounded-xl border border-[#E8E0D5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#2D2823] outline-none"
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
        </div>
      )}
    </section>
  );
};
