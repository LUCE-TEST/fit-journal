import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  Edit3,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { formatDisplayDate, todayString } from '../../lib/date';
import { normalizeFoodCategory } from '../../lib/diet/foodCategory';
import { useApp } from '../../store/AppContext';
import {
  BASIS_LABELS,
  FOOD_CATEGORY_LABELS,
  MEAL_LABELS,
  type FoodCategory,
  type FoodItem,
} from '../../types/domain';
import { AddMealModal } from '../diet/AddMealModal';
import { FoodFormModal } from './FoodFormModal';
import { MasterCatalogView } from './MasterCatalogView';
import { OcrScannerModal } from './OcrScannerModal';

export const FoodsPage: React.FC = () => {
  const {
    foods,
    masterFoods,
    profile,
    foodsView,
    setFoodsView,
    openMasterCatalog,
    openDietPlanner,
    pendingMealDraft,
    finishFoodForMealDraft,
    deleteFood,
    togglePlannedFood,
    clearPlannedFoods,
  } = useApp();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | FoodCategory | 'planned'
  >('all');
  const [ocrOpen, setOcrOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const [quickAddFood, setQuickAddFood] = useState<FoodItem | null>(null);

  // 从昨日晚餐等补记草稿跳过来时，直达拍营养表弹窗并记住关键词
  useEffect(() => {
    if (!pendingMealDraft) return;
    if (pendingMealDraft.searchQuery) {
      setSearch(pendingMealDraft.searchQuery);
    }
    if (pendingMealDraft.openOcr) {
      setOcrOpen(true);
    }
  }, [pendingMealDraft]);

  const plannedSet = useMemo(
    () => new Set(profile.plannedFoodIds ?? []),
    [profile.plannedFoodIds]
  );

  const categoryCounts = useMemo(() => {
    let staple = 0;
    let meat_egg = 0;
    let vegetable = 0;
    for (const f of foods) {
      const cat = normalizeFoodCategory(f.category, f);
      if (cat === 'staple') staple++;
      else if (cat === 'meat_egg') meat_egg++;
      else vegetable++;
    }
    return { staple, meat_egg, vegetable };
  }, [foods]);

  const filteredFoods = useMemo(() => {
    const q = search.trim().toLowerCase();
    return foods.filter((f) => {
      const cat = normalizeFoodCategory(f.category, f);
      if (categoryFilter === 'planned' && !plannedSet.has(f.id)) return false;
      if (
        (categoryFilter === 'staple' ||
          categoryFilter === 'meat_egg' ||
          categoryFilter === 'vegetable') &&
        cat !== categoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) || f.brand.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, foods, plannedSet, search]);

  const plannedFoods = useMemo(
    () => foods.filter((f) => plannedSet.has(f.id)),
    [foods, plannedSet]
  );

  const plannedCategorySummary = useMemo(() => {
    let staple = 0;
    let meat_egg = 0;
    let vegetable = 0;
    for (const f of plannedFoods) {
      const cat = normalizeFoodCategory(f.category, f);
      if (cat === 'staple') staple++;
      else if (cat === 'meat_egg') meat_egg++;
      else vegetable++;
    }
    return { staple, meat_egg, vegetable };
  }, [plannedFoods]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {pendingMealDraft && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#5C7C5E]/35 bg-[#EEF4EE] px-4 py-3 text-[13px] text-[#365338]">
          <span className="font-medium">
            正在为{' '}
            <strong>
              {formatDisplayDate(pendingMealDraft.logDate)} ·{' '}
              {MEAL_LABELS[pendingMealDraft.mealType]}
            </strong>{' '}
            补充食材，保存后自动返回继续记餐
          </span>
          <button
            type="button"
            onClick={() => finishFoodForMealDraft(null)}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-white px-3 text-[13px] font-semibold text-[#3F5D41] ring-1 ring-[#5C7C5E]/25 hover:bg-[#F8F5F0]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回继续记餐
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[#2D2823] sm:text-2xl">
            食物热量库
          </h1>
          <p className="mt-1 text-[13px] text-[#655E55]">
            维护个人饮食库，或从标准总库加入常见食材
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setOcrOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#5C7C5E] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#4E6B50]"
          >
            <Camera className="h-4 w-4" />
            拍营养表
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingFood(null);
              setFormOpen(true);
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E8E0D5] bg-white px-4 py-2 text-sm font-medium text-[#2D2823] transition hover:bg-[#F3EDE4]"
          >
            <Plus className="h-4 w-4 text-[#5C7C5E]" />
            手动录入
          </button>
        </div>
      </div>

      {/* 顶部双库切换（精简文案：「我的 N」「总库 N」） */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E8E0D5] bg-white p-1.5">
        <div className="inline-flex flex-1 gap-1.5 sm:flex-none">
          <button
            type="button"
            onClick={() => setFoodsView('mine')}
            className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-medium transition sm:flex-none ${
              foodsView === 'mine'
                ? 'bg-[#5C7C5E] text-white'
                : 'text-[#655E55] hover:bg-[#F8F5F0] hover:text-[#2D2823]'
            }`}
          >
            <UtensilsCrossed className="h-4 w-4" />
            我的 {foods.length}
          </button>

          <button
            type="button"
            onClick={() => setFoodsView('master')}
            className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-medium transition sm:flex-none ${
              foodsView === 'master'
                ? 'bg-[#5C7C5E] text-white'
                : 'text-[#655E55] hover:bg-[#F8F5F0] hover:text-[#2D2823]'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            总库 {masterFoods.length}
          </button>
        </div>

        <button
          type="button"
          onClick={() => openDietPlanner('smart')}
          className="inline-flex min-h-[40px] items-center gap-1 rounded-xl px-3 text-[13px] font-medium text-[#3F5D41] transition hover:bg-[#EEF4EE]"
        >
          返回配餐
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {foodsView === 'master' ? (
        <MasterCatalogView />
      ) : (
        <>

      {/* 已标记今日食材汇总条 */}
      {plannedFoods.length > 0 && (
        <div className="flex flex-col gap-3 rounded-3xl border border-[#5C7C5E]/30 bg-[#EEF4EE]/75 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#5C7C5E] text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[#2D2823]">
                已标记今日要吃的食材（{plannedFoods.length} 项）
              </div>
              <div className="mt-0.5 text-xs text-[#516652]">
                ① 主食类 {plannedCategorySummary.staple} 项 · ② 肉蛋类{' '}
                {plannedCategorySummary.meat_egg} 项 · ③ 蔬菜类{' '}
                {plannedCategorySummary.vegetable} 项
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void clearPlannedFoods()}
              className="rounded-xl border border-[#D4DFD4] bg-white px-3 py-2 text-xs font-medium text-[#655E55] hover:text-[#2D2823]"
            >
              清空标记
            </button>
            <button
              type="button"
              onClick={() => openDietPlanner('marked')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C7C5E] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#4E6B50]"
            >
              查看自动配餐计算
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 搜索与筛选 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#655E55]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索食物名称或品牌..."
            className="w-full rounded-2xl border border-[#E8E0D5] bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[#5C7C5E]"
          />
        </div>

        <div className="inline-flex flex-wrap rounded-2xl border border-[#E8E0D5] bg-[#F3EDE4] p-1">
          {(
            [
              { id: 'all', label: `全部 (${foods.length})` },
              {
                id: 'staple',
                label: `主食类 (${categoryCounts.staple})`,
              },
              {
                id: 'meat_egg',
                label: `肉蛋类 (${categoryCounts.meat_egg})`,
              },
              {
                id: 'vegetable',
                label: `蔬菜类 (${categoryCounts.vegetable})`,
              },
              {
                id: 'planned',
                label: `今日要吃 (${plannedFoods.length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                categoryFilter === tab.id
                  ? 'bg-white text-[#2D2823] shadow-2xs'
                  : 'text-[#655E55]'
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
          <p className="mt-1 text-xs text-[#655E55]">
            可以从「食物热量总库」一键拉取常见食材，或点击右上角「OCR 扫包装袋」录入
          </p>
          <button
            type="button"
            onClick={() =>
              openMasterCatalog(
                categoryFilter === 'staple' ||
                  categoryFilter === 'meat_egg' ||
                  categoryFilter === 'vegetable'
                  ? categoryFilter
                  : 'all'
              )
            }
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#5C7C5E] px-4 py-2 text-xs font-medium text-white hover:bg-[#4E6B50]"
          >
            前往食物热量总库拉取
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredFoods.map((food) => {
            const isPlanned = plannedSet.has(food.id);
            const cat = normalizeFoodCategory(food.category, food);
            const catLabel = FOOD_CATEGORY_LABELS[cat];
            const catClass =
              cat === 'staple'
                ? 'bg-[#C98A3E]/14 text-[#9F6824]'
                : cat === 'meat_egg'
                  ? 'bg-[#B85D43]/14 text-[#98422B]'
                  : 'bg-[#5C7C5E]/14 text-[#3F5D41]';

            return (
              <div
                key={food.id}
                className={`flex flex-col justify-between rounded-3xl border bg-white p-4 shadow-2xs transition ${
                  isPlanned
                    ? 'border-[#5C7C5E] ring-1 ring-[#5C7C5E]/30'
                    : 'border-[#E8E0D5] hover:border-[#D5C9B8]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-base font-semibold text-[#2D2823]">
                          {food.name}
                        </h3>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${catClass}`}
                        >
                          {catLabel}
                        </span>
                        {food.source === 'ocr' && (
                          <span className="shrink-0 rounded-full bg-[#5C7C5E]/15 px-2 py-0.5 text-[10px] font-medium text-[#5C7C5E]">
                            OCR
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#655E55]">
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
                      <div className="text-[10px] text-[#655E55]">kcal</div>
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

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E0D5] pt-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void togglePlannedFood(food.id)}
                      className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                        isPlanned
                          ? 'bg-[#5C7C5E] text-white'
                          : 'border border-[#E8E0D5] bg-[#F8F5F0] text-[#2D2823] hover:border-[#5C7C5E] hover:text-[#5C7C5E]'
                      }`}
                    >
                      {isPlanned && <Check className="h-3.5 w-3.5" />}
                      {isPlanned ? '今日要吃' : '标记今日吃'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setQuickAddFood(food)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#5C7C5E]/12 px-2.5 py-1.5 text-xs font-medium text-[#5C7C5E] transition hover:bg-[#5C7C5E]/20"
                    >
                      <UtensilsCrossed className="h-3.5 w-3.5" />
                      记入
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingFood(food);
                        setFormOpen(true);
                      }}
                      aria-label="编辑食物"
                      className="rounded-xl p-1.5 text-[#655E55] hover:bg-[#F3EDE4] hover:text-[#2D2823]"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteFood(food.id)}
                      aria-label="删除食物"
                      className="rounded-xl p-1.5 text-[#655E55] hover:bg-[#F3EDE4] hover:text-[#B85D43]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      <OcrScannerModal
        open={ocrOpen}
        onClose={() => setOcrOpen(false)}
        onSaved={(created) => {
          if (pendingMealDraft) finishFoodForMealDraft(created);
        }}
      />

      <FoodFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editingFood={editingFood}
        onSaved={(created) => {
          if (pendingMealDraft && !editingFood) {
            finishFoodForMealDraft(created);
          }
        }}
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
