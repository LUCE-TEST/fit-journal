import React, { useMemo, useState } from 'react';
import { ScanBarcode, Search } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { calculateSteamedRice, isRawRiceFood } from '../../lib/diet/riceFormula';
import { useApp } from '../../store/AppContext';
import { BASIS_LABELS, MEAL_LABELS, type FoodItem, type MealType } from '../../types/domain';

interface AddMealModalProps {
  open: boolean;
  onClose: () => void;
  logDate: string;
  initialMealType: MealType;
  initialFood?: FoodItem | null;
}

export const AddMealModal: React.FC<AddMealModalProps> = ({
  open,
  onClose,
  logDate,
  initialMealType,
  initialFood = null,
}) => {
  const { foods, activeFormula, addMealLog, setActiveTab } = useApp();
  const [search, setSearch] = useState('');
  const [mealType, setMealType] = useState<MealType>(initialMealType);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(initialFood);
  const [amountInput, setAmountInput] = useState('100');
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (open) {
      setMealType(initialMealType);
      setSelectedFood(initialFood);
      if (initialFood?.basisType === 'per_serving') {
        setAmountInput('1');
      } else {
        setAmountInput('100');
      }
      setSearch('');
    }
  }, [open, initialMealType, initialFood]);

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

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="记录今日食物摄入"
      subtitle="直接调用食物热量库中的碳水、蛋白质、脂肪数据"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        {/* 餐次选择 */}
        <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[#F3EDE4] p-1">
          {(Object.keys(MEAL_LABELS) as MealType[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMealType(m)}
              className={`rounded-lg py-1.5 text-xs font-medium transition ${
                mealType === m
                  ? 'bg-white text-[#2D2823] shadow-xs'
                  : 'text-[#7A7066]'
              }`}
            >
              {MEAL_LABELS[m]}
            </button>
          ))}
        </div>

        {!selectedFood ? (
          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A7066]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索食物库（如 鸡胸肉、燕麦、OCR 扫描食品）"
                className="w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[#5C7C5E]"
              />
            </div>

            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {filteredFoods.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#E8E0D5] py-8 text-center">
                  <p className="text-xs text-[#7A7066]">食物库里暂无匹配食品</p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      setActiveTab('foods');
                    }}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#5C7C5E] px-3.5 py-2 text-xs font-medium text-white"
                  >
                    <ScanBarcode className="h-3.5 w-3.5" />
                    去食物库 OCR 扫包装袋添加
                  </button>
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
                    }}
                    className="flex w-full items-center justify-between rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0]/70 px-4 py-3 text-left transition hover:border-[#5C7C5E] hover:bg-white"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-[#2D2823]">
                          {food.name}
                        </span>
                        {food.source === 'ocr' && (
                          <span className="rounded-full bg-[#5C7C5E]/15 px-2 py-0.5 text-[10px] font-medium text-[#5C7C5E]">
                            OCR 识别
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] text-[#7A7066]">
                        {BASIS_LABELS[food.basisType]}
                        {food.basisType === 'per_serving' && food.servingSizeG
                          ? ` (${food.servingSizeG}g)`
                          : ''}{' '}
                        · 碳 {food.carbsG}g · 蛋 {food.proteinG}g · 脂{' '}
                        {food.fatG}g
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-semibold text-[#2D2823]">
                        {food.caloriesKcal}
                      </div>
                      <div className="text-[10px] text-[#7A7066]">kcal</div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirm} className="space-y-4">
            <div className="flex items-center justify-between rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] p-4">
              <div>
                <div className="text-sm font-semibold text-[#2D2823]">
                  {selectedFood.name}
                </div>
                <div className="mt-0.5 text-xs text-[#7A7066]">
                  参考基准：{BASIS_LABELS[selectedFood.basisType]}
                  {selectedFood.basisType === 'per_serving' &&
                  selectedFood.servingSizeG
                    ? `（每份 ${selectedFood.servingSizeG}g）`
                    : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFood(null)}
                className="rounded-xl border border-[#E8E0D5] bg-white px-3 py-1.5 text-xs font-medium text-[#7A7066] hover:text-[#2D2823]"
              >
                换一个
              </button>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#7A7066]">
                {selectedFood.basisType === 'per_serving'
                  ? '食用份数 (份)'
                  : selectedFood.basisType === 'per_100ml'
                    ? '饮用毫升数 (mL)'
                    : '食用重量 (g)'}
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="any"
                  min="0.1"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="flex-1 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-4 py-2.5 text-base font-semibold outline-none focus:border-[#5C7C5E]"
                />
                {(selectedFood.basisType === 'per_serving'
                  ? ['0.5', '1', '2']
                  : ['50', '100', '150', '200']
                ).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountInput(preset)}
                    className="rounded-xl border border-[#E8E0D5] bg-white px-3 text-xs font-medium text-[#7A7066] hover:bg-[#F3EDE4] hover:text-[#2D2823]"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 rounded-2xl bg-[#F3EDE4]/70 p-3 text-center">
              <div>
                <div className="text-[11px] text-[#7A7066]">折算热量</div>
                <div className="mt-0.5 text-sm font-semibold text-[#2D2823]">
                  {calculated.caloriesKcal} kcal
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#C98A3E]">碳水</div>
                <div className="mt-0.5 text-sm font-semibold text-[#2D2823]">
                  {calculated.carbsG} g
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#B85D43]">蛋白质</div>
                <div className="mt-0.5 text-sm font-semibold text-[#2D2823]">
                  {calculated.proteinG} g
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#8C7A6B]">脂肪</div>
                <div className="mt-0.5 text-sm font-semibold text-[#2D2823]">
                  {calculated.fatG} g
                </div>
              </div>
            </div>

            {selectedFood &&
              isRawRiceFood(selectedFood) &&
              Number(amountInput) > 0 && (() => {
                const steamed = calculateSteamedRice(
                  selectedFood.basisType === 'per_serving'
                    ? (selectedFood.servingSizeG ?? 100) * Number(amountInput)
                    : Number(amountInput),
                  activeFormula?.riceWaterRatio ?? 1.5
                );
                return (
                  <div className="rounded-2xl border border-[#C98A3E]/30 bg-[#FFFBF5] px-3.5 py-2.5 text-xs text-[#9F6824]">
                    🍚 <strong>蒸米饭公式（系数 ×{steamed.ratio}，仅生米有效）：</strong>
                    {steamed.rawRiceG}g 生米需加 <strong>{steamed.waterG}g</strong> 水，蒸出熟米饭参考重{' '}
                    <strong>{steamed.cookedRiceG}g</strong>
                  </div>
                );
              })()}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[#5C7C5E] py-3 text-sm font-medium text-white transition hover:bg-[#4E6B50] disabled:opacity-60"
            >
              {saving ? '记录中...' : `添加到${MEAL_LABELS[mealType]}`}
            </button>
          </form>
        )}
      </div>
    </Modal>
  );
};
