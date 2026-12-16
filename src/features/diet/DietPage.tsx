import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import { Modal } from '../../components/Modal';
import { ProgressRing } from '../../components/ProgressRing';
import {
  formatDisplayDate,
  shiftDate,
  todayString,
} from '../../lib/date';
import { calculateMacroTargets } from '../../lib/formula/evaluator';
import { useApp } from '../../store/AppContext';
import {
  MEAL_LABELS,
  type FoodItem,
  type MealType,
} from '../../types/domain';
import { AddMealModal } from './AddMealModal';
import { AutoPlanCard } from './AutoPlanCard';
import { FormulaModal } from './FormulaModal';

function getDefaultMealTypeByTime(): MealType {
  const hour = new Date().getHours();
  if (hour < 10) return 'breakfast';
  if (hour < 14) return 'lunch';
  if (hour < 17) return 'snack';
  return 'dinner';
}

export const DietPage: React.FC = () => {
  const {
    profile,
    formulas,
    foods,
    activeFormula,
    mealLogs,
    weightLogs,
    selectedDietDate,
    setSelectedDietDate,
    dietPlannerOpen,
    setDietPlannerOpen,
    pendingMealDraft,
    clearPendingMealDraft,
    savedPlans,
    removeDailyPlan,
    markDailyPlanConfirmed,
    addMealLogsBatch,
    updateWeight,
    setActiveFormula,
    deleteMealLog,
  } = useApp();

  const [formulaModalOpen, setFormulaModalOpen] = useState(false);
  const [mealModalOpen, setMealModalOpen] = useState(false);
  const [mealModalType, setMealModalType] = useState<MealType>(() =>
    getDefaultMealTypeByTime()
  );
  const [mealModalInitialFood, setMealModalInitialFood] =
    useState<FoodItem | null>(null);
  const [mealModalInitialSearch, setMealModalInitialSearch] = useState('');

  const [editingWeight, setEditingWeight] = useState(false);
  const [weightDraft, setWeightDraft] = useState(
    String(profile.currentWeightKg)
  );
  const [weightUpdatedTick, setWeightUpdatedTick] = useState(0);
  const [confirmingSavedPlan, setConfirmingSavedPlan] = useState(false);
  const [savedPlanMealMode, setSavedPlanMealMode] = useState<
    'split' | MealType
  >('split');
  const [applyingSavedPlan, setApplyingSavedPlan] = useState(false);

  // 响应跨页补记草稿自动回跳
  useEffect(() => {
    if (!pendingMealDraft?.openModalAfterReturn) return;
    setSelectedDietDate(pendingMealDraft.logDate);
    setMealModalType(pendingMealDraft.mealType);
    const matchedFood = pendingMealDraft.preselectedFoodId
      ? foods.find((f) => f.id === pendingMealDraft.preselectedFoodId) ?? null
      : null;
    setMealModalInitialFood(matchedFood);
    setMealModalInitialSearch(
      matchedFood ? '' : pendingMealDraft.searchKeyword
    );
    setMealModalOpen(true);
    clearPendingMealDraft();
  }, [
    clearPendingMealDraft,
    foods,
    pendingMealDraft,
    setSelectedDietDate,
  ]);

  // 切日期时收起保存计划确认面板
  useEffect(() => {
    setConfirmingSavedPlan(false);
  }, [selectedDietDate]);

  const weightForDate = useMemo(() => {
    const exact = weightLogs.find((w) => w.logDate === selectedDietDate);
    return exact ? exact.weightKg : profile.currentWeightKg;
  }, [profile.currentWeightKg, selectedDietDate, weightLogs]);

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
    () => mealLogs.filter((m) => m.logDate === selectedDietDate),
    [mealLogs, selectedDietDate]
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
    await updateWeight(Math.round(num * 10) / 10, selectedDietDate);
    setWeightUpdatedTick((t) => t + 1);
    setEditingWeight(false);
  };

  const openAddMeal = (mealType: MealType) => {
    setMealModalType(mealType);
    setMealModalInitialFood(null);
    setMealModalInitialSearch('');
    setMealModalOpen(true);
  };

  const macroRows = [
    {
      label: '碳水化合物',
      consumed: consumed.carbsG,
      target: targets.carbsG,
      color: '#B56E00',
    },
    {
      label: '蛋白质',
      consumed: consumed.proteinG,
      target: targets.proteinG,
      color: '#C44530',
    },
    {
      label: '脂肪',
      consumed: consumed.fatG,
      target: targets.fatG,
      color: '#6B655E',
    },
  ];

  const remainingKcal = Math.round(targets.caloriesKcal - consumed.caloriesKcal);
  const currentSavedPlan = savedPlans[selectedDietDate] ?? null;
  const isSavedPlanConfirmed = Boolean(
    currentSavedPlan?.confirmedMealIds &&
      currentSavedPlan.confirmedMealIds.length > 0 &&
      currentSavedPlan.confirmedMealIds.some((id) =>
        dayMeals.some((m) => m.id === id)
      )
  );

  const handleConfirmSavedPlan = async () => {
    if (!currentSavedPlan || applyingSavedPlan) return;
    const validItems = currentSavedPlan.allocations.filter(
      (a) => a.amountG > 0
    );
    if (validItems.length === 0) return;

    setApplyingSavedPlan(true);
    try {
      const mealPayload = validItems.map((item, idx) => {
        let targetMeal: MealType;
        if (savedPlanMealMode === 'split') {
          if (item.category === 'staple') {
            targetMeal = idx % 2 === 0 ? 'lunch' : 'dinner';
          } else if (item.category === 'meat_egg') {
            targetMeal = idx === 0 ? 'breakfast' : idx % 2 === 1 ? 'lunch' : 'dinner';
          } else {
            targetMeal = idx % 2 === 0 ? 'lunch' : 'dinner';
          }
        } else {
          targetMeal = savedPlanMealMode;
        }
        return {
          logDate: selectedDietDate,
          mealType: targetMeal,
          foodId: item.foodId,
          foodNameSnapshot: item.foodName,
          amountG: item.amountG,
          servings: item.servings,
          caloriesKcal: item.caloriesKcal,
          carbsG: item.carbsG,
          proteinG: item.proteinG,
          fatG: item.fatG,
        };
      });

      const created = await addMealLogsBatch(
        mealPayload,
        `已记入 ${formatDisplayDate(selectedDietDate)} ${validItems.length} 项计划食材`
      );
      markDailyPlanConfirmed(
        selectedDietDate,
        created.map((m) => m.id)
      );
      setConfirmingSavedPlan(false);
    } finally {
      setApplyingSavedPlan(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 顶部标题与日期同排 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">今日饮食</h1>

        <div className="inline-flex items-center gap-0.5 rounded-full border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => setSelectedDietDate((d) => shiftDate(d, -1))}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-sunken hover:text-ink"
            aria-label="前一天"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-24 px-1 text-center text-sm font-semibold text-ink">
            {formatDisplayDate(selectedDietDate)}
          </span>
          <button
            type="button"
            onClick={() => setSelectedDietDate((d) => shiftDate(d, 1))}
            disabled={selectedDietDate >= todayString()}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-sunken hover:text-ink disabled:opacity-30"
            aria-label="后一天"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 紧凑基准信息条（单行轻量，不占白卡权重） */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-line bg-subtle px-3.5 py-2.5 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted">基准体重</span>
          {editingWeight ? (
            <form
              onSubmit={handleSaveWeight}
              className="inline-flex items-center gap-1.5"
            >
              <input
                type="number"
                step="0.1"
                min="25"
                max="300"
                autoFocus
                aria-label="基准体重"
                value={weightDraft}
                onChange={(e) => setWeightDraft(e.target.value)}
                className="w-20 rounded-lg border border-accent bg-surface px-2.5 py-1 text-sm font-semibold text-ink outline-none"
              />
              <span className="text-xs text-muted">kg</span>
              <button
                type="submit"
                className="min-h-8 rounded-full bg-accent px-3 text-xs font-semibold text-white"
              >
                保存
              </button>
              <button
                type="button"
                onClick={() => setEditingWeight(false)}
                className="min-h-8 rounded-full px-2 text-xs font-medium text-muted hover:text-ink"
              >
                取消
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setWeightDraft(String(weightForDate));
                setEditingWeight(true);
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-sm font-semibold text-ink ring-1 ring-line transition-colors hover:border-accent hover:ring-accent"
            >
              <span className="num">{weightForDate} kg</span>
              <span className="text-xs font-medium text-accent">
                {weightLogs.length === 0 ? '填真实体重' : '修改'}
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="diet-formula-select" className="sr-only">
            当前营养素公式
          </label>
          <select
            id="diet-formula-select"
            aria-label="选择饮食计算公式"
            value={activeFormula?.id ?? ''}
            onChange={(e) => void setActiveFormula(e.target.value)}
            className="min-h-9 max-w-44 truncate rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink outline-none focus:border-accent"
          >
            {formulas.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setFormulaModalOpen(true)}
            className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink transition-colors hover:border-ink"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-accent" />
            管理公式
          </button>
        </div>
      </div>

      {/* 首屏核心预算卡：剩余额度 + 三行营养素 + 并排双主入口 */}
      <section className="card card-pad space-y-5">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:gap-8">
          {/* 剩余额度主指标 */}
          <div className="flex items-center gap-4 lg:w-72 lg:shrink-0 lg:border-r lg:border-line lg:pr-6">
            <ProgressRing
              value={consumed.caloriesKcal}
              max={targets.caloriesKcal}
              size={84}
              strokeWidth={8}
              color={remainingKcal < 0 ? '#C44530' : '#345C40'}
            >
              <span className="num text-base font-bold text-ink">
                {targets.caloriesKcal > 0
                  ? Math.min(
                      999,
                      Math.round(
                        (consumed.caloriesKcal / targets.caloriesKcal) * 100
                      )
                    )
                  : 0}
                %
              </span>
            </ProgressRing>

            <div className="min-w-0">
              <div className="label">
                {remainingKcal >= 0 ? '今日还可吃' : '今日已超出'}
              </div>
              <div
                className={`num mt-0.5 text-3xl font-bold tracking-tight ${
                  remainingKcal >= 0 ? 'text-ink' : 'text-protein'
                }`}
              >
                {Math.abs(remainingKcal)}
                <span className="ml-1 text-sm font-semibold text-muted">
                  kcal
                </span>
              </div>
              <div className="num mt-1 text-xs text-muted">
                已摄入 {Math.round(consumed.caloriesKcal)} / 预算{' '}
                {targets.caloriesKcal} kcal
              </div>
            </div>
          </div>

          {/* 三行营养素进度 */}
          <div className="flex-1 space-y-3">
            {macroRows.map((m) => {
              const pct =
                m.target > 0
                  ? Math.min(100, Math.round((m.consumed / m.target) * 100))
                  : 0;
              const diff = Math.round((m.target - m.consumed) * 10) / 10;
              return (
                <div key={m.label} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-semibold text-ink">{m.label}</span>
                    <div className="flex items-baseline gap-2.5">
                      <span className="num font-semibold text-ink">
                        {m.consumed}
                        <span className="font-normal text-muted">
                          {' '}
                          / {m.target} g
                        </span>
                      </span>
                      <span
                        className={`num text-xs font-medium ${
                          diff < 0 ? 'text-protein' : 'text-muted'
                        }`}
                      >
                        {diff >= 0 ? `余 ${diff}g` : `超 ${Math.abs(diff)}g`}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-sunken">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: m.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 并排双主入口：等宽同色，首屏直接可见 */}
        <div className="grid grid-cols-2 gap-3 border-t border-line pt-4">
          <button
            type="button"
            onClick={() => openAddMeal(getDefaultMealTypeByTime())}
            className="btn btn-primary w-full"
          >
            <Utensils className="h-4 w-4" />
            记一餐
          </button>
          <button
            type="button"
            onClick={() => setDietPlannerOpen(true)}
            className="btn btn-primary w-full"
          >
            <Sparkles className="h-4 w-4" />
            智能配餐
          </button>
        </div>
      </section>

      {/* 四大餐次记录区 */}
      <section aria-label="四餐饮食记录" className="grid gap-4 md:grid-cols-2">
        {(Object.keys(MEAL_LABELS) as MealType[]).map((mealType) => {
          const items = dayMeals.filter((m) => m.mealType === mealType);
          const mealKcal = Math.round(
            items.reduce((sum, i) => sum + i.caloriesKcal, 0)
          );

          return (
            <div key={mealType} className="card flex flex-col p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="section-title">{MEAL_LABELS[mealType]}</h2>
                  <p className="mt-0.5 text-xs text-muted">
                    {items.length > 0
                      ? `${items.length} 项 · 合计 ${mealKcal} kcal`
                      : '尚未记录食物'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openAddMeal(mealType)}
                  className="inline-flex min-h-11 items-center gap-1 rounded-full border border-line-strong bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:border-accent hover:text-accent"
                >
                  <Plus className="h-3.5 w-3.5" />
                  记一笔
                </button>
              </div>

              {items.length > 0 && (
                <ul className="mt-3 divide-y divide-line border-t border-line">
                  {items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-3 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-ink">
                          {item.foodNameSnapshot}
                        </div>
                        <div className="num mt-0.5 text-xs text-muted">
                          {item.servings !== null
                            ? `${item.servings} 份 (${item.amountG}g)`
                            : `${item.amountG}g`}{' '}
                          · 碳 {item.carbsG}g · 蛋 {item.proteinG}g · 脂{' '}
                          {item.fatG}g
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <span className="num text-sm font-semibold text-ink">
                          {Math.round(item.caloriesKcal)} kcal
                        </span>
                        <button
                          type="button"
                          onClick={() => void deleteMealLog(item.id)}
                          aria-label={`删除 ${item.foodNameSnapshot}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-sunken hover:text-protein"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </section>

      {/* 当日已存配餐计划区 */}
      {currentSavedPlan && (
        <section className="card card-pad space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <ClipboardList className="h-4 w-4 text-accent" />
                <h2 className="section-title">
                  {formatDisplayDate(selectedDietDate)}已存配餐计划
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    isSavedPlanConfirmed
                      ? 'bg-accent-soft text-accent-strong'
                      : 'bg-subtle text-muted'
                  }`}
                >
                  {isSavedPlanConfirmed ? '已确认记入' : '计划中 · 未记入'}
                </span>
              </div>
              <p className="num mt-1 text-xs text-muted">
                合计 {currentSavedPlan.totals.caloriesKcal} kcal · 碳水{' '}
                {currentSavedPlan.totals.carbsG}g · 蛋白{' '}
                {currentSavedPlan.totals.proteinG}g · 脂肪{' '}
                {currentSavedPlan.totals.fatG}g
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setDietPlannerOpen(true)}
                className="btn btn-secondary btn-sm"
              >
                去调整
              </button>
              <button
                type="button"
                onClick={() => setConfirmingSavedPlan((v) => !v)}
                className="btn btn-primary btn-sm"
              >
                确认已吃并记入
              </button>
              <button
                type="button"
                onClick={() => removeDailyPlan(selectedDietDate)}
                aria-label="清除保存的配餐计划"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-sunken hover:text-protein"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {currentSavedPlan.allocations.map((item) => (
              <span
                key={item.foodId}
                className="num inline-flex items-center gap-1.5 rounded-full border border-line bg-subtle px-3 py-1 text-xs font-medium text-ink"
              >
                <span>{item.foodName}</span>
                <span className="text-muted">
                  {item.servings !== null
                    ? `${item.servings}份 (${item.amountG}g)`
                    : item.basisType === 'per_100ml'
                      ? `${item.amountG}mL`
                      : `${item.amountG}g`}
                </span>
              </span>
            ))}
          </div>

          {confirmingSavedPlan && (() => {
            const projected = Math.round(
              consumed.caloriesKcal + currentSavedPlan.totals.caloriesKcal
            );
            const diffAfter = targets.caloriesKcal - projected;
            return (
              <div className="space-y-3 rounded-2xl border border-line bg-subtle p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-ink">
                    确认将以上 {currentSavedPlan.allocations.length} 项记入{' '}
                    {formatDisplayDate(selectedDietDate)}
                  </span>
                  <span
                    className={`num font-semibold ${
                      diffAfter < 0 ? 'text-protein' : 'text-accent'
                    }`}
                  >
                    {diffAfter >= 0
                      ? `记入后今日还将剩余 ${diffAfter} kcal`
                      : `记入后将超出今日预算 ${Math.abs(diffAfter)} kcal`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSavedPlanMealMode('split')}
                    className={`min-h-9 rounded-full px-3 text-xs font-semibold transition-colors ${
                      savedPlanMealMode === 'split'
                        ? 'bg-accent text-white'
                        : 'border border-line bg-surface text-ink'
                    }`}
                  >
                    按早 / 午 / 晚分餐记入
                  </button>
                  {(Object.keys(MEAL_LABELS) as MealType[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSavedPlanMealMode(m)}
                      className={`min-h-9 rounded-full px-3 text-xs font-semibold transition-colors ${
                        savedPlanMealMode === m
                          ? 'bg-accent text-white'
                          : 'border border-line bg-surface text-ink'
                      }`}
                    >
                      全部记入{MEAL_LABELS[m]}
                    </button>
                  ))}
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmingSavedPlan(false)}
                    className="btn btn-secondary btn-sm"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={applyingSavedPlan}
                    onClick={() => void handleConfirmSavedPlan()}
                    className="btn btn-primary btn-sm"
                  >
                    {applyingSavedPlan ? '记入中...' : '确认记入已吃'}
                  </button>
                </div>
              </div>
            );
          })()}
        </section>
      )}

      {/* 智能配餐弹窗 */}
      <Modal
        open={dietPlannerOpen}
        onClose={() => setDietPlannerOpen(false)}
        title="智能配餐与菜谱计划"
        subtitle={`基准：${formatDisplayDate(selectedDietDate)} · ${weightForDate} kg`}
        maxWidthClass="max-w-4xl"
      >
        <AutoPlanCard
          logDate={selectedDietDate}
          targets={targets}
          consumed={consumed}
          weightKg={weightForDate}
          weightUpdatedTick={weightUpdatedTick}
          onCloseModal={() => setDietPlannerOpen(false)}
        />
      </Modal>

      <FormulaModal
        open={formulaModalOpen}
        onClose={() => setFormulaModalOpen(false)}
      />

      <AddMealModal
        open={mealModalOpen}
        onClose={() => setMealModalOpen(false)}
        logDate={selectedDietDate}
        initialMealType={mealModalType}
        initialFood={mealModalInitialFood}
        initialSearch={mealModalInitialSearch}
      />
    </div>
  );
};
