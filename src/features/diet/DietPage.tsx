import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkCheck,
  Calculator,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Scale,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import { Modal } from '../../components/Modal';
import {
  formatDisplayDate,
  shiftDate,
  todayString,
} from '../../lib/date';
import {
  calculatePriorityMealPlan,
  selectSmartDailyFoods,
} from '../../lib/diet/autoPlanner';
import { DEFAULT_RICE_WATER_RATIO } from '../../lib/diet/riceFormula';
import {
  computeBudgetDelta,
  loadSavedMealPlans,
  persistSavedMealPlans,
  type SavedMealPlan,
} from '../../lib/diet/savedPlans';
import { calculateMacroTargets } from '../../lib/formula/evaluator';
import { useApp } from '../../store/AppContext';
import { MEAL_LABELS, type FoodItem, type MealType } from '../../types/domain';
import { AddMealModal } from './AddMealModal';
import { AutoPlanCard } from './AutoPlanCard';
import { FormulaModal } from './FormulaModal';
import { RecipeRecommendationPanel } from './RecipeRecommendationPanel';

function defaultMealTypeByHour(): MealType {
  const h = new Date().getHours();
  if (h < 10) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 21) return 'dinner';
  return 'snack';
}

export const DietPage: React.FC = () => {
  const {
    user,
    profile,
    foods,
    formulas,
    activeFormula,
    mealLogs,
    weightLogs,
    dietDate,
    setDietDate,
    dietPlannerOpen,
    setDietPlannerOpen,
    dietPlanSource,
    resumeMealDraft,
    clearResumeMealDraft,
    updateWeight,
    setActiveFormula,
    addMealLogBatch,
    deleteMealLog,
    showToast,
  } = useApp();

  const userStorageKey = user?.id ?? 'local-guest';
  const [savedPlans, setSavedPlans] = useState<SavedMealPlan[]>(() =>
    loadSavedMealPlans(userStorageKey)
  );
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [formulaModalOpen, setFormulaModalOpen] = useState(false);
  const [mealModalOpen, setMealModalOpen] = useState(false);
  const [mealModalType, setMealModalType] = useState<MealType>(() =>
    defaultMealTypeByHour()
  );
  const [mealModalFood, setMealModalFood] = useState<FoodItem | null>(null);
  const [mealModalSearch, setMealModalSearch] = useState('');
  const [planMealPickers, setPlanMealPickers] = useState<Record<string, MealType>>(
    {}
  );

  const [weightDraft, setWeightDraft] = useState(
    String(profile.currentWeightKg)
  );
  const [weightUpdatedTick, setWeightUpdatedTick] = useState(0);
  const plannerSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSavedPlans(loadSavedMealPlans(userStorageKey));
  }, [userStorageKey]);

  // 跨页拍照返回后自动恢复原来的日期、餐次与新食材
  useEffect(() => {
    if (!resumeMealDraft) return;
    setDietDate(resumeMealDraft.logDate);
    setMealModalType(resumeMealDraft.mealType);
    setMealModalFood(resumeMealDraft.selectedFood ?? null);
    setMealModalSearch(
      resumeMealDraft.selectedFood ? '' : resumeMealDraft.searchQuery
    );
    setMealModalOpen(true);
    clearResumeMealDraft();
  }, [clearResumeMealDraft, resumeMealDraft, setDietDate]);

  const weightForDate = useMemo(() => {
    const exact = weightLogs.find((w) => w.logDate === dietDate);
    return exact ? exact.weightKg : profile.currentWeightKg;
  }, [profile.currentWeightKg, dietDate, weightLogs]);

  const isExampleWeight = weightLogs.length === 0;

  const targets = useMemo(() => {
    if (!activeFormula) {
      return { carbsG: 130, proteinG: 117, fatG: 46, caloriesKcal: 1402 };
    }
    try {
      return calculateMacroTargets(activeFormula, weightForDate);
    } catch {
      return { carbsG: 130, proteinG: 117, fatG: 46, caloriesKcal: 1402 };
    }
  }, [activeFormula, weightForDate]);

  const dayMeals = useMemo(
    () => mealLogs.filter((m) => m.logDate === dietDate),
    [mealLogs, dietDate]
  );

  const dayPlans = useMemo(
    () => savedPlans.filter((p) => p.logDate === dietDate),
    [dietDate, savedPlans]
  );

  const consumed = useMemo(() => {
    return dayMeals.reduce(
      (acc, m) => ({
        caloriesKcal: acc.caloriesKcal + m.caloriesKcal,
        carbsG: Math.round((acc.carbsG + m.carbsG) * 10) / 10,
        proteinG: Math.round((acc.proteinG + m.proteinG) * 10) / 10,
        fatG: Math.round((acc.fatG + m.fatG) * 10) / 10,
      }),
      { caloriesKcal: 0, carbsG: 0, proteinG: 0, fatG: 0 }
    );
  }, [dayMeals]);

  const handleSaveWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(weightDraft);
    if (!Number.isFinite(num) || num < 25 || num > 300) return;
    await updateWeight(Math.round(num * 10) / 10, dietDate);
    setWeightUpdatedTick((t) => t + 1);
  };

  const openAddMeal = (mealType: MealType) => {
    setMealModalType(mealType);
    setMealModalFood(null);
    setMealModalSearch('');
    setMealModalOpen(true);
  };

  const handleTogglePlanner = () => {
    const next = !dietPlannerOpen;
    setDietPlannerOpen(next);
    if (next) {
      window.requestAnimationFrame(() => {
        plannerSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    }
  };

  const handleSavePlan = (newPlan: SavedMealPlan) => {
    setSavedPlans((prev) => {
      const next = [newPlan, ...prev];
      persistSavedMealPlans(userStorageKey, next);
      return next;
    });
  };

  const handleRemoveSavedPlan = (planId: string) => {
    setSavedPlans((prev) => {
      const next = prev.filter((p) => p.id !== planId);
      persistSavedMealPlans(userStorageKey, next);
      return next;
    });
    showToast('已移除保存的配餐计划', 'info');
  };

  const handleConfirmSavedPlan = async (saved: SavedMealPlan) => {
    const mealType = saved.mealType ?? planMealPickers[saved.id] ?? null;
    if (!mealType) {
      showToast('请先为这份计划选择要记入的餐次', 'info');
      return;
    }
    await addMealLogBatch(
      saved.items.map((item) => ({
        logDate: saved.logDate,
        mealType,
        foodId: item.foodId,
        foodNameSnapshot: item.foodName,
        amountG: item.amountG,
        servings: item.servings,
        caloriesKcal: item.caloriesKcal,
        carbsG: item.carbsG,
        proteinG: item.proteinG,
        fatG: item.fatG,
      }))
    );
    setSavedPlans((prev) => {
      const next = prev.filter((p) => p.id !== saved.id);
      persistSavedMealPlans(userStorageKey, next);
      return next;
    });
  };

  const macroRows = [
    {
      label: '碳水化合物',
      consumed: consumed.carbsG,
      target: targets.carbsG,
      color: '#C98A3E',
    },
    {
      label: '蛋白质',
      consumed: consumed.proteinG,
      target: targets.proteinG,
      color: '#B85D43',
    },
    {
      label: '脂肪',
      consumed: consumed.fatG,
      target: targets.fatG,
      color: '#8C7A6B',
    },
  ];

  const remainingBudget = useMemo(
    () => ({
      caloriesKcal: Math.round(targets.caloriesKcal - consumed.caloriesKcal),
      carbsG: Math.round((targets.carbsG - consumed.carbsG) * 10) / 10,
      proteinG: Math.round((targets.proteinG - consumed.proteinG) * 10) / 10,
      fatG: Math.round((targets.fatG - consumed.fatG) * 10) / 10,
    }),
    [consumed, targets]
  );

  const riceWaterRatio =
    activeFormula?.riceWaterRatio && activeFormula.riceWaterRatio > 0
      ? activeFormula.riceWaterRatio
      : DEFAULT_RICE_WATER_RATIO;

  const markedFoods = useMemo(() => {
    const markedSet = new Set(profile.plannedFoodIds ?? []);
    return foods.filter((f) => markedSet.has(f.id));
  }, [foods, profile.plannedFoodIds]);

  const useMarkedForRecipes =
    markedFoods.length > 0 || dietPlanSource === 'marked';

  const recipeSourceFoods = useMemo(() => {
    if (useMarkedForRecipes) return markedFoods;
    return selectSmartDailyFoods(foods, 0).foods;
  }, [foods, markedFoods, useMarkedForRecipes]);

  const recipeDailyFoods = useMemo(() => {
    if (recipeSourceFoods.length === 0) return [];
    const computed = calculatePriorityMealPlan(recipeSourceFoods, targets);
    const amountById = new Map<string, number>();
    for (const alloc of computed.allocations) {
      amountById.set(alloc.food.id, alloc.amountG);
    }
    return recipeSourceFoods.map((food) => ({
      food,
      amountG: amountById.get(food.id),
    }));
  }, [recipeSourceFoods, targets]);

  const recipeSourceLabel = useMarkedForRecipes
    ? '基于今日已标记要吃的食材'
    : '基于按体重智能选配的食材';

  const handleOpenPlannerForAi = () => {
    setDietPlannerOpen(true);
    window.requestAnimationFrame(() => {
      plannerSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  };

  const remainingKcal = remainingBudget.caloriesKcal;
  const caloriePct =
    targets.caloriesKcal > 0
      ? Math.min(100, Math.round((consumed.caloriesKcal / targets.caloriesKcal) * 100))
      : 0;
  const dateLabel = formatDisplayDate(dietDate);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 标题与日期切换同排 */}
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[22px] font-semibold tracking-tight text-[#2D2823] sm:text-2xl">
          饮食记录
        </h1>

        <div className="inline-flex shrink-0 items-center rounded-xl border border-[#E8E0D5] bg-white px-1 py-0.5">
          <button
            type="button"
            onClick={() => setDietDate(shiftDate(dietDate, -1))}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#655E55] hover:bg-[#F3EDE4] hover:text-[#2D2823]"
            aria-label="前一天"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[74px] text-center text-[13px] font-medium tabular-nums text-[#2D2823]">
            {dateLabel}
          </span>
          <button
            type="button"
            onClick={() => setDietDate(shiftDate(dietDate, 1))}
            disabled={dietDate >= todayString()}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#655E55] hover:bg-[#F3EDE4] hover:text-[#2D2823] disabled:opacity-30"
            aria-label="后一天"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 精简基准体重与目标设置入口（把两张大卡收拢为一行） */}
      <div className="flex items-center justify-between gap-2 text-[13px] text-[#655E55]">
        <div className="min-w-0 truncate">
          基准 <span className="font-semibold tabular-nums text-[#2D2823]">{weightForDate} kg</span>
          {isExampleWeight && (
            <span className="ml-1 rounded bg-[#F3EDE4] px-1.5 py-0.5 text-xs text-[#655E55]">
              示例
            </span>
          )}
          <span className="mx-1.5">·</span>
          <span>{activeFormula?.name ?? '标准减脂（均衡）'}</span>
        </div>

        <button
          type="button"
          onClick={() => {
            setWeightDraft(String(weightForDate));
            setSettingsModalOpen(true);
          }}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg px-2.5 text-[13px] font-medium text-[#3F5D41] hover:bg-[#EEF4EE]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          目标设置
        </button>
      </div>

      {/* 单层核心预算卡：突出一个剩余值 + 三行营养素 */}
      <section
        aria-label={`${dateLabel}热量与营养素预算`}
        className="rounded-2xl border border-[#E8E0D5] bg-white p-4 sm:p-5"
      >
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <div className="text-[13px] text-[#655E55]">
              {remainingKcal >= 0 ? `${dateLabel}还可吃` : `${dateLabel}已超出`}
            </div>
            <div
              className={`mt-0.5 text-[28px] font-bold leading-tight tracking-tight tabular-nums sm:text-[32px] ${
                remainingKcal >= 0 ? 'text-[#2D2823]' : 'text-[#98422B]'
              }`}
            >
              {Math.abs(remainingKcal)}{' '}
              <span className="text-sm font-medium text-[#655E55]">kcal</span>
            </div>
          </div>

          <div className="text-right tabular-nums">
            <div className="text-[13px] text-[#655E55]">
              已摄入{' '}
              <span className="font-semibold text-[#2D2823]">
                {Math.round(consumed.caloriesKcal)}
              </span>
            </div>
            <div className="text-xs text-[#655E55]">
              预算 {targets.caloriesKcal} kcal · {caloriePct}%
            </div>
          </div>
        </div>

        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#EFE8DD]">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${caloriePct}%`,
              backgroundColor: remainingKcal < 0 ? '#B85D43' : '#5C7C5E',
            }}
          />
        </div>

        {/* 三行营养素（所有宽度清晰可读，不截断公式） */}
        <div className="mt-4 space-y-3 border-t border-[#E8E0D5] pt-3.5">
          {macroRows.map((m) => {
            const pct =
              m.target > 0
                ? Math.min(100, Math.round((m.consumed / m.target) * 100))
                : 0;
            const diff = Math.round((m.target - m.consumed) * 10) / 10;
            return (
              <div key={m.label} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium text-[#2D2823]">{m.label}</span>
                  <div className="flex items-baseline gap-2.5 tabular-nums">
                    <span className="text-[13px] text-[#655E55]">
                      <strong className="font-semibold text-[#2D2823]">
                        {m.consumed}
                      </strong>{' '}
                      / {m.target} g
                    </span>
                    <span
                      className={`min-w-[68px] text-right text-[13px] font-medium ${
                        diff < 0 ? 'text-[#98422B]' : 'text-[#655E55]'
                      }`}
                    >
                      {diff >= 0 ? `剩 ${diff}g` : `超 ${Math.abs(diff)}g`}
                    </span>
                  </div>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[#EFE8DD]">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${pct}%`, backgroundColor: m.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 首屏并列等宽双主入口：「记一餐」与「智能配餐」 */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => openAddMeal(defaultMealTypeByHour())}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#5C7C5E] px-4 text-[15px] font-semibold text-white transition hover:bg-[#4E6B50]"
        >
          <Utensils className="h-4 w-4" />
          记一餐
        </button>

        <button
          type="button"
          aria-expanded={dietPlannerOpen}
          onClick={handleTogglePlanner}
          className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-4 text-[15px] font-semibold text-white transition ${
            dietPlannerOpen
              ? 'bg-[#3F5D41] ring-2 ring-[#5C7C5E]/35 ring-offset-2 ring-offset-[#F8F5F0]'
              : 'bg-[#5C7C5E] hover:bg-[#4E6B50]'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          智能配餐
        </button>
      </div>

      {/* 按需展开的智能配餐工作区 */}
      {dietPlannerOpen && (
        <div ref={plannerSectionRef}>
          <AutoPlanCard
            logDate={dietDate}
            targets={targets}
            consumed={consumed}
            weightKg={weightForDate}
            weightUpdatedTick={weightUpdatedTick}
            onSavePlan={handleSavePlan}
            onClose={() => setDietPlannerOpen(false)}
          />
        </div>
      )}

      {/* 今日菜谱推荐（基于今日已选食材 + 抖音美食收藏 16 道菜谱） */}
      <RecipeRecommendationPanel
        dailyFoods={recipeDailyFoods}
        sourceLabel={recipeSourceLabel}
        riceWaterRatio={riceWaterRatio}
        onOpenPlannerForAi={handleOpenPlannerForAi}
      />

      {/* 下方双栏：桌面端左列四餐记录、右列已保存计划；手机端依次堆叠 */}
      <div className="grid gap-4 lg:grid-cols-12 lg:items-start lg:gap-5">
        {/* 四餐记录区 */}
        <section
          aria-label={`${dateLabel}四餐记录`}
          className="divide-y divide-[#E8E0D5] rounded-2xl border border-[#E8E0D5] bg-white lg:col-span-7"
        >
          {(Object.keys(MEAL_LABELS) as MealType[]).map((mealType) => {
            const items = dayMeals.filter((m) => m.mealType === mealType);
            const mealKcal = Math.round(
              items.reduce((sum, i) => sum + i.caloriesKcal, 0)
            );

            return (
              <div key={mealType} className="p-4 sm:px-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-semibold text-[#2D2823]">
                      {MEAL_LABELS[mealType]}
                    </h2>
                    <p className="mt-0.5 text-[13px] tabular-nums text-[#655E55]">
                      {items.length > 0
                        ? `${items.length} 项 · ${mealKcal} kcal`
                        : '暂无记录'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openAddMeal(mealType)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#EEF4EE] px-3.5 text-[13px] font-medium text-[#3F5D41] transition hover:bg-[#DCE7DC]"
                  >
                    <Plus className="h-4 w-4" />
                    记一笔
                  </button>
                </div>

                {items.length > 0 && (
                  <div className="mt-3 space-y-2 border-t border-[#E8E0D5]/70 pt-3">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-[#F8F5F0] px-3 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-[#2D2823]">
                            {item.foodNameSnapshot}
                          </div>
                          <div className="mt-0.5 text-[13px] tabular-nums text-[#655E55]">
                            {item.servings !== null
                              ? `${item.servings} 份 (${item.amountG}g)`
                              : `${item.amountG}g`}{' '}
                            · 碳 {item.carbsG} · 蛋 {item.proteinG} · 脂{' '}
                            {item.fatG}g
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="text-[13px] font-semibold tabular-nums text-[#2D2823]">
                            {Math.round(item.caloriesKcal)} kcal
                          </span>
                          <button
                            type="button"
                            onClick={() => void deleteMealLog(item.id)}
                            aria-label={`删除 ${item.foodNameSnapshot}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#655E55] hover:bg-white hover:text-[#98422B]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>

        {/* 已保存计划（计划 ≠ 已吃，确认后才写入摄入） */}
        <section
          aria-label="已保存计划"
          className="rounded-2xl border border-[#E8E0D5] bg-white p-4 sm:p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookmarkCheck className="h-4 w-4 text-[#5C7C5E]" />
              <h2 className="text-[15px] font-semibold text-[#2D2823]">
                已保存计划
              </h2>
            </div>
            <span className="text-[13px] text-[#655E55]">{dateLabel}</span>
          </div>

          {dayPlans.length === 0 ? (
            <div className="mt-3 rounded-xl border border-dashed border-[#D8CEC0] bg-[#FAF7F2] p-4 text-center">
              <p className="text-[13px] text-[#655E55]">
                当天暂无待确认的配餐计划
              </p>
              <button
                type="button"
                onClick={handleTogglePlanner}
                className="mt-2.5 inline-flex min-h-[40px] items-center gap-1 rounded-xl px-3 text-[13px] font-medium text-[#3F5D41] hover:bg-[#EEF4EE]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                去生成配餐计划
              </button>
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              {dayPlans.map((saved) => {
                const delta = computeBudgetDelta(
                  saved.caloriesKcal,
                  targets.caloriesKcal,
                  consumed.caloriesKcal
                );
                const chosenMeal =
                  saved.mealType ?? planMealPickers[saved.id] ?? '';

                return (
                  <div
                    key={saved.id}
                    className="space-y-3 rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-[#2D2823]">
                          {saved.mealType
                            ? `${MEAL_LABELS[saved.mealType]}计划`
                            : '未定餐次计划'}
                          <span className="ml-2 text-[13px] font-normal tabular-nums text-[#655E55]">
                            {saved.items.length} 项 · {saved.caloriesKcal} kcal
                          </span>
                        </div>
                        <div
                          className={`mt-0.5 text-xs tabular-nums ${
                            delta.isOver
                              ? 'font-medium text-[#9A4A1C]'
                              : 'text-[#655E55]'
                          }`}
                        >
                          {delta.isOver
                            ? `比剩余额度多 ${delta.delta} kcal`
                            : `记入后还余 ${Math.abs(delta.delta)} kcal`}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveSavedPlan(saved.id)}
                        aria-label="移除该计划"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#655E55] hover:bg-white hover:text-[#98422B]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <ul className="space-y-1 border-t border-[#E8E0D5] pt-2 text-[13px] text-[#2D2823]">
                      {saved.items.map((it) => (
                        <li
                          key={it.foodId}
                          className="flex items-center justify-between gap-2 tabular-nums"
                        >
                          <span className="truncate">{it.foodName}</span>
                          <span className="shrink-0 text-[#655E55]">
                            {it.servings !== null
                              ? `${it.servings} 份 (${it.amountG}g)`
                              : `${it.amountG} g`}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {!saved.mealType && (
                      <select
                        aria-label="为已保存计划选择餐次"
                        value={chosenMeal}
                        onChange={(e) =>
                          setPlanMealPickers((prev) => ({
                            ...prev,
                            [saved.id]: e.target.value as MealType,
                          }))
                        }
                        className="min-h-[42px] w-full rounded-xl border border-[#E8E0D5] bg-white px-3 text-[13px] font-medium text-[#2D2823] outline-none focus:border-[#5C7C5E]"
                      >
                        <option value="">请选择要记入的餐次...</option>
                        {(Object.keys(MEAL_LABELS) as MealType[]).map((m) => (
                          <option key={m} value={m}>
                            {MEAL_LABELS[m]}
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      disabled={!chosenMeal}
                      onClick={() => void handleConfirmSavedPlan(saved)}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#5C7C5E] px-3 text-sm font-medium text-white transition hover:bg-[#4E6B50] disabled:opacity-45"
                    >
                      <Check className="h-4 w-4" />
                      {chosenMeal
                        ? `确认已吃并记入${MEAL_LABELS[chosenMeal]}`
                        : '先选择餐次再确认已吃'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* 目标与公式设置弹窗（收拢原首屏两张占高卡 + 公式表达式） */}
      <Modal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        title="目标与公式设置"
        subtitle={`修改 ${dateLabel} 计算基准体重或切换营养素公式`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-5">
          <form onSubmit={handleSaveWeight} className="space-y-2.5">
            <label
              htmlFor="diet-weight-input"
              className="flex items-center gap-2 text-sm font-semibold text-[#2D2823]"
            >
              <Scale className="h-4 w-4 text-[#5C7C5E]" />
              基准体重（kg）
            </label>
            <div className="flex items-center gap-2">
              <input
                id="diet-weight-input"
                type="number"
                step="0.1"
                min="25"
                max="300"
                value={weightDraft}
                onChange={(e) => setWeightDraft(e.target.value)}
                className="min-h-[46px] flex-1 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3.5 text-base font-semibold tabular-nums text-[#2D2823] outline-none focus:border-[#5C7C5E]"
              />
              <button
                type="submit"
                className="min-h-[46px] shrink-0 rounded-xl bg-[#5C7C5E] px-5 text-sm font-semibold text-white hover:bg-[#4E6B50]"
              >
                保存体重
              </button>
            </div>
            {isExampleWeight && (
              <p className="text-xs text-[#655E55]">
                当前 65 kg 为默认示例值；保存后将记为你的第一条真实体重记录。
              </p>
            )}
          </form>

          <div className="space-y-2.5 border-t border-[#E8E0D5] pt-4">
            <label
              htmlFor="diet-formula-select"
              className="flex items-center gap-2 text-sm font-semibold text-[#2D2823]"
            >
              <Calculator className="h-4 w-4 text-[#C98A3E]" />
              营养素计算公式
            </label>
            <select
              id="diet-formula-select"
              value={activeFormula?.id ?? ''}
              onChange={(e) => void setActiveFormula(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 text-sm font-medium text-[#2D2823] outline-none focus:border-[#5C7C5E]"
            >
              {formulas.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>

            {activeFormula && (
              <div className="space-y-1 rounded-xl bg-[#F8F5F0] p-3 text-[13px] text-[#655E55]">
                <div className="flex justify-between gap-2">
                  <span>碳水公式</span>
                  <code className="font-mono text-xs text-[#2D2823]">
                    {activeFormula.carbsExpr}
                  </code>
                </div>
                <div className="flex justify-between gap-2">
                  <span>蛋白公式</span>
                  <code className="font-mono text-xs text-[#2D2823]">
                    {activeFormula.proteinExpr}
                  </code>
                </div>
                <div className="flex justify-between gap-2">
                  <span>脂肪公式</span>
                  <code className="font-mono text-xs text-[#2D2823]">
                    {activeFormula.fatExpr}
                  </code>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setSettingsModalOpen(false);
                setFormulaModalOpen(true);
              }}
              className="min-h-[44px] w-full rounded-xl border border-[#E8E0D5] bg-white text-sm font-medium text-[#2D2823] hover:bg-[#F3EDE4]"
            >
              自建 / 管理公式
            </button>
          </div>
        </div>
      </Modal>

      <FormulaModal
        open={formulaModalOpen}
        onClose={() => setFormulaModalOpen(false)}
      />

      <AddMealModal
        open={mealModalOpen}
        onClose={() => setMealModalOpen(false)}
        logDate={dietDate}
        initialMealType={mealModalType}
        initialFood={mealModalFood}
        initialSearch={mealModalSearch}
        remainingBudget={remainingBudget}
      />
    </div>
  );
};
