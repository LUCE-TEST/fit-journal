import React, { useMemo, useState } from 'react';
import {
  Camera,
  Edit3,
  Plus,
  Search,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { todayString } from '../../lib/date';
import { useApp } from '../../store/AppContext';
import { BASIS_LABELS, type FoodItem, type FoodSource } from '../../types/domain';
import { AddMealModal } from '../diet/AddMealModal';
import { FoodFormModal } from './FoodFormModal';
import { OcrScannerModal } from './OcrScannerModal';

export const FoodsPage: React.FC = () => {
  const { foods, deleteFood } = useApp();

  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | FoodSource>('all');
  const [ocrOpen, setOcrOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const [quickAddFood, setQuickAddFood] = useState<FoodItem | null>(null);

  const filteredFoods = useMemo(() => {
    const q = search.trim().toLowerCase();
    return foods.filter((f) => {
      if (sourceFilter !== 'all' && f.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) || f.brand.toLowerCase().includes(q)
      );
    });
  }, [foods, search, sourceFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#2D2823]">
            食物热量与营养库
          </h1>
          <p className="mt-1 text-xs text-[#7A7066]">
            拍照 OCR 识别包装袋热量表，自动提取碳水、蛋白质、脂肪供饮食模块调用
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setOcrOpen(true)}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#5C7C5E] px-4 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-[#4E6B50]"
          >
            <Camera className="h-4 w-4" />
            OCR 扫包装袋
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingFood(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E8E0D5] bg-white px-4 py-2.5 text-sm font-medium text-[#2D2823] transition hover:bg-[#F3EDE4]"
          >
            <Plus className="h-4 w-4 text-[#5C7C5E]" />
            手动录入
          </button>
        </div>
      </div>

      {/* 搜索与筛选 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A7066]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索食物名称或品牌..."
            className="w-full rounded-2xl border border-[#E8E0D5] bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[#5C7C5E]"
          />
        </div>

        <div className="inline-flex rounded-2xl border border-[#E8E0D5] bg-[#F3EDE4] p-1">
          {(
            [
              { id: 'all', label: `全部 (${foods.length})` },
              {
                id: 'ocr',
                label: `OCR 识别 (${foods.filter((f) => f.source === 'ocr').length})`,
              },
              {
                id: 'manual',
                label: `手动 (${foods.filter((f) => f.source === 'manual').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSourceFilter(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                sourceFilter === tab.id
                  ? 'bg-white text-[#2D2823] shadow-2xs'
                  : 'text-[#7A7066]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 食物卡片列表 */}
      {filteredFoods.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#D8CEC0] bg-white/70 px-6 py-14 text-center">
          <p className="text-sm font-medium text-[#2D2823]">
            没有找到符合条件的食物
          </p>
          <p className="mt-1 text-xs text-[#7A7066]">
            试试点击右上角「OCR 扫包装袋」拍摄营养成分表快速建库
          </p>
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredFoods.map((food) => (
            <div
              key={food.id}
              className="flex flex-col justify-between rounded-3xl border border-[#E8E0D5] bg-white p-4 shadow-2xs transition hover:border-[#D5C9B8]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-base font-semibold text-[#2D2823]">
                        {food.name}
                      </h3>
                      {food.source === 'ocr' && (
                        <span className="shrink-0 rounded-full bg-[#5C7C5E]/15 px-2 py-0.5 text-[10px] font-medium text-[#5C7C5E]">
                          OCR
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#7A7066]">
                      {food.brand ? `${food.brand} · ` : ''}
                      {BASIS_LABELS[food.basisType]}
                      {food.basisType === 'per_serving' && food.servingSizeG
                        ? ` (${food.servingSizeG}g)`
                        : ''}
                    </p>
                  </div>

                  <div className="text-right">
                    <div className="text-base font-bold text-[#2D2823]">
                      {food.caloriesKcal}
                    </div>
                    <div className="text-[10px] text-[#7A7066]">kcal</div>
                  </div>
                </div>

                <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-2xl bg-[#F8F5F0] p-2.5 text-center">
                  <div>
                    <div className="text-[10px] text-[#C98A3E]">碳水</div>
                    <div className="text-xs font-semibold text-[#2D2823]">
                      {food.carbsG}g
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#B85D43]">蛋白质</div>
                    <div className="text-xs font-semibold text-[#2D2823]">
                      {food.proteinG}g
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#8C7A6B]">脂肪</div>
                    <div className="text-xs font-semibold text-[#2D2823]">
                      {food.fatG}g
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-3.5 flex items-center justify-between border-t border-[#E8E0D5] pt-3">
                <button
                  type="button"
                  onClick={() => setQuickAddFood(food)}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#5C7C5E]/12 px-3 py-1.5 text-xs font-medium text-[#5C7C5E] transition hover:bg-[#5C7C5E]/20"
                >
                  <UtensilsCrossed className="h-3.5 w-3.5" />
                  记入今日饮食
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFood(food);
                      setFormOpen(true);
                    }}
                    aria-label="编辑食物"
                    className="rounded-xl p-1.5 text-[#7A7066] hover:bg-[#F3EDE4] hover:text-[#2D2823]"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteFood(food.id)}
                    aria-label="删除食物"
                    className="rounded-xl p-1.5 text-[#7A7066] hover:bg-[#F3EDE4] hover:text-[#B85D43]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <OcrScannerModal open={ocrOpen} onClose={() => setOcrOpen(false)} />

      <FoodFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editingFood={editingFood}
      />

      <AddMealModal
        open={quickAddFood !== null}
        onClose={() => setQuickAddFood(null)}
        logDate={todayString()}
        initialMealType="lunch"
        initialFood={quickAddFood}
      />
    </div>
  );
};
