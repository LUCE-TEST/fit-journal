import React, { useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Check,
  Download,
  Edit3,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  MASTER_CATALOG_SOURCE,
  QUICK_VEGETABLE_IDS,
  toFoodInput,
  type MasterFoodEntry,
} from '../../data/masterFoodCatalog';
import { normalizeFoodCategory } from '../../lib/diet/foodCategory';
import { useApp } from '../../store/AppContext';
import {
  BASIS_LABELS,
  FOOD_CATEGORY_LABELS,
  type FoodCategory,
  type FoodItem,
} from '../../types/domain';
import { FoodFormModal } from './FoodFormModal';

const CAT_BADGE_STYLE: Record<FoodCategory, string> = {
  staple: 'bg-[#C98A3E]/14 text-[#9F6824]',
  meat_egg: 'bg-[#B85D43]/14 text-[#98422B]',
  vegetable: 'bg-[#5C7C5E]/14 text-[#3F5D41]',
};

function toEditableFoodItem(entry: MasterFoodEntry): FoodItem {
  return {
    id: entry.id,
    name: entry.name,
    brand: entry.note ? `${entry.brand} · ${entry.note}` : entry.brand,
    category: entry.category,
    basisType: entry.basisType,
    servingSizeG: entry.servingSizeG ?? 100,
    caloriesKcal: entry.caloriesKcal,
    carbsG: entry.carbsG,
    proteinG: entry.proteinG,
    fatG: entry.fatG,
    source: 'manual',
    rawOcrText: null,
    createdAt: '',
  };
}

export const MasterCatalogView: React.FC = () => {
  const {
    foods,
    masterFoods,
    foodsCatalogCategory,
    setFoodsCatalogCategory,
    pullFoodsFromCatalog,
    saveMasterFood,
    deleteMasterFood,
    resetMasterFoods,
  } = useApp();

  const [search, setSearch] = useState('');
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [pulling, setPulling] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<MasterFoodEntry | null>(null);

  const existingNameSet = useMemo(
    () => new Set(foods.map((f) => f.name.trim().toLowerCase())),
    [foods]
  );

  const vegCountInMine = useMemo(
    () =>
      foods.filter((f) => normalizeFoodCategory(f.category, f) === 'vegetable')
        .length,
    [foods]
  );

  const catalogCounts = useMemo(() => {
    let staple = 0;
    let meat_egg = 0;
    let vegetable = 0;
    for (const item of masterFoods) {
      if (item.category === 'staple') staple++;
      else if (item.category === 'meat_egg') meat_egg++;
      else vegetable++;
    }
    return { staple, meat_egg, vegetable };
  }, [masterFoods]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return masterFoods.filter((entry) => {
      if (
        foodsCatalogCategory !== 'all' &&
        entry.category !== foodsCatalogCategory
      ) {
        return false;
      }
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.brand.toLowerCase().includes(q) ||
        (entry.note ?? '').toLowerCase().includes(q)
      );
    });
  }, [foodsCatalogCategory, masterFoods, search]);

  const checkedSet = useMemo(() => new Set(checkedIds), [checkedIds]);

  const pullableVisibleEntries = useMemo(
    () =>
      filteredEntries.filter(
        (entry) => !existingNameSet.has(entry.name.trim().toLowerCase())
      ),
    [existingNameSet, filteredEntries]
  );

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllVisible = () => {
    const ids = pullableVisibleEntries.map((e) => e.id);
    setCheckedIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const handleClearChecks = () => {
    setCheckedIds([]);
  };

  const handlePullBatch = async (entries: MasterFoodEntry[]) => {
    if (entries.length === 0 || pulling) return;
    setPulling(true);
    try {
      await pullFoodsFromCatalog(entries.map(toFoodInput));
      const pulledSet = new Set(entries.map((e) => e.id));
      setCheckedIds((prev) => prev.filter((id) => !pulledSet.has(id)));
    } finally {
      setPulling(false);
    }
  };

  const handlePullQuickVeg = async () => {
    const quickNames = new Set(['西兰花', '生菜', '菠菜', '黄瓜', '番茄（西红柿）']);
    const entries = masterFoods.filter(
      (e) =>
        (QUICK_VEGETABLE_IDS as readonly string[]).includes(e.id) ||
        quickNames.has(e.name)
    );
    await handlePullBatch(entries);
  };

  const handleSaveMaster = async (
    input: Omit<FoodItem, 'id' | 'createdAt'>,
    editId?: string
  ) => {
    await saveMasterFood(
      {
        name: input.name,
        brand: input.brand,
        category: input.category,
        basisType: input.basisType,
        servingSizeG: input.servingSizeG,
        caloriesKcal: input.caloriesKcal,
        carbsG: input.carbsG,
        proteinG: input.proteinG,
        fatG: input.fatG,
        note: '',
      },
      editId
    );
  };

  const handleResetDefault = async () => {
    if (resetting) return;
    setResetting(true);
    try {
      await resetMasterFoods();
      setCheckedIds([]);
    } finally {
      setResetting(false);
    }
  };

  const selectedEntries = useMemo(
    () =>
      masterFoods.filter(
        (e) =>
          checkedSet.has(e.id) &&
          !existingNameSet.has(e.name.trim().toLowerCase())
      ),
    [checkedSet, existingNameSet, masterFoods]
  );

  return (
    <div className="space-y-4">
      {/* 搜索紧跟双库切换栏，首屏直达食材列表 */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#655E55]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索总库食物（如 牛腱子、红薯、西兰花）"
            className="min-h-[44px] w-full rounded-xl border border-[#E8E0D5] bg-white py-2.5 pl-10 pr-4 text-sm text-[#2D2823] placeholder:text-[#655E55]/75 outline-none focus:border-[#5C7C5E]"
          />
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-[#E8E0D5] bg-[#F3EDE4] p-1">
          {(
            [
              { id: 'all', label: `全部 ${masterFoods.length}` },
              { id: 'staple', label: `主食 ${catalogCounts.staple}` },
              { id: 'meat_egg', label: `肉蛋 ${catalogCounts.meat_egg}` },
              { id: 'vegetable', label: `蔬菜 ${catalogCounts.vegetable}` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFoodsCatalogCategory(tab.id)}
              className={`min-h-[36px] rounded-lg px-3 text-[13px] font-medium transition ${
                foodsCatalogCategory === tab.id
                  ? 'bg-white text-[#2D2823] shadow-2xs'
                  : 'text-[#655E55]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 精简管理行：选择后再展示批量加入工具 */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={pullableVisibleEntries.length === 0}
            onClick={handleSelectAllVisible}
            className="min-h-[36px] rounded-lg border border-[#E8E0D5] bg-white px-2.5 text-[13px] font-medium text-[#2D2823] hover:bg-[#F3EDE4] disabled:opacity-45"
          >
            全选未加入 ({pullableVisibleEntries.length})
          </button>
          {vegCountInMine === 0 && (
            <button
              type="button"
              disabled={pulling}
              onClick={() => void handlePullQuickVeg()}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#EEF4EE] px-2.5 text-[13px] font-medium text-[#3F5D41] hover:bg-[#DCE7DC] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              加入常用 5 种蔬菜
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingEntry(null);
              setFormOpen(true);
            }}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E8E0D5] bg-white px-2.5 text-[13px] font-medium text-[#2D2823] hover:bg-[#F3EDE4]"
          >
            <Plus className="h-3.5 w-3.5 text-[#5C7C5E]" />
            新增条目
          </button>
        </div>

        <details className="text-[13px] text-[#655E55]">
          <summary className="cursor-pointer rounded-lg px-2 py-1 hover:bg-[#F3EDE4]">
            来源与重置
          </summary>
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] px-3 py-2 text-xs text-[#655E55]">
            <BookOpenCheck className="h-4 w-4 shrink-0 text-[#5C7C5E]" />
            <span>参考来源：{MASTER_CATALOG_SOURCE}</span>
            <button
              type="button"
              disabled={resetting}
              onClick={() => void handleResetDefault()}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#E8E0D5] bg-white px-2.5 text-xs font-medium text-[#2D2823] hover:bg-[#F3EDE4] disabled:opacity-50"
            >
              <RotateCcw className="h-3 w-3" />
              恢复默认总库
            </button>
          </div>
        </details>
      </div>

      {/* 仅在有勾选条目时显示批量操作条 */}
      {selectedEntries.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#5C7C5E]/35 bg-[#EEF4EE] px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-[13px] font-medium text-[#365338]">
            <span>已选 {selectedEntries.length} 项</span>
            <button
              type="button"
              onClick={handleClearChecks}
              className="rounded-lg px-2 py-1 text-xs text-[#3F5D41] underline hover:bg-white/60"
            >
              清空
            </button>
          </div>

          <button
            type="button"
            disabled={pulling}
            onClick={() => void handlePullBatch(selectedEntries)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#5C7C5E] px-4 text-[13px] font-semibold text-white transition hover:bg-[#4E6B50] disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {pulling ? '正在加入...' : `批量加入我的库 (${selectedEntries.length})`}
          </button>
        </div>
      )}

      {filteredEntries.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#D8CEC0] bg-white/70 px-6 py-12 text-center">
          <p className="text-sm font-medium text-[#2D2823]">
            总库中未找到匹配「{search}」的食物
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingEntry(null);
              setFormOpen(true);
            }}
            className="mt-3 inline-flex items-center gap-1 rounded-xl bg-[#5C7C5E] px-4 py-2 text-xs font-medium text-white hover:bg-[#4E6B50]"
          >
            <Plus className="h-3.5 w-3.5" />
            直接新增到食物热量总库
          </button>
        </div>
      ) : (
        <>
          {/* 桌面端：热量表（含编辑与删除） */}
          <div className="hidden overflow-hidden rounded-3xl border border-[#E8E0D5] bg-white shadow-2xs md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E8E0D5] bg-[#F8F5F0] text-xs font-semibold text-[#655E55]">
                  <th className="w-10 px-4 py-3 text-center">选</th>
                  <th className="px-3 py-3">食物名称 / 分类</th>
                  <th className="px-3 py-3">计量基准</th>
                  <th className="px-3 py-3 text-right">热量 (kcal)</th>
                  <th className="px-3 py-3 text-right text-[#C98A3E]">
                    碳水 (g)
                  </th>
                  <th className="px-3 py-3 text-right text-[#B85D43]">
                    蛋白质 (g)
                  </th>
                  <th className="px-3 py-3 text-right text-[#8C7A6B]">
                    脂肪 (g)
                  </th>
                  <th className="px-4 py-3 text-right">操作（拉取 / 改 / 删）</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E0D5]/70">
                {filteredEntries.map((entry) => {
                  const alreadyInMine = existingNameSet.has(
                    entry.name.trim().toLowerCase()
                  );
                  const isChecked = checkedSet.has(entry.id);

                  return (
                    <tr
                      key={entry.id}
                      className={`transition ${
                        isChecked ? 'bg-[#F4F8F4]/70' : 'hover:bg-[#F8F5F0]/50'
                      }`}
                    >
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          aria-label={`选择 ${entry.name}`}
                          disabled={alreadyInMine}
                          checked={alreadyInMine || isChecked}
                          onChange={() => toggleCheck(entry.id)}
                          className="h-4 w-4 rounded border-[#D5C9B8] accent-[#5C7C5E]"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#2D2823]">
                            {entry.name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${CAT_BADGE_STYLE[entry.category]}`}
                          >
                            {FOOD_CATEGORY_LABELS[entry.category]}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-[#655E55]">
                          {entry.brand}
                          {entry.note ? ` · ${entry.note}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-[#655E55]">
                        {BASIS_LABELS[entry.basisType]}
                        {entry.basisType === 'per_serving' && entry.servingSizeG
                          ? ` (${entry.servingSizeG}g)`
                          : ''}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-[#2D2823]">
                        {entry.caloriesKcal}
                      </td>
                      <td className="px-3 py-3 text-right font-medium text-[#2D2823]">
                        {entry.carbsG}
                      </td>
                      <td className="px-3 py-3 text-right font-medium text-[#2D2823]">
                        {entry.proteinG}
                      </td>
                      <td className="px-3 py-3 text-right font-medium text-[#2D2823]">
                        {entry.fatG}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {alreadyInMine ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#5C7C5E]/12 px-2.5 py-1 text-xs font-medium text-[#3F5D41]">
                              <Check className="h-3.5 w-3.5" />
                              已在我的库
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={pulling}
                              onClick={() => void handlePullBatch([entry])}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#5C7C5E]/40 bg-white px-2.5 py-1 text-xs font-medium text-[#3F5D41] transition hover:bg-[#5C7C5E] hover:text-white disabled:opacity-50"
                            >
                              <Download className="h-3 w-3" />
                              加入我的库
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setEditingEntry(entry);
                              setFormOpen(true);
                            }}
                            aria-label={`编辑 ${entry.name}`}
                            title="修改总库条目"
                            className="rounded-xl p-1.5 text-[#655E55] hover:bg-[#F3EDE4] hover:text-[#2D2823]"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteMasterFood(entry.id)}
                            aria-label={`删除 ${entry.name}`}
                            title="从总库删除"
                            className="rounded-xl p-1.5 text-[#655E55] hover:bg-[#FDF2EE] hover:text-[#B85D43]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 移动端：触控友好卡片列表 */}
          <div className="grid gap-3 md:hidden">
            {filteredEntries.map((entry) => {
              const alreadyInMine = existingNameSet.has(
                entry.name.trim().toLowerCase()
              );
              const isChecked = checkedSet.has(entry.id);

              return (
                <div
                  key={entry.id}
                  className={`rounded-3xl border bg-white p-4 shadow-2xs ${
                    isChecked ? 'border-[#5C7C5E]' : 'border-[#E8E0D5]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex min-w-0 flex-1 items-start gap-2.5">
                      <input
                        type="checkbox"
                        disabled={alreadyInMine}
                        checked={alreadyInMine || isChecked}
                        onChange={() => toggleCheck(entry.id)}
                        className="mt-1 h-4 w-4 shrink-0 rounded border-[#D5C9B8] accent-[#5C7C5E]"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-[#2D2823]">
                            {entry.name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${CAT_BADGE_STYLE[entry.category]}`}
                          >
                            {FOOD_CATEGORY_LABELS[entry.category]}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-[#655E55]">
                          {entry.brand}
                          {entry.note ? ` · ${entry.note}` : ''} ·{' '}
                          {BASIS_LABELS[entry.basisType]}
                        </div>
                      </div>
                    </label>

                    <div className="shrink-0 text-right">
                      <div className="text-sm font-bold text-[#2D2823]">
                        {entry.caloriesKcal}
                      </div>
                      <div className="text-[10px] text-[#655E55]">kcal</div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F8F5F0] px-3 py-2 text-xs">
                    <span>
                      碳 <strong className="text-[#C98A3E]">{entry.carbsG}g</strong>{' '}
                      · 蛋 <strong className="text-[#B85D43]">{entry.proteinG}g</strong>{' '}
                      · 脂 <strong className="text-[#8C7A6B]">{entry.fatG}g</strong>
                    </span>

                    <div className="flex items-center gap-1">
                      {alreadyInMine ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#5C7C5E]/15 px-2.5 py-1 text-[11px] font-medium text-[#3F5D41]">
                          <Check className="h-3 w-3" />
                          已在库中
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={pulling}
                          onClick={() => void handlePullBatch([entry])}
                          className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-[#5C7C5E] px-3 text-[13px] font-medium text-white"
                        >
                          <Download className="h-3.5 w-3.5" />
                          加入我的库
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEntry(entry);
                          setFormOpen(true);
                        }}
                        aria-label={`编辑 ${entry.name}`}
                        className="rounded-xl p-1.5 text-[#655E55] hover:bg-white hover:text-[#2D2823]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteMasterFood(entry.id)}
                        aria-label={`删除 ${entry.name}`}
                        className="rounded-xl p-1.5 text-[#655E55] hover:bg-white hover:text-[#B85D43]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <FoodFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editingFood={editingEntry ? toEditableFoodItem(editingEntry) : null}
        titleOverride={
          editingEntry ? '修改总库食物营养数据' : '新增食物到热量总库'
        }
        subtitleOverride="修改后将同步保存到你的账号，并可随时拉取到个人饮食库"
        submitLabelOverride={editingEntry ? '保存总库修改' : '添加到食物热量总库'}
        onSaveOverride={handleSaveMaster}
      />
    </div>
  );
};
