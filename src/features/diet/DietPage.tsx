import React, { useMemo, useState } from 'react';
import {
  Calculator,
  ChevronLeft,
  ChevronRight,
  Plus,
  Scale,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { ProgressRing } from '../../components/ProgressRing';
import {
  formatDisplayDate,
  shiftDate,
  todayString,
} from '../../lib/date';
import { calculateMacroTargets } from '../../lib/formula/evaluator';
import { useApp } from '../../store/AppContext';
import { MEAL_LABELS, type MealType } from '../../types/domain';
import { AddMealModal } from './AddMealModal';
import { AutoPlanCard } from './AutoPlanCard';
import { FormulaModal } from './FormulaModal';

export const DietPage: React.FC = () => {
  const {
    profile,
    formulas,
    activeFormula,
    mealLogs,
    weightLogs,
    updateWeight,
    setActiveFormula,
    deleteMealLog,
  } = useApp();

  const [selectedDate, setSelectedDate] = useState(todayString());
  const [formulaModalOpen, setFormulaModalOpen] = useState(false);
  const [mealModalOpen, setMealModalOpen] = useState(false);
  const [mealModalType, setMealModalType] = useState<MealType>('breakfast');

  const [editingWeight, setEditingWeight] = useState(false);
  const [weightDraft, setWeightDraft] = useState(
    String(profile.currentWeightKg)
  );
  const [weightUpdatedTick, setWeightUpdatedTick] = useState(0);

  // 当天或基准体重
  const weightForDate = useMemo(() => {
    const exact = weightLogs.find((w) => w.logDate === selectedDate);
    return exact ? exact.weightKg : profile.currentWeightKg;
  }, [profile.currentWeightKg, selectedDate, weightLogs]);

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
    () => mealLogs.filter((m) => m.logDate === selectedDate),
    [mealLogs, selectedDate]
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
    await updateWeight(Math.round(num * 10) / 10, selectedDate);
    setWeightUpdatedTick((t) => t + 1);
    setEditingWeight(false);
  };

  const openAddMeal = (mealType: MealType) => {
    setMealModalType(mealType);
    setMealModalOpen(true);
  };

  const macroCards = [
    {
      label: '碳水化合物',
      consumed: consumed.carbsG,
      target: targets.carbsG,
      color: '#C98A3E',
      bgTint: 'bg-[#C98A3E]/10',
      expr: activeFormula?.carbsExpr,
    },
    {
      label: '蛋白质',
      consumed: consumed.proteinG,
      target: targets.proteinG,
      color: '#B85D43',
      bgTint: 'bg-[#B85D43]/10',
      expr: activeFormula?.proteinExpr,
    },
    {
      label: '脂肪',
      consumed: consumed.fatG,
      target: targets.fatG,
      color: '#8C7A6B',
      bgTint: 'bg-[#8C7A6B]/12',
      expr: activeFormula?.fatExpr,
    },
  ];

  const remainingKcal = Math.round(targets.caloriesKcal - consumed.caloriesKcal);

  return (
    <div className="space-y-6">
      {/* 顶部标题与日期、体重、公式控制条 */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#2D2823]">
            今日饮食与营养目标
          </h1>
          <p className="mt-1 text-xs text-[#7A7066]">
            根据你的当前体重与自定义公式自动推算今日碳水、蛋白质、脂肪需求
          </p>
        </div>

        {/* 日期切换器 */}
        <div className="inline-flex items-center gap-1 self-start rounded-2xl border border-[#E8E0D5] bg-white px-2 py-1.5 shadow-2xs">
          <button
            type="button"
            onClick={() => setSelectedDate((d) => shiftDate(d, -1))}
            className="rounded-xl p-1.5 text-[#7A7066] hover:bg-[#F3EDE4] hover:text-[#2D2823]"
            aria-label="前一天"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-24 text-center text-xs font-medium text-[#2D2823]">
            {formatDisplayDate(selectedDate)}
          </span>
          <button
            type="button"
            onClick={() => setSelectedDate((d) => shiftDate(d, 1))}
            disabled={selectedDate >= todayString()}
            className="rounded-xl p-1.5 text-[#7A7066] hover:bg-[#F3EDE4] hover:text-[#2D2823] disabled:opacity-30"
            aria-label="后一天"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 体重联动 & 公式选择栏 */}
      <div className="grid gap-3 md:grid-cols-2">
        {/* 体重卡 */}
        <div className="flex items-center justify-between rounded-3xl border border-[#E8E0D5] bg-white p-4 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#5C7C5E]/12 text-[#5C7C5E]">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs text-[#7A7066]">计算基准体重</div>
              {editingWeight ? (
                <form
                  onSubmit={handleSaveWeight}
                  className="mt-0.5 flex items-center gap-1.5"
                >
                  <input
                    type="number"
                    step="0.1"
                    min="25"
                    max="300"
                    autoFocus
                    value={weightDraft}
                    onChange={(e) => setWeightDraft(e.target.value)}
                    className="w-20 rounded-lg border border-[#5C7C5E] bg-[#F8F5F0] px-2 py-1 text-sm font-semibold outline-none"
                  />
                  <span className="text-xs text-[#7A7066]">kg</span>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#5C7C5E] px-2.5 py-1 text-xs font-medium text-white"
                  >
                    确定
                  </button>
                </form>
              ) : (
                <div className="text-xl font-semibold text-[#2D2823]">
                  {weightForDate} <span className="text-xs font-normal text-[#7A7066]">公斤</span>
                </div>
              )}
            </div>
          </div>

          {!editingWeight && (
            <button
              type="button"
              onClick={() => {
                setWeightDraft(String(weightForDate));
                setEditingWeight(true);
              }}
              className="rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-1.5 text-xs font-medium text-[#2D2823] transition hover:bg-[#F3EDE4]"
            >
              修改体重
            </button>
          )}
        </div>

        {/* 公式切换卡 */}
        <div className="flex items-center justify-between gap-3 rounded-3xl border border-[#E8E0D5] bg-white p-4 shadow-2xs">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#C98A3E]/12 text-[#C98A3E]">
              <Calculator className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs text-[#7A7066]">当前营养素公式</div>
              <select
                aria-label="选择饮食计算公式"
                value={activeFormula?.id ?? ''}
                onChange={(e) => void setActiveFormula(e.target.value)}
                className="mt-0.5 w-full truncate rounded-lg bg-transparent text-sm font-semibold text-[#2D2823] outline-none"
              >
                {formulas.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setFormulaModalOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-1.5 text-xs font-medium text-[#2D2823] transition hover:bg-[#F3EDE4]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#5C7C5E]" />
            自建/管理公式
          </button>
        </div>
      </div>

      {/* 核心宏量与热量看板 */}
      <div className="rounded-3xl border border-[#E8E0D5] bg-white p-5 shadow-2xs sm:p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
          {/* 总热量环形进度 */}
          <div className="flex items-center gap-5 lg:w-72 lg:border-r lg:border-[#E8E0D5] lg:pr-6">
            <ProgressRing
              value={consumed.caloriesKcal}
              max={targets.caloriesKcal}
              size={104}
              strokeWidth={9}
              color={remainingKcal < 0 ? '#B85D43' : '#5C7C5E'}
            >
              <span className="text-lg font-bold text-[#2D2823]">
                {Math.round(consumed.caloriesKcal)}
              </span>
              <span className="text-[10px] text-[#7A7066]">已摄入 kcal</span>
            </ProgressRing>

            <div className="space-y-1.5">
              <div className="text-xs text-[#7A7066]">今日热量预算</div>
              <div className="text-xl font-semibold text-[#2D2823]">
                {targets.caloriesKcal} kcal
              </div>
              <div
                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  remainingKcal >= 0
                    ? 'bg-[#5C7C5E]/12 text-[#5C7C5E]'
                    : 'bg-[#B85D43]/12 text-[#B85D43]'
                }`}
              >
                {remainingKcal >= 0
                  ? `还可吃 ${remainingKcal} kcal`
                  : `已超出 ${Math.abs(remainingKcal)} kcal`}
              </div>
            </div>
          </div>

          {/* 碳水 / 蛋白质 / 脂肪三列目标卡 */}
          <div className="grid flex-1 gap-3.5 sm:grid-cols-3">
            {macroCards.map((m) => {
              const pct =
                m.target > 0
                  ? Math.min(100, Math.round((m.consumed / m.target) * 100))
                  : 0;
              const diff = Math.round((m.target - m.consumed) * 10) / 10;
              return (
                <div
                  key={m.label}
                  className="rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0]/65 p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#7A7066]">
                      {m.label}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${m.bgTint}`}
                      style={{ color: m.color }}
                    >
                      {pct}%
                    </span>
                  </div>

                  <div className="mt-2 flex items-baseline gap-1">
                    <span className="text-xl font-semibold text-[#2D2823]">
                      {m.consumed}
                    </span>
                    <span className="text-xs text-[#7A7066]">
                      / {m.target} g
                    </span>
                  </div>

                  <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#E8E0D5]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: m.color }}
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px] text-[#7A7066]">
                    <span>
                      {diff >= 0 ? `剩余 ${diff}g` : `超 ${Math.abs(diff)}g`}
                    </span>
                    {m.expr && (
                      <span className="truncate pl-2 font-mono text-[10px] opacity-80">
                        {m.expr}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 智能配餐计算（① 主食吃够碳水 → ② 肉蛋类填充 → ③ 蔬菜类补充） */}
      <AutoPlanCard
        logDate={selectedDate}
        targets={targets}
        consumed={consumed}
        weightKg={weightForDate}
        weightUpdatedTick={weightUpdatedTick}
      />

      {/* 四大餐次记录区 */}
      <div className="grid gap-4 md:grid-cols-2">
        {(Object.keys(MEAL_LABELS) as MealType[]).map((mealType) => {
          const items = dayMeals.filter((m) => m.mealType === mealType);
          const mealKcal = Math.round(
            items.reduce((sum, i) => sum + i.caloriesKcal, 0)
          );

          return (
            <div
              key={mealType}
              className="flex flex-col rounded-3xl border border-[#E8E0D5] bg-white p-5 shadow-2xs"
            >
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[#2D2823]">
                    {MEAL_LABELS[mealType]}
                  </h2>
                  <p className="text-xs text-[#7A7066]">
                    {items.length > 0
                      ? `${items.length} 项 · 合计 ${mealKcal} kcal`
                      : '尚未记录食物'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openAddMeal(mealType)}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#5C7C5E]/12 px-3 py-1.5 text-xs font-medium text-[#5C7C5E] transition hover:bg-[#5C7C5E]/20"
                >
                  <Plus className="h-3.5 w-3.5" />
                  记一笔
                </button>
              </div>

              {items.length > 0 && (
                <div className="space-y-2 border-t border-[#E8E0D5] pt-3">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-2xl bg-[#F8F5F0] px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1 pr-2">
                        <div className="truncate text-sm font-medium text-[#2D2823]">
                          {item.foodNameSnapshot}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#7A7066]">
                          {item.servings !== null
                            ? `${item.servings} 份 (${item.amountG}g)`
                            : `${item.amountG}g`}{' '}
                          · 碳 {item.carbsG}g · 蛋 {item.proteinG}g · 脂{' '}
                          {item.fatG}g
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#2D2823]">
                          {Math.round(item.caloriesKcal)} kcal
                        </span>
                        <button
                          type="button"
                          onClick={() => void deleteMealLog(item.id)}
                          aria-label="删除食物记录"
                          className="rounded-lg p-1 text-[#7A7066] hover:bg-white hover:text-[#B85D43]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <FormulaModal
        open={formulaModalOpen}
        onClose={() => setFormulaModalOpen(false)}
      />

      <AddMealModal
        open={mealModalOpen}
        onClose={() => setMealModalOpen(false)}
        logDate={selectedDate}
        initialMealType={mealModalType}
      />
    </div>
  );
};
