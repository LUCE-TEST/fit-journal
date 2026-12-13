import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Plus,
  Sparkles,
  Utensils,
} from 'lucide-react';
import {
  calculatePriorityMealPlan,
  type PlannedFoodAllocation,
} from '../../lib/diet/autoPlanner';
import { useApp } from '../../store/AppContext';
import {
  MEAL_LABELS,
  type MacroTargets,
  type MealType,
} from '../../types/domain';

interface AutoPlanCardProps {
  logDate: string;
  targets: MacroTargets;
  consumed: MacroTargets;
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
    badge: 'bg-[#8C7A6B]/15 text-[#665649]',
    accent: 'text-[#8C7A6B]',
    ring: 'border-[#E8E0D5] bg-[#FAF7F2]',
  },
};

export const AutoPlanCard: React.FC<AutoPlanCardProps> = ({
  logDate,
  targets,
  consumed,
}) => {
  const {
    foods,
    profile,
    togglePlannedFood,
    addMealLog,
    setActiveTab,
    showToast,
  } = useApp();

  const [planBasis, setPlanBasis] = useState<'total' | 'remaining'>('total');
  const [targetMeal, setTargetMeal] = useState<MealType>('lunch');
  const [applying, setApplying] = useState(false);

  const markedSet = useMemo(
    () => new Set(profile.plannedFoodIds ?? []),
    [profile.plannedFoodIds]
  );

  const selectedFoods = useMemo(
    () => foods.filter((f) => markedSet.has(f.id)),
    [foods, markedSet]
  );

  const effectiveTargets: MacroTargets = useMemo(() => {
    if (planBasis === 'total') return targets;
    const carbsG = Math.max(0, Math.round((targets.carbsG - consumed.carbsG) * 10) / 10);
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
    () => calculatePriorityMealPlan(selectedFoods, effectiveTargets),
    [effectiveTargets, selectedFoods]
  );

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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#5C7C5E]" />
            <h2 className="text-base font-semibold text-[#2D2823]">
              智能配餐计算（① 碳水优先 → ② 蛋白质 → ③ 脂肪）
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#7A7066]">
            从食物热量库中标记「今日要吃」的食材，系统按顺序自动算出各食材应吃重量
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            {selectedFoods.length > 0
              ? `调整食材 (${selectedFoods.length})`
              : '去食物库标记'}
          </button>
        </div>
      </div>

      {selectedFoods.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-[#D8CEC0] bg-[#F8F5F0]/75 p-4">
          <p className="text-xs font-medium text-[#2D2823]">
            尚未标记今天要吃的食材，可以直接点选下方快捷食材或前往食物库挑选：
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {foods.slice(0, 8).map((food) => (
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
              className="inline-flex items-center gap-1 rounded-full bg-[#5C7C5E] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#4E6B50]"
            >
              打开食物热量库
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* 严格按 1. 碳水 -> 2. 蛋白质 -> 3. 脂肪 依次展示 */}
          <div className="grid gap-3 lg:grid-cols-3">
            {plan.steps.map((step) => {
              const st = STEP_STYLE[step.priority];
              const statusBadge =
                step.status === 'met'
                  ? '已达标'
                  : step.status === 'missing_food'
                    ? '未选食材'
                    : step.status === 'under'
                      ? '略偏低'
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
                      {step.priority}. {step.label}
                    </span>
                    <span className="text-[11px] font-medium text-[#7A7066]">
                      {statusBadge}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-baseline justify-between border-b border-[#E8E0D5]/80 pb-2.5">
                    <div>
                      <span className="text-lg font-bold text-[#2D2823]">
                        {step.plannedG}g
                      </span>
                      <span className="ml-1 text-xs text-[#7A7066]">
                        / 目标 {step.targetG}g
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex-1 space-y-2">
                    {step.allocations.length === 0 ? (
                      <p className="text-xs text-[#7A7066]">
                        未标记此类主力食材
                      </p>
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

          {/* 提示说明 */}
          {plan.notices.length > 0 && (
            <div className="space-y-1 rounded-2xl border border-[#C98A3E]/30 bg-[#C98A3E]/8 px-3.5 py-2.5 text-xs text-[#7D531E]">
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
