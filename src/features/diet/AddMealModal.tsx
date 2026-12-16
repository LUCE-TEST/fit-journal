import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Plus, ScanBarcode, Search } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { formatDisplayDate } from '../../lib/date';
import { calculateSteamedRice, isRawRiceFood } from '../../lib/diet/riceFormula';
import { calculateMacroTargets } from '../../lib/formula/evaluator';
import { useApp } from '../../store/AppContext';
import {
  BASIS_LABELS,
  MEAL_LABELS,
  type FoodItem,
  type MealType,
} from '../../types/domain';

interface AddMealModalProps {
  open: boolean;
  onClose: () => void;
  logDate: string;
  initialMealType: MealType;
  initialFood?: FoodItem | null;
  initialSearch?: string;
}

export const AddMealModal: React.FC<AddMealModalProps> = ({
  open,
  onClose,
  logDate,
  initialMealType,
  initialFood = null,
  initialSearch = '',
}) => {
  const {
    foods,
    mealLogs,
    weightLogs,
    profile,
    activeFormula,
    addMealLog,
    startAddFoodFromMealDraft,
  } = useApp();
  const [search, setSearch] = useState(initialSearch);
  const [mealType, setMealType] = useState<MealType>(initialMealType);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(initialFood);
  const [amountInput, setAmountInput] = useState('100');
  const [saving, setSaving] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setMealType(initialMealType);
      setSelectedFood(initialFood);
      if (initialFood?.basisType === 'per_serving') {
        setAmountInput('1');
      } else {
        setAmountInput('100');
      }
      setSearch(initialSearch);
    }
  }, [open, initialMealType, initialFood, initialSearch]);

  const filteredFoods = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return foods;
    return foods.filter(
      (f) =>
        f.name.toLowerCase().includes(q) || f.brand.toLowerCase().includes(q)
    );
  }, [foods, search]);

  const ratio = useMemo(() => {
    if (!selectedFood) return 0;
    const val = Math.max(0, Number(amountInput) || 0);
    if (selectedFood.basisType === 'per_serving') {
      return val;
    }
    return val / 100;
  }, [amountInput, selectedFood]);

  const calculated = useMemo(() => {
    if (!selectedFood) {
      return { caloriesKcal: 0, carbsG: 0, proteinG: 0, fatG: 0 };
    }
    const r = ratio;
    return {
      caloriesKcal: Math.round(selectedFood.caloriesKcal * r),
      carbsG: Math.round(selectedFood.carbsG * r * 10) / 10,
      proteinG: Math.round(selectedFood.proteinG * r * 10) / 10,
      fatG: Math.round(selectedFood.fatG * r * 10) / 10,
    };
  }, [ratio, selectedFood]);

  // 实时计算当日预算影响
  const budgetImpact = useMemo(() => {
    const weightForDate =
      weightLogs.find((w) => w.logDate === logDate)?.weightKg ??
      profile.currentWeightKg;
    const dayTargets = activeFormula
      ? calculateMacroTargets(activeFormula, weightForDate)
      : { carbsG: 130, proteinG: 117, fatG: 46, caloriesKcal: 1402 };
    const dayConsumedKcal = mealLogs
      .filter((m) => m.logDate === logDate)
      .reduce((sum, m) => sum + m.caloriesKcal, 0);
    const projectedKcal = Math.round(dayConsumedKcal + calculated.caloriesKcal);
    const remainingAfter = Math.round(dayTargets.caloriesKcal - projectedKcal);
    return {
      targetKcal: dayTargets.caloriesKcal,
      projectedKcal,
      remainingAfter,
    };
  }, [
    activeFormula,
    calculated.caloriesKcal,
    logDate,
    mealLogs,
    profile.currentWeightKg,
    weightLogs,
  ]);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFood) return;
    const val = Math.max(0, Number(amountInput) || 0);
    if (val <= 0) return;

    setSaving(true);
    try {
      const isServing = selectedFood.basisType === 'per_serving';
      const amountG = isServing
        ? Math.round((selectedFood.servingSizeG ?? 100) * val * 10) / 10
        : val;

      await addMealLog({
        logDate,
        mealType,
        foodId: selectedFood.id,
        foodNameSnapshot: selectedFood.name,
        amountG,
        servings: isServing ? val : null,
        caloriesKcal: calculated.caloriesKcal,
        carbsG: calculated.carbsG,
        proteinG: calculated.proteinG,
        fatG: calculated.fatG,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const presets =
    selectedFood?.basisType === 'per_serving'
      ? ['0.5', '1', '2']
      : ['50', '100', '150', '200'];

  const unitLabel =
    selectedFood?.basisType === 'per_serving'
      ? '份'
      : selectedFood?.basisType === 'per_100ml'
        ? 'mL'
        : 'g';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="记录食物摄入"
      subtitle={`将记入 ${formatDisplayDate(logDate)} · ${MEAL_LABELS[mealType]}`}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        {/* 餐次选择 */}
        <div
          role="group"
          aria-label="选择餐别"
          className="segmented grid w-full grid-cols-4"
        >
          {(Object.keys(MEAL_LABELS) as MealType[]).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mealType === m}
              onClick={() => setMealType(m)}
              className="min-h-10 w-full text-xs sm:text-sm"
            >
              {MEAL_LABELS[m]}
            </button>
          ))}
        </div>

        {!selectedFood ? (
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                aria-label="搜索食物名称"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索食物库（如 鸡胸肉、燕麦、米饭）"
                className="field pl-10"
              />
            </div>

            <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
              {filteredFoods.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-line-strong bg-subtle px-4 py-7 text-center">
                  <p className="text-sm font-medium text-ink">
                    我的饮食库里还没有{search.trim() ? `「${search.trim()}」` : '匹配食物'}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    新增后将自动回到「{formatDisplayDate(logDate)} · {MEAL_LABELS[mealType]}」继续填写份量
                  </p>
                  <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        startAddFoodFromMealDraft(
                          {
                            logDate,
                            mealType,
                            searchKeyword: search.trim(),
                          },
                          'ocr'
                        );
                      }}
                      className="btn btn-primary btn-sm"
                    >
                      <ScanBarcode className="h-4 w-4" />
                      去扫码识别添加
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        startAddFoodFromMealDraft(
                          {
                            logDate,
                            mealType,
                            searchKeyword: search.trim(),
                          },
                          'manual'
                        );
                      }}
                      className="btn btn-secondary btn-sm"
                    >
                      <Plus className="h-4 w-4" />
                      手动录入该食物
                    </button>
                  </div>
                </div>
              ) : (
                filteredFoods.map((food) => (
                  <button
                    key={food.id}
                    type="button"
                    onClick={() => {
                      setSelectedFood(food);
                      setAmountInput(
                        food.basisType === 'per_serving' ? '1' : '100'
                      );
                      window.requestAnimationFrame(() => {
                        amountRef.current?.focus();
                        amountRef.current?.select();
                      });
                    }}
                    className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border border-line bg-subtle/65 px-4 py-3 text-left transition-colors hover:border-accent hover:bg-surface"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-ink">
                          {food.name}
                        </span>
                        {food.source === 'ocr' && (
                          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-strong">
                            OCR
                          </span>
                        )}
                      </div>
                      <div className="num mt-0.5 truncate text-xs text-muted">
                        {BASIS_LABELS[food.basisType]}
                        {food.basisType === 'per_serving' && food.servingSizeG
                          ? ` (${food.servingSizeG}g)`
                          : ''}{' '}
                        · 碳 {food.carbsG}g · 蛋 {food.proteinG}g · 脂{' '}
                        {food.fatG}g
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="num text-sm font-bold text-ink">
                        {food.caloriesKcal}
                      </div>
                      <div className="text-xs text-muted">kcal</div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirm} className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-subtle p-3.5">
              <div className="min-w-0">
                <div className="truncate text-base font-bold text-ink">
                  {selectedFood.name}
                </div>
                <div className="mt-0.5 text-xs text-muted">
                  参考：{BASIS_LABELS[selectedFood.basisType]}
                  {selectedFood.basisType === 'per_serving' &&
                  selectedFood.servingSizeG
                    ? `（每份 ${selectedFood.servingSizeG}g）`
                    : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFood(null)}
                className="btn btn-secondary btn-sm shrink-0"
              >
                换一个
              </button>
            </div>

            {/* 份量输入：输入框独占一行，预设按钮等宽另起一行（彻底适配 320px/390px） */}
            <div className="space-y-2.5">
              <label
                htmlFor="meal-amount-input"
                className="block text-sm font-semibold text-ink"
              >
                {selectedFood.basisType === 'per_serving'
                  ? '食用份数（份）'
                  : selectedFood.basisType === 'per_100ml'
                    ? '饮用体积（mL）'
                    : '食用重量（g）'}
              </label>

              <div className="relative">
                <input
                  id="meal-amount-input"
                  ref={amountRef}
                  type="number"
                  step="any"
                  min="0.1"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="field num pr-12 font-bold"
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">
                  {unitLabel}
                </span>
              </div>

              <div
                className={`grid gap-2 ${
                  presets.length === 3 ? 'grid-cols-3' : 'grid-cols-4'
                }`}
              >
                {presets.map((preset) => {
                  const active = amountInput === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmountInput(preset)}
                      className={`num min-h-11 rounded-xl border text-sm font-semibold transition-colors ${
                        active
                          ? 'border-accent bg-accent-soft text-accent-strong'
                          : 'border-line-strong bg-surface text-ink hover:border-ink'
                      }`}
                    >
                      {preset} {unitLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 营养素折算结果 */}
            <div className="grid grid-cols-4 gap-2 rounded-2xl bg-subtle p-3 text-center">
              <div>
                <div className="text-xs text-muted">折算热量</div>
                <div className="num mt-0.5 text-sm font-bold text-ink">
                  {calculated.caloriesKcal} kcal
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-carbs-strong">碳水</div>
                <div className="num mt-0.5 text-sm font-bold text-ink">
                  {calculated.carbsG} g
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-protein-strong">
                  蛋白质
                </div>
                <div className="num mt-0.5 text-sm font-bold text-ink">
                  {calculated.proteinG} g
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-fat">脂肪</div>
                <div className="num mt-0.5 text-sm font-bold text-ink">
                  {calculated.fatG} g
                </div>
              </div>
            </div>

            {/* 预算影响实时预览 */}
            <div
              className={`flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-medium ${
                budgetImpact.remainingAfter < 0
                  ? 'border border-protein/30 bg-protein-soft text-protein-strong'
                  : 'border border-line bg-surface text-muted'
              }`}
            >
              {budgetImpact.remainingAfter < 0 && (
                <AlertTriangle className="h-4 w-4 shrink-0 text-protein" />
              )}
              <span className="num">
                {budgetImpact.remainingAfter >= 0
                  ? `记入后 ${formatDisplayDate(logDate)} 还可吃 ${budgetImpact.remainingAfter} kcal（预算 ${budgetImpact.targetKcal} kcal）`
                  : `提示：记入后 ${formatDisplayDate(logDate)} 将超出预算 ${Math.abs(budgetImpact.remainingAfter)} kcal`}
              </span>
            </div>

            {isRawRiceFood(selectedFood) &&
              Number(amountInput) > 0 && (() => {
                const steamed = calculateSteamedRice(
                  selectedFood.basisType === 'per_serving'
                    ? (selectedFood.servingSizeG ?? 100) * Number(amountInput)
                    : Number(amountInput),
                  activeFormula?.riceWaterRatio ?? 1.5
                );
                return (
                  <div className="rounded-2xl border border-carbs/30 bg-subtle px-3.5 py-2.5 text-xs text-carbs-strong">
                    🍚 <strong>蒸米饭公式（系数 ×{steamed.ratio}，仅生米有效）：</strong>
                    {steamed.rawRiceG}g 生米需加{' '}
                    <strong>{steamed.waterG}g</strong> 水，蒸出熟米饭约{' '}
                    <strong>{steamed.cookedRiceG}g</strong>
                  </div>
                );
              })()}

            <button
              type="submit"
              disabled={saving}
              className="btn btn-primary w-full"
            >
              {saving
                ? '正在记录...'
                : `记入 ${formatDisplayDate(logDate)} · ${MEAL_LABELS[mealType]}`}
            </button>
          </form>
        )}
      </div>
    </Modal>
  );
};
