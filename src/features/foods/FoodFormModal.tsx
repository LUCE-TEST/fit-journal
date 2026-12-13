import React, { useEffect, useState } from 'react';
import { Modal } from '../../components/Modal';
import { useApp } from '../../store/AppContext';
import type { FoodBasisType, FoodItem } from '../../types/domain';

interface FoodFormModalProps {
  open: boolean;
  onClose: () => void;
  editingFood?: FoodItem | null;
}

export const FoodFormModal: React.FC<FoodFormModalProps> = ({
  open,
  onClose,
  editingFood = null,
}) => {
  const { saveFood, showToast } = useApp();

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [basisType, setBasisType] = useState<FoodBasisType>('per_100g');
  const [servingSizeG, setServingSizeG] = useState('100');
  const [carbsG, setCarbsG] = useState('0');
  const [proteinG, setProteinG] = useState('0');
  const [fatG, setFatG] = useState('0');
  const [caloriesKcal, setCaloriesKcal] = useState('0');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingFood) {
      setName(editingFood.name);
      setBrand(editingFood.brand);
      setBasisType(editingFood.basisType);
      setServingSizeG(String(editingFood.servingSizeG ?? 100));
      setCarbsG(String(editingFood.carbsG));
      setProteinG(String(editingFood.proteinG));
      setFatG(String(editingFood.fatG));
      setCaloriesKcal(String(editingFood.caloriesKcal));
    } else {
      setName('');
      setBrand('');
      setBasisType('per_100g');
      setServingSizeG('100');
      setCarbsG('');
      setProteinG('');
      setFatG('');
      setCaloriesKcal('');
    }
  }, [open, editingFood]);

  const autoCalcKcal = () => {
    const c = Number(carbsG) || 0;
    const p = Number(proteinG) || 0;
    const f = Number(fatG) || 0;
    setCaloriesKcal(String(Math.round(c * 4 + p * 4 + f * 9)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('请填写食物名称', 'error');
      return;
    }
    setSaving(true);
    try {
      const c = Math.max(0, Number(carbsG) || 0);
      const p = Math.max(0, Number(proteinG) || 0);
      const f = Math.max(0, Number(fatG) || 0);
      const kcal =
        caloriesKcal.trim() !== ''
          ? Math.max(0, Number(caloriesKcal) || 0)
          : Math.round(c * 4 + p * 4 + f * 9);

      await saveFood(
        {
          name: name.trim(),
          brand: brand.trim(),
          basisType,
          servingSizeG:
            basisType === 'per_serving'
              ? Math.max(1, Number(servingSizeG) || 100)
              : 100,
          caloriesKcal: kcal,
          carbsG: c,
          proteinG: p,
          fatG: f,
          source: editingFood?.source ?? 'manual',
          rawOcrText: editingFood?.rawOcrText ?? null,
        },
        editingFood?.id
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingFood ? '编辑食物营养数据' : '手动添加食物'}
      subtitle="维护食物的碳水、蛋白质、脂肪与热量，供饮食模块直接调用"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#7A7066]">
              食物名称 *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：低脂全麦欧包"
              className="w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-2 text-sm outline-none focus:border-[#5C7C5E]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#7A7066]">
              品牌 / 备注（可选）
            </label>
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="例如：盒马 / 自制"
              className="w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-2 text-sm outline-none focus:border-[#5C7C5E]"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#7A7066]">
              计量基准
            </label>
            <select
              value={basisType}
              onChange={(e) => setBasisType(e.target.value as FoodBasisType)}
              className="w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-2 text-sm outline-none focus:border-[#5C7C5E]"
            >
              <option value="per_100g">每 100 克 (g)</option>
              <option value="per_100ml">每 100 毫升 (mL)</option>
              <option value="per_serving">每份 (自定义克数)</option>
            </select>
          </div>
          {basisType === 'per_serving' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[#7A7066]">
                每份重量 (g)
              </label>
              <input
                type="number"
                step="0.1"
                min="1"
                value={servingSizeG}
                onChange={(e) => setServingSizeG(e.target.value)}
                className="w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-2 text-sm outline-none focus:border-[#5C7C5E]"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] p-3">
            <label className="block text-xs font-medium text-[#C98A3E]">
              碳水 (g)
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              required
              value={carbsG}
              onChange={(e) => setCarbsG(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E8E0D5] bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:border-[#C98A3E]"
            />
          </div>
          <div className="rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] p-3">
            <label className="block text-xs font-medium text-[#B85D43]">
              蛋白质 (g)
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              required
              value={proteinG}
              onChange={(e) => setProteinG(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E8E0D5] bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:border-[#B85D43]"
            />
          </div>
          <div className="rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] p-3">
            <label className="block text-xs font-medium text-[#8C7A6B]">
              脂肪 (g)
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              required
              value={fatG}
              onChange={(e) => setFatG(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E8E0D5] bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:border-[#8C7A6B]"
            />
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs font-medium text-[#7A7066]">
              热量 (kcal / 千卡)
            </label>
            <button
              type="button"
              onClick={autoCalcKcal}
              className="text-xs font-medium text-[#5C7C5E] hover:underline"
            >
              按三大营养素推算
            </button>
          </div>
          <input
            type="number"
            step="1"
            min="0"
            value={caloriesKcal}
            onChange={(e) => setCaloriesKcal(e.target.value)}
            placeholder="留空将自动根据 4C+4P+9F 估算"
            className="w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-2 text-sm font-semibold outline-none focus:border-[#5C7C5E]"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-[#5C7C5E] py-3 text-sm font-medium text-white transition hover:bg-[#4E6B50] disabled:opacity-60"
        >
          {saving ? '保存中...' : '保存到食物库'}
        </button>
      </form>
    </Modal>
  );
};
