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
import { formatDisplayDate } from '../../lib/date';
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
    selectedDietDate,
    pendingMealDraft,
    pendingFoodsAction,
    clearPendingFoodsAction,
    completeMealDraftWithFood,
    returnToMealDraft,
    foodsView,
    setFoodsView,
    openMasterCatalog,
    openDietPlanner,
    deleteFood,
    togglePlannedFood,
    clearPlannedFoods,
  } = useApp();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FoodCategory>(
    'all'
  );
  const [onlyPlanned, setOnlyPlanned] = useState(false);
  const [ocrOpen, setOcrOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const [quickAddFood, setQuickAddFood] = useState<FoodItem | null>(null);

  // 从饮食补记跳转过来时，自动直达扫码或手动录入弹窗
  useEffect(() => {
    if (pendingFoodsAction === 'ocr') {
      setFoodsView('mine');
      setOcrOpen(true);
      clearPendingFoodsAction();
    } else if (pendingFoodsAction === 'manual') {
      setFoodsView('mine');
      setEditingFood(null);
      setFormOpen(true);
      clearPendingFoodsAction();
    }
  }, [clearPendingFoodsAction, pendingFoodsAction, setFoodsView]);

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
      if (onlyPlanned && !plannedSet.has(f.id)) return false;
      if (categoryFilter !== 'all' && cat !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) || f.brand.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, foods, onlyPlanned, plannedSet, search]);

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
    <div className="space-y-5">
      {/* 跨页补记返航提示条 */}
      {pendingMealDraft && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent-line bg-accent-soft px-4 py-3">
          <div className="text-sm text-ink">
            正在为{' '}
            <strong className="text-accent-strong">
              {formatDisplayDate(pendingMealDraft.logDate)} ·{' '}
              {MEAL_LABELS[pendingMealDraft.mealType]}
            </strong>{' '}
            补录食物
            {pendingMealDraft.searchKeyword
              ? `（关键词：${pendingMealDraft.searchKeyword}）`
              : ''}
          </div>
          <button
            type="button"
            onClick={returnToMealDraft}
            className="btn btn-primary btn-sm"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回继续记餐
          </button>
        </div>
      )}

      <div className="page-head">
        <div>
          <h1 className="page-title">食物热量与营养库</h1>
          <p className="page-sub">
            维护个人饮食库（扫码 / 手动录入），或从国标热量总库一键拉取常见食材
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setOcrOpen(true)}
            className="btn btn-primary"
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
            className="btn btn-secondary"
          >
            <Plus className="h-4 w-4 text-accent" />
            手动录入
          </button>
        </div>
      </div>

      {/* 顶部双库视图切换：我的饮食库 vs 食物热量总库 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-surface p-2">
        <div className="inline-flex flex-1 flex-wrap gap-1.5 sm:flex-none">
          <button
            type="button"
            onClick={() => setFoodsView('mine')}
            className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold transition-colors sm:flex-none ${
              foodsView === 'mine'
                ? 'bg-accent text-white'
                : 'text-muted hover:bg-subtle hover:text-ink'
            }`}
          >
            <UtensilsCrossed className="h-4 w-4" />
            我的饮食库 ({foods.length})
          </button>

          <button
            type="button"
            onClick={() => setFoodsView('master')}
            className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold transition-colors sm:flex-none ${
              foodsView === 'master'
                ? 'bg-accent text-white'
                : 'text-muted hover:bg-subtle hover:text-ink'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            食物热量总库 ({masterFoods.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => openDietPlanner('smart')}
          className="inline-flex min-h-10 items-center gap-1 rounded-full border border-line bg-subtle px-3.5 text-xs font-semibold text-ink transition-colors hover:border-ink"
        >
          去智能配餐
          <ArrowRight className="h-3.5 w-3.5 text-accent" />
        </button>
      </div>

      {foodsView === 'master' ? (
        <MasterCatalogView />
      ) : (
        <>
          {/* 搜索优先展示 + 精简 4 分类 + 今日要吃开关 */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                aria-label="搜索我的饮食库"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索食物名称或品牌..."
                className="field pl-10"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div
                className="segmented flex-wrap"
                role="group"
                aria-label="食物分类筛选"
              >
                {(
                  [
                    { id: 'all', label: `全部 (${foods.length})` },
                    { id: 'staple', label: `主食 (${categoryCounts.staple})` },
                    {
                      id: 'meat_egg',
                      label: `肉蛋 (${categoryCounts.meat_egg})`,
                    },
                    {
                      id: 'vegetable',
                      label: `蔬菜 (${categoryCounts.vegetable})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={categoryFilter === tab.id}
                    onClick={() => setCategoryFilter(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {(plannedFoods.length > 0 || onlyPlanned) && (
                <button
                  type="button"
                  aria-pressed={onlyPlanned}
                  onClick={() => setOnlyPlanned((v) => !v)}
                  className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                    onlyPlanned
                      ? 'border-accent bg-accent text-white'
                      : 'border-accent-line bg-accent-soft text-accent-strong'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  仅看今日要吃 ({plannedFoods.length})
                </button>
              )}
            </div>
          </div>

          {/* 已标记今日食材汇总条 */}
          {plannedFoods.length > 0 && (
            <div className="flex flex-col gap-3 rounded-3xl border border-accent-line bg-accent-soft/75 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-accent text-white">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-ink">
                    已标记今日要吃的食材（{plannedFoods.length} 项）
                  </div>
                  <div className="mt-0.5 text-xs text-accent-strong">
                    ① 主食 {plannedCategorySummary.staple} 项 · ② 肉蛋{' '}
                    {plannedCategorySummary.meat_egg} 项 · ③ 蔬菜{' '}
                    {plannedCategorySummary.vegetable} 项
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void clearPlannedFoods()}
                  className="btn btn-secondary btn-sm"
                >
                  清空标记
                </button>
                <button
                  type="button"
                  onClick={() => openDietPlanner('marked')}
                  className="btn btn-primary btn-sm"
                >
                  生成配餐方案
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* 食物卡片列表 */}
          {filteredFoods.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-line-strong bg-surface px-6 py-12 text-center">
              <p className="text-sm font-semibold text-ink">
                没有找到符合条件的食物
              </p>
              <p className="mt-1 text-xs text-muted">
                可以从「食物热量总库」拉取常见食材，或点击右上角「OCR 扫包装袋」录入
              </p>
              <button
                type="button"
                onClick={() => openMasterCatalog(categoryFilter)}
                className="btn btn-primary btn-sm mt-4"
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
                    ? 'bg-carbs/14 text-carbs-strong'
                    : cat === 'meat_egg'
                      ? 'bg-protein/14 text-protein-strong'
                      : 'bg-accent/14 text-accent-strong';

                return (
                  <div
                    key={food.id}
                    className={`flex flex-col justify-between rounded-3xl border bg-surface p-4 transition-colors ${
                      isPlanned
                        ? 'border-accent ring-1 ring-accent/30'
                        : 'border-line hover:border-line-strong'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="truncate text-base font-bold text-ink">
                              {food.name}
                            </h3>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${catClass}`}
                            >
                              {catLabel}
                            </span>
                            {food.source === 'ocr' && (
                              <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-strong">
                                OCR
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-muted">
                            {food.brand ? `${food.brand} · ` : ''}
                            {BASIS_LABELS[food.basisType]}
                            {food.basisType === 'per_serving' && food.servingSizeG
                              ? ` (${food.servingSizeG}g)`
                              : ''}
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="num text-base font-bold text-ink">
                            {food.caloriesKcal}
                          </div>
                          <div className="text-xs text-muted">kcal</div>
                        </div>
                      </div>

                      <div className="num mt-3.5 grid grid-cols-3 gap-2 rounded-2xl bg-subtle p-2.5 text-center">
                        <div>
                          <div className="text-xs text-carbs-strong">碳水</div>
                          <div className="text-xs font-semibold text-ink">
                            {food.carbsG}g
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-protein-strong">
                            蛋白质
                          </div>
                          <div className="text-xs font-semibold text-ink">
                            {food.proteinG}g
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-fat">脂肪</div>
                          <div className="text-xs font-semibold text-ink">
                            {food.fatG}g
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void togglePlannedFood(food.id)}
                          className={`inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-xs font-semibold transition-colors ${
                            isPlanned
                              ? 'bg-accent text-white'
                              : 'border border-line bg-subtle text-ink hover:border-accent hover:text-accent'
                          }`}
                        >
                          {isPlanned && <Check className="h-3.5 w-3.5" />}
                          {isPlanned ? '今日要吃' : '标记今日吃'}
                        </button>

                        <button
                          type="button"
                          onClick={() => setQuickAddFood(food)}
                          className="inline-flex min-h-9 items-center gap-1 rounded-full bg-accent-soft px-3 text-xs font-semibold text-accent-strong transition-colors hover:bg-accent hover:text-white"
                        >
                          <UtensilsCrossed className="h-3.5 w-3.5" />
                          记入饮食
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFood(food);
                            setFormOpen(true);
                          }}
                          aria-label={`编辑 ${food.name}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-sunken hover:text-ink"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteFood(food.id)}
                          aria-label={`删除 ${food.name}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-sunken hover:text-protein"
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
        initialName={pendingMealDraft?.searchKeyword || ''}
        onSaved={(created) => {
          if (pendingMealDraft) {
            completeMealDraftWithFood(created);
          }
        }}
      />

      <FoodFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editingFood={editingFood}
        initialName={!editingFood ? pendingMealDraft?.searchKeyword || '' : ''}
        onSaved={(created) => {
          if (pendingMealDraft) {
            completeMealDraftWithFood(created);
          }
        }}
      />

      <AddMealModal
        open={quickAddFood !== null}
        onClose={() => setQuickAddFood(null)}
        logDate={selectedDietDate}
        initialMealType={pendingMealDraft?.mealType ?? 'lunch'}
        initialFood={quickAddFood}
      />
    </div>
  );
};
