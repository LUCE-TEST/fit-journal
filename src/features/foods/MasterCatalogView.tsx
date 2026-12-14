import React, { useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Check,
  Download,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  MASTER_CATALOG_SOURCE,
  MASTER_FOOD_CATALOG,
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
} from '../../types/domain';

const CAT_BADGE_STYLE: Record<FoodCategory, string> = {
  staple: 'bg-[#C98A3E]/14 text-[#9F6824]',
  meat_egg: 'bg-[#B85D43]/14 text-[#98422B]',
  vegetable: 'bg-[#5C7C5E]/14 text-[#3F5D41]',
};

export const MasterCatalogView: React.FC = () => {
  const {
    foods,
    foodsCatalogCategory,
    setFoodsCatalogCategory,
    pullFoodsFromCatalog,
  } = useApp();

  const [search, setSearch] = useState('');
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [pulling, setPulling] = useState(false);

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
    for (const item of MASTER_FOOD_CATALOG) {
      if (item.category === 'staple') staple++;
      else if (item.category === 'meat_egg') meat_egg++;
      else vegetable++;
    }
    return { staple, meat_egg, vegetable };
  }, []);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return MASTER_FOOD_CATALOG.filter((entry) => {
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
  }, [foodsCatalogCategory, search]);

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
    const entries = MASTER_FOOD_CATALOG.filter((e) =>
      (QUICK_VEGETABLE_IDS as readonly string[]).includes(e.id)
    );
    await handlePullBatch(entries);
  };

  const selectedEntries = useMemo(
    () =>
      MASTER_FOOD_CATALOG.filter(
        (e) =>
          checkedSet.has(e.id) &&
          !existingNameSet.has(e.name.trim().toLowerCase())
      ),
    [checkedSet, existingNameSet]
  );

  return (
    <div className="space-y-4">
      {/* 权威数据来源说明 */}
      <div className="flex flex-col gap-3 rounded-3xl border border-[#5C7C5E]/25 bg-[#F4F8F4] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#5C7C5E] text-white">
            <BookOpenCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-[#2D2823]">
              日常食物热量参考总库（{MASTER_FOOD_CATALOG.length} 项）
            </div>
            <p className="mt-0.5 text-xs text-[#516652]">
              数据来源：{MASTER_CATALOG_SOURCE}。勾选日常能买到的食物一键拉取到「我的饮食库」，即可参与按体重智能配餐。
            </p>
          </div>
        </div>

        {vegCountInMine === 0 && (
          <button
            type="button"
            disabled={pulling}
            onClick={() => void handlePullQuickVeg()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#5C7C5E] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#4E6B50] disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            一键拉取 5 种常用减脂蔬菜
          </button>
        )}
      </div>

      {/* 搜索与三分类筛选 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A7066]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索总库食物（如 牛腱子、红薯、西兰花、生重/熟重）..."
            className="w-full rounded-2xl border border-[#E8E0D5] bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[#5C7C5E]"
          />
        </div>

        <div className="inline-flex flex-wrap rounded-2xl border border-[#E8E0D5] bg-[#F3EDE4] p-1">
          {(
            [
              { id: 'all', label: `全部 (${MASTER_FOOD_CATALOG.length})` },
              { id: 'staple', label: `主食类 (${catalogCounts.staple})` },
              { id: 'meat_egg', label: `肉蛋类 (${catalogCounts.meat_egg})` },
              { id: 'vegetable', label: `蔬菜类 (${catalogCounts.vegetable})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFoodsCatalogCategory(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                foodsCatalogCategory === tab.id
                  ? 'bg-white text-[#2D2823] shadow-2xs'
                  : 'text-[#7A7066]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 批量多选操作栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E8E0D5] bg-white px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#7A7066]">
          <button
            type="button"
            disabled={pullableVisibleEntries.length === 0}
            onClick={handleSelectAllVisible}
            className="rounded-lg border border-[#E8E0D5] bg-[#F8F5F0] px-2.5 py-1 font-medium text-[#2D2823] hover:bg-[#F3EDE4] disabled:opacity-45"
          >
            全选当前未拉取项 ({pullableVisibleEntries.length})
          </button>
          {selectedEntries.length > 0 && (
            <button
              type="button"
              onClick={handleClearChecks}
              className="rounded-lg px-2 py-1 text-[#7A7066] hover:text-[#2D2823]"
            >
              清空勾选
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={selectedEntries.length === 0 || pulling}
          onClick={() => void handlePullBatch(selectedEntries)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C7C5E] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#4E6B50] disabled:opacity-45"
        >
          <Download className="h-3.5 w-3.5" />
          {pulling
            ? '正在拉取...'
            : `一键拉取选中 (${selectedEntries.length}) 到我的饮食库`}
        </button>
      </div>

      {filteredEntries.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#D8CEC0] bg-white/70 px-6 py-12 text-center">
          <p className="text-sm font-medium text-[#2D2823]">
            总库中未找到匹配「{search}」的食物
          </p>
          <p className="mt-1 text-xs text-[#7A7066]">
            若为成品包装食品，也可直接点击右上角「OCR 扫包装袋」或「手动录入」添加到我的饮食库
          </p>
        </div>
      ) : (
        <>
          {/* 桌面端：热量表 */}
          <div className="hidden overflow-hidden rounded-3xl border border-[#E8E0D5] bg-white shadow-2xs md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E8E0D5] bg-[#F8F5F0] text-xs font-semibold text-[#7A7066]">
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
                  <th className="px-4 py-3 text-right">操作</th>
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
                        <div className="mt-0.5 text-xs text-[#7A7066]">
                          {entry.brand}
                          {entry.note ? ` · ${entry.note}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-[#7A7066]">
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
                      <td className="px-4 py-3 text-right">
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
                            className="inline-flex items-center gap-1 rounded-xl border border-[#5C7C5E]/40 bg-white px-3 py-1 text-xs font-medium text-[#5C7C5E] transition hover:bg-[#5C7C5E] hover:text-white disabled:opacity-50"
                          >
                            <Download className="h-3 w-3" />
                            拉取
                          </button>
                        )}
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
                        <div className="mt-0.5 text-xs text-[#7A7066]">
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
                      <div className="text-[10px] text-[#7A7066]">kcal</div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl bg-[#F8F5F0] px-3 py-2 text-xs">
                    <span>
                      碳 <strong className="text-[#C98A3E]">{entry.carbsG}g</strong>{' '}
                      · 蛋 <strong className="text-[#B85D43]">{entry.proteinG}g</strong>{' '}
                      · 脂 <strong className="text-[#8C7A6B]">{entry.fatG}g</strong>
                    </span>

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
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#5C7C5E] px-2.5 py-1 text-[11px] font-medium text-white"
                      >
                        <Download className="h-3 w-3" />
                        拉取
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
