import React, { useMemo, useRef, useState } from 'react';
import { Camera, Search } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { formatDisplayDate } from '../../lib/date';
import { calculateSteamedRice, isRawRiceFood } from '../../lib/diet/riceFormula';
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
    activeFormula,
    addMealLog,
    startAddFoodFromMealDraft,
  } = useApp();
  const [search, setSearch] = useState(initialSearch);
  const [mealType, setMealType] = useState<MealType>(initialMealType);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(initialFood);
  const [amountInput, setAmountInput] = useState('100');
  const [saving, setSaving] = useState(false);
  const amountInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setMealType(initialMealType);
      setSelectedFood(initialFood);
      setAmountInput(initialFood?.basisType === 'per_serving' ? '1' : '100');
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
    return selectedFood.basisType === 'per_serving' ? val : val / 100;
  }, [amountInput, selectedFood]);

  const calculated = useMemo(() => {
    if (!selectedFood) {
      return { caloriesKcal: 0, carbsG: 0, proteinG: 0, fatG: 0 };
    }
    return {
      caloriesKcal: Math.round(selectedFood.caloriesKcal * ratio),
      carbsG: Math.round(selectedFood.carbsG * ratio * 10) / 10,
      proteinG: Math.round(selectedFood.proteinG * ratio * 10) / 10,
      fatG: Math.round(selectedFood.fatG * ratio * 10) / 10,
    };
  }, [ratio, selectedFood]);

  const handleSelectFood = (food: FoodItem) => {
    setSelectedFood(food);
    setAmountInput(food.basisType === 'per_serving' ? '1' : '100');
    window.requestAnimationFrame(() => {
      amountInputRef.current?.focus();
      amountInputRef.current?.select();
    });
  };

  const handleGoToOcr = () => {
    startAddFoodFromMealDraft({
      logDate,
      mealType,
      searchQuery: search.trim(),
      openOcr: true,
    });
    onClose();
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFood || saving) return;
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
  const dateLabel = formatDisplayDate(logDate);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`记一餐 · ${dateLabel} ${MEAL_LABELS[mealType]}`}
      subtitle="从「我的饮食库」选择食材并填写份量"
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        {/* 餐次选择（44px 触控高度） */}
        <div
          role="group"
          aria-label="选择餐次"
          className="grid grid-cols-4 gap-1.5 rounded-xl bg-[#F3EDE4] p-1"
        >
          {(Object.keys(MEAL_LABELS) as MealType[]).map((m) => {
            const active = mealType === m;
            return (
              <button
                key={m}
                type="button"
                aria-pressed={active}
                onClick={() => setMealType(m)}
                className={`min-h-[44px] rounded-lg text-[13px] transition ${
                  active
                    ? 'bg-white font-semibold text-[#2D2823] shadow-xs'
                    : 'font-medium text-[#655E55] hover:text-[#2D2823]'
                }`}
              >
                {MEAL_LABELS[m]}
              </button>
            );
          })}
        </div>

        {!selectedFood ? (
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#655E55]" />
              <input
                type="text"
                data-autofocus="true"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索食物库（如 鸡胸肉、燕麦、米饭）"
                className="min-h-[46px] w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] py-2.5 pl-10 pr-4 text-sm text-[#2D2823] placeholder:text-[#655E55]/75 outline-none focus:border-[#5C7C5E]"
              />
            </div>

            <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
              {filteredFoods.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#D8CEC0] bg-[#FAF7F2] px-4 py-8 text-center">
                  <p className="text-sm font-medium text-[#2D2823]">
                    {search.trim()
                      ? `未找到「${search.trim()}」`
                      : '食物库里暂无匹配食品'}
                  </p>
                  <p className="mt-1 text-[13px] text-[#655E55]">
                    拍照添加后会自动回到 {dateLabel} · {MEAL_LABELS[mealType]} 继续记录
                  </p>
                  <button
                    type="button"
                    onClick={handleGoToOcr}
                    className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#5C7C5E] px-4 py-2 text-sm font-medium text-white hover:bg-[#4E6B50]"
                  >
                    <Camera className="h-4 w-4" />
                    拍营养表添加
                  </button>
                </div>
              ) : (
                filteredFoods.map((food) => (
                  <button
                    key={food.id}
                    type="button"
                    onClick={() => handleSelectFood(food)}
                    className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0]/70 px-3.5 py-2.5 text-left transition hover:border-[#5C7C5E] hover:bg-white"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-[#2D2823]">
                          {food.name}
                        </span>
                        {food.source === 'ocr' && (
                          <span className="rounded-full bg-[#5C7C5E]/14 px-2 py-0.5 text-xs font-medium text-[#3F5D41]">
                            识图
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[13px] tabular-nums text-[#655E55]">
                        {BASIS_LABELS[food.basisType]}
                        {food.basisType === 'per_serving' && food.servingSizeG
                          ? `(${food.servingSizeG}g)`
                          : ''}{' '}
                        · 碳 {food.carbsG} · 蛋 {food.proteinG} · 脂 {food.fatG}g
                      </div>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <div className="text-[15px] font-semibold text-[#2D2823]">
                        {food.caloriesKcal}
                      </div>
                      <div className="text-xs text-[#655E55]">kcal</div>
                    </div>
                  </button>
                ))
              )}
            </div>

            {filteredFoods.length > 0 && (
              <div className="border-t border-[#E8E0D5] pt-2.5 text-center">
                <button
                  type="button"
                  onClick={handleGoToOcr}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium text-[#3F5D41] hover:bg-[#EEF4EE]"
                >
                  <Camera className="h-4 w-4" />
                  没找到？拍营养表添加并返回
                </button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleConfirm} className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] p-3.5">
              <div className="min-w-0">
                <div className="truncate text-[15px] font-semibold text-[#2D2823]">
                  {selectedFood.name}
                </div>
                <div className="mt-0.5 text-[13px] text-[#655E55]">
                  {BASIS_LABELS[selectedFood.basisType]}
                  {selectedFood.basisType === 'per_serving' &&
                  selectedFood.servingSizeG
                    ? `（每份 ${selectedFood.servingSizeG}g）`
                    : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFood(null)}
                className="min-h-[40px] shrink-0 rounded-xl border border-[#E8E0D5] bg-white px-3 text-[13px] font-medium text-[#655E55] hover:text-[#2D2823]"
              >
                换一个
              </button>
            </div>

            {/* 份量输入独占一行，4 个预设等宽排在下一行（彻底消除 320–430px 截断） */}
            <div className="space-y-2.5">
              <label
                htmlFor="meal-amount-input"
                className="block text-[13px] font-medium text-[#655E55]"
              >
                {selectedFood.basisType === 'per_serving'
                  ? '食用份数'
                  : selectedFood.basisType === 'per_100ml'
                    ? '饮用体积'
                    : '食用重量'}
              </label>

              <div className="relative">
                <input
                  id="meal-amount-input"
                  ref={amountInputRef}
                  data-autofocus="true"
                  type="number"
                  step="any"
                  min="0.1"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] py-2.5 pl-4 pr-12 text-lg font-semibold tabular-nums text-[#2D2823] outline-none focus:border-[#5C7C5E]"
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-medium text-[#655E55]">
                  {unitLabel}
                </span>
              </div>

              <div
                className={`grid gap-2 ${
                  presets.length === 3 ? 'grid-cols-3' : 'grid-cols-4'
                }`}
              >
                {presets.map((preset) => {
                  const isActive = Number(amountInput) === Number(preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setAmountInput(preset)}
                      className={`min-h-[44px] rounded-xl border text-sm tabular-nums transition ${
                        isActive
                          ? 'border-[#5C7C5E] bg-[#EEF4EE] font-semibold text-[#3F5D41]'
                          : 'border-[#E8E0D5] bg-white font-medium text-[#2D2823] hover:bg-[#F3EDE4]'
                      }`}
                    >
                      {preset} {unitLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 rounded-xl bg-[#F3EDE4]/75 p-3 text-center tabular-nums">
              <div>
                <div className="text-xs text-[#655E55]">热量</div>
                <div className="mt-0.5 text-sm font-semibold text-[#2D2823]">
                  {calculated.caloriesKcal}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#9F6824]">碳水</div>
                <div className="mt-0.5 text-sm font-semibold text-[#2D2823]">
                  {calculated.carbsG} g
                </div>
              </div>
              <div>
                <div className="text-xs text-[#98422B]">蛋白质</div>
                <div className="mt-0.5 text-sm font-semibold text-[#2D2823]">
                  {calculated.proteinG} g
                </div>
              </div>
              <div>
                <div className="text-xs text-[#655E55]">脂肪</div>
                <div className="mt-0.5 text-sm font-semibold text-[#2D2823]">
                  {calculated.fatG} g
                </div>
              </div>
            </div>

            {isRawRiceFood(selectedFood) &&
              Number(amountInput) > 0 &&
              (() => {
                const steamed = calculateSteamedRice(
                  selectedFood.basisType === 'per_serving'
                    ? (selectedFood.servingSizeG ?? 100) * Number(amountInput)
                    : Number(amountInput),
                  activeFormula?.riceWaterRatio ?? 1.5
                );
                return (
                  <div className="rounded-xl border border-[#C98A3E]/35 bg-[#FFFBF5] px-3.5 py-2.5 text-[13px] text-[#8F591B]">
                    <strong>蒸米饭公式（×{steamed.ratio}，仅生米有效）：</strong>
                    {steamed.rawRiceG}g 生米加 <strong>{steamed.waterG}g</strong> 水，出锅约{' '}
                    <strong>{steamed.cookedRiceG}g</strong>
                  </div>
                );
              })()}

            <button
              type="submit"
              disabled={saving || !(Number(amountInput) > 0)}
              className="min-h-[48px] w-full rounded-xl bg-[#5C7C5E] py-3 text-[15px] font-semibold text-white transition hover:bg-[#4E6B50] disabled:opacity-55"
            >
              {saving
                ? '正在记录...'
                : `确认记入 ${dateLabel} · ${MEAL_LABELS[mealType]}`}
            </button>
          </form>
        )}
      </div>
    </Modal>
  );
};
