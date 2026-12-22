import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flame,
  Plus,
  Sparkles,
} from 'lucide-react';
import { Modal } from '../../components/Modal';
import {
  MASTER_FOOD_CATALOG,
  toFoodInput,
  type MasterFoodEntry,
} from '../../data/masterFoodCatalog';
import {
  COOKING_WINE_TIP,
  MEAT_SPICE_GUIDES,
  RECIPE_CATALOG,
  RECIPE_CATEGORY_LABELS,
  type RecipeCategory,
  type RecipeIngredientSlot,
} from '../../data/recipeCatalog';
import {
  buildTodayRecommendedMenu,
  matchFoodToSlot,
  type DailyFoodInput,
  type RecipeMatchResult,
} from '../../lib/diet/recipeMatcher';
import { useApp } from '../../store/AppContext';
import type { FoodItem } from '../../types/domain';

interface RecipeRecommendationPanelProps {
  dailyFoods: DailyFoodInput[];
  sourceLabel: string;
  riceWaterRatio: number;
  onOpenPlannerForAi?: () => void;
}

type CookbookTab = 'all' | RecipeCategory | 'spice_guide';

const TIER_META = {
  ready: {
    label: '可直接开做',
    className: 'bg-[#EEF4EE] text-[#3F5D41] ring-1 ring-[#5C7C5E]/25',
  },
  almost: {
    label: '差 1 味',
    className: 'bg-[#FFFBF5] text-[#8F591B] ring-1 ring-[#C98A3E]/35',
  },
  partial: {
    label: '部分匹配',
    className: 'bg-[#F3EDE4] text-[#655E55] ring-1 ring-[#E8E0D5]',
  },
  unmatched: {
    label: '可按菜配料',
    className: 'bg-[#F8F5F0] text-[#655E55] ring-1 ring-[#E8E0D5]',
  },
} as const;

function formatAmount(amountG?: number): string {
  if (!amountG || amountG <= 0) return '';
  return ` ${Math.round(amountG)}g`;
}

export const RecipeRecommendationPanel: React.FC<
  RecipeRecommendationPanelProps
> = ({ dailyFoods, sourceLabel, riceWaterRatio, onOpenPlannerForAi }) => {
  const {
    foods,
    masterFoods,
    profile,
    saveFood,
    setPlannedFoods,
    setDietPlanSource,
    setActiveTab,
    showToast,
  } = useApp();

  const [showAllMatches, setShowAllMatches] = useState(false);
  const [cookbookOpen, setCookbookOpen] = useState(false);
  const [cookbookTab, setCookbookTab] = useState<CookbookTab>('all');
  const [detailRecipeId, setDetailRecipeId] = useState<string | null>(null);
  const [detailFromCookbook, setDetailFromCookbook] = useState(false);
  const [busyRecipeId, setBusyRecipeId] = useState<string | null>(null);

  const recommendation = useMemo(
    () => buildTodayRecommendedMenu(dailyFoods, riceWaterRatio),
    [dailyFoods, riceWaterRatio]
  );

  const detailMatch = useMemo(() => {
    if (!detailRecipeId) return null;
    return (
      recommendation.allMatches.find((m) => m.recipe.id === detailRecipeId) ??
      null
    );
  }, [detailRecipeId, recommendation.allMatches]);

  const otherMatched = useMemo(() => {
    const featuredIds = new Set(
      recommendation.featuredCombo.map((r) => r.recipe.id)
    );
    return [
      ...recommendation.readyRecipes,
      ...recommendation.almostRecipes,
      ...recommendation.partialRecipes,
    ].filter((r) => !featuredIds.has(r.recipe.id));
  }, [recommendation]);

  const filteredCookbook = useMemo(() => {
    if (cookbookTab === 'spice_guide') return [];
    if (cookbookTab === 'all') return recommendation.allMatches;
    return recommendation.allMatches.filter(
      (item) => item.recipe.category === cookbookTab
    );
  }, [cookbookTab, recommendation.allMatches]);

  const findMasterEntryForSlot = (
    slot: RecipeIngredientSlot
  ): MasterFoodEntry | undefined => {
    const staticEntry = MASTER_FOOD_CATALOG.find(
      (m) => m.id === slot.masterFoodId
    );
    if (staticEntry) {
      const serverMatch = masterFoods.find(
        (m) => m.name.trim().toLowerCase() === staticEntry.name.trim().toLowerCase()
      );
      return serverMatch ?? staticEntry;
    }
    return masterFoods.find((m) =>
      slot.keywords.some((kw) =>
        m.name.toLowerCase().includes(kw.toLowerCase())
      )
    );
  };

  const ensureSlotFoodInLibrary = async (
    slot: RecipeIngredientSlot,
    workingFoods: FoodItem[]
  ): Promise<FoodItem | null> => {
    const existing = workingFoods.find((f) => matchFoodToSlot(f, slot));
    if (existing) return existing;

    const entry = findMasterEntryForSlot(slot);
    if (!entry) return null;

    const existingExact = workingFoods.find(
      (f) => f.name.trim().toLowerCase() === entry.name.trim().toLowerCase()
    );
    if (existingExact) return existingExact;

    const created = await saveFood(toFoodInput(entry));
    workingFoods.push(created);
    return created;
  };

  const handleEquipSlots = async (
    match: RecipeMatchResult,
    mode: 'missing' | 'all_core'
  ) => {
    if (busyRecipeId) return;
    setBusyRecipeId(match.recipe.id);
    try {
      const workingFoods = [...foods];
      const targetSlots =
        mode === 'missing'
          ? match.missingCore
          : match.recipe.ingredients.filter((s) => s.isCore);

      const idsToMark = new Set<string>(profile.plannedFoodIds ?? []);

      // 如果是从“补齐缺料”出发，同时保留当前已命中的核心食材，防止丢失原本搭配
      if (mode === 'missing') {
        for (const hit of match.matchedCore) {
          idsToMark.add(hit.food.id);
        }
      }

      let addedCount = 0;
      const missingNames: string[] = [];

      for (const slot of targetSlots) {
        const alreadyInDaily = match.matchedCore.find(
          (h) => h.slot.key === slot.key
        );
        if (alreadyInDaily) {
          idsToMark.add(alreadyInDaily.food.id);
          continue;
        }
        const beforeLen = workingFoods.length;
        const resolved = await ensureSlotFoodInLibrary(slot, workingFoods);
        if (resolved) {
          idsToMark.add(resolved.id);
          if (workingFoods.length > beforeLen) addedCount += 1;
          missingNames.push(resolved.name);
        }
      }

      await setPlannedFoods(Array.from(idsToMark));
      setDietPlanSource('marked');

      if (missingNames.length > 0) {
        showToast(
          `已为「${match.recipe.name}」补齐 ${missingNames.join('、')}${
            addedCount > 0 ? '（已加入饮食库）' : ''
          }，并标记为今日要吃`
        );
      } else {
        showToast(`「${match.recipe.name}」所需食材已全部在今日要吃清单中`);
      }

      if (detailRecipeId === match.recipe.id) {
        setDetailRecipeId(null);
        setDetailFromCookbook(false);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : '补齐食材失败，请稍后重试',
        'error'
      );
    } finally {
      setBusyRecipeId(null);
    }
  };

  const openRecipeDetail = (recipeId: string, fromCookbook = false) => {
    setDetailFromCookbook(fromCookbook);
    setCookbookOpen(false);
    setDetailRecipeId(recipeId);
  };

  const closeRecipeDetail = () => {
    setDetailRecipeId(null);
    if (detailFromCookbook) {
      setDetailFromCookbook(false);
      setCookbookOpen(true);
    }
  };

  const renderMatchCard = (match: RecipeMatchResult, compact = false) => {
    const tier = TIER_META[match.tier];
    const isBusy = busyRecipeId === match.recipe.id;

    return (
      <div
        key={match.recipe.id}
        className="flex flex-col justify-between rounded-xl border border-[#E8E0D5] bg-[#FAF7F2]/80 p-3.5 transition hover:border-[#C9BEA8]"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-[#EFE8DD] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#655E55]">
                  {match.recipe.code}
                </span>
                <span className="text-[11px] font-medium text-[#655E55]">
                  {match.recipe.categoryLabel}
                </span>
                <span className="inline-flex items-center gap-0.5 text-[11px] text-[#655E55]">
                  <Clock className="h-3 w-3" />
                  {match.recipe.prepMinutes}m
                </span>
              </div>
              <h3 className="mt-1 truncate text-[15px] font-semibold text-[#2D2823]">
                {match.recipe.name}
              </h3>
            </div>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${tier.className}`}
            >
              {tier.label}
            </span>
          </div>

          {!compact && (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#655E55]">
              {match.recipe.highlight}
            </p>
          )}

          {/* 已命中 & 缺少的核心食材 */}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {match.matchedCore.map((hit) => (
              <span
                key={`hit-${hit.slot.key}`}
                className="inline-flex items-center gap-1 rounded-full bg-[#EEF4EE] px-2 py-0.5 text-[11px] font-medium text-[#3F5D41] tabular-nums"
              >
                <Check className="h-3 w-3" />
                {hit.food.name}
                {formatAmount(hit.amountG)}
              </span>
            ))}
            {match.missingCore.map((miss) => (
              <span
                key={`miss-${miss.key}`}
                className="inline-flex items-center gap-0.5 rounded-full bg-[#FFFBF5] px-2 py-0.5 text-[11px] font-medium text-[#8F591B] ring-1 ring-[#C98A3E]/30"
              >
                缺 {miss.label}
              </span>
            ))}
            {match.riceSynergy && (
              <span className="rounded-full bg-[#FFF8ED] px-2 py-0.5 text-[11px] font-medium text-[#8F591B]">
                配米饭下饭
              </span>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E8E0D5]/80 pt-2.5">
          <button
            type="button"
            onClick={() => openRecipeDetail(match.recipe.id, false)}
            className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-lg border border-[#E8E0D5] bg-white px-2.5 text-xs font-medium text-[#2D2823] transition hover:bg-[#F3EDE4]"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#5C7C5E]" />
            查看做法
          </button>

          {match.missingCore.length > 0 && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                void handleEquipSlots(
                  match,
                  match.matchedCore.length > 0 ? 'missing' : 'all_core'
                )
              }
              className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-lg bg-[#5C7C5E] px-2.5 text-xs font-medium text-white transition hover:bg-[#4E6B50] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {isBusy
                ? '正在加入...'
                : match.matchedCore.length > 0
                  ? '补齐缺料到今日'
                  : '按此菜配齐'}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <section
        aria-label="今日菜谱推荐"
        className="rounded-2xl border border-[#E8E0D5] bg-white p-4 sm:p-5"
      >
        {/* 头部标题与统计 */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <ChefHat className="h-4 w-4 shrink-0 text-[#C98A3E]" />
              <h2 className="text-[15px] font-semibold text-[#2D2823] sm:text-base">
                今日菜谱推荐
              </h2>
              {recommendation.readyRecipes.length > 0 && (
                <span className="rounded-full bg-[#EEF4EE] px-2 py-0.5 text-xs font-semibold text-[#3F5D41]">
                  可直做 {recommendation.readyRecipes.length}
                </span>
              )}
              {recommendation.almostRecipes.length > 0 && (
                <span className="rounded-full bg-[#FFFBF5] px-2 py-0.5 text-xs font-semibold text-[#8F591B] ring-1 ring-[#C98A3E]/30">
                  差 1 味 {recommendation.almostRecipes.length}
                </span>
              )}
            </div>
            <p className="mt-1 text-[13px] text-[#655E55]">
              {sourceLabel}（{dailyFoods.length} 种）· 智能匹配抖音收藏{' '}
              {RECIPE_CATALOG.length} 道菜谱
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setCookbookTab('all');
              setCookbookOpen(true);
            }}
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 text-[13px] font-medium text-[#2D2823] transition hover:bg-[#F3EDE4]"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#5C7C5E]" />
            全部菜谱 ({RECIPE_CATALOG.length})
          </button>
        </div>

        {/* 未命中提示 */}
        {!recommendation.hasMatchedRecipes && (
          <div className="mt-3 rounded-xl border border-dashed border-[#D8CEC0] bg-[#FAF7F2] px-3.5 py-2.5 text-[13px] text-[#655E55]">
            {dailyFoods.length === 0
              ? '还没有选定今日食材，下面为你推荐 3 道新手友好家常菜，点「按此菜配齐」即可一键加入今日清单。'
              : '今日已选食材暂未命中收藏菜谱，可点下方推荐菜一键配齐，或先去饮食库切换食材。'}
          </div>
        )}

        {/* 主推荐区：3 道均衡搭配 */}
        <div className="mt-3.5 grid gap-3 md:grid-cols-3">
          {recommendation.featuredCombo.map((match) => renderMatchCard(match))}
        </div>

        {/* 蒸米饭 / 主食搭配提示 */}
        {recommendation.stapleNote && (
          <div className="mt-3 rounded-xl border border-[#C98A3E]/25 bg-[#FFFBF5] px-3.5 py-2 text-xs leading-relaxed text-[#8F591B]">
            🍚 {recommendation.stapleNote}
          </div>
        )}

        {/* 本命香料去腥速提 */}
        {recommendation.activeSpiceGuides.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-[#F8F5F0] px-3.5 py-2 text-xs text-[#655E55]">
            <span className="inline-flex items-center gap-1 font-semibold text-[#2D2823]">
              <Flame className="h-3.5 w-3.5 text-[#B85D43]" />
              去腥贴士 (#03)：
            </span>
            {recommendation.activeSpiceGuides.map((g) => (
              <span key={g.type}>
                <strong className="text-[#2D2823]">{g.meatLabel}</strong>配
                <strong className="text-[#3F5D41]">{g.spice}</strong>
              </span>
            ))}
          </div>
        )}

        {/* 更多匹配菜谱折叠区 */}
        {otherMatched.length > 0 && (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setShowAllMatches((v) => !v)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-[#3F5D41] hover:bg-[#EEF4EE]"
            >
              {showAllMatches ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
              {showAllMatches
                ? '收起其他匹配菜谱'
                : `查看其余 ${otherMatched.length} 道匹配菜谱`}
            </button>

            {showAllMatches && (
              <div className="mt-2.5 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {otherMatched.map((match) => renderMatchCard(match, true))}
              </div>
            )}
          </div>
        )}

        {/* 底部快捷入口 */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E0D5] pt-3">
          <button
            type="button"
            onClick={() => setActiveTab('foods')}
            className="inline-flex min-h-[36px] items-center gap-1 text-[13px] font-medium text-[#655E55] hover:text-[#2D2823]"
          >
            去选今日食材
            <ArrowRight className="h-3.5 w-3.5" />
          </button>

          {onOpenPlannerForAi && (
            <button
              type="button"
              onClick={onOpenPlannerForAi}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#EEF4EE] px-3 text-[13px] font-medium text-[#3F5D41] transition hover:bg-[#DCE7DC]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI 结合菜谱排三餐
            </button>
          )}
        </div>
      </section>

      {/* 全部 16 道抖音收藏菜谱 + #03 去腥秘籍弹窗 */}
      <Modal
        open={cookbookOpen}
        onClose={() => setCookbookOpen(false)}
        title="抖音收藏菜谱库（16 道 + 去腥秘籍）"
        subtitle="已按今日已选食材匹配度自动置顶排序"
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCookbookTab('all')}
              className={`min-h-[36px] rounded-full px-3 text-xs font-medium transition ${
                cookbookTab === 'all'
                  ? 'bg-[#5C7C5E] text-white'
                  : 'bg-[#F3EDE4] text-[#655E55] hover:text-[#2D2823]'
              }`}
            >
              全部 ({RECIPE_CATALOG.length})
            </button>
            {(
              Object.keys(RECIPE_CATEGORY_LABELS) as RecipeCategory[]
            ).map((cat) => {
              const count = RECIPE_CATALOG.filter(
                (r) => r.category === cat
              ).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCookbookTab(cat)}
                  className={`min-h-[36px] rounded-full px-3 text-xs font-medium transition ${
                    cookbookTab === cat
                      ? 'bg-[#5C7C5E] text-white'
                      : 'bg-[#F3EDE4] text-[#655E55] hover:text-[#2D2823]'
                  }`}
                >
                  {RECIPE_CATEGORY_LABELS[cat]} ({count})
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setCookbookTab('spice_guide')}
              className={`min-h-[36px] rounded-full px-3 text-xs font-medium transition ${
                cookbookTab === 'spice_guide'
                  ? 'bg-[#B85D43] text-white'
                  : 'bg-[#FDF7F5] text-[#98422B] ring-1 ring-[#B85D43]/25 hover:bg-[#F9EAE4]'
              }`}
            >
              去腥秘籍 (#03)
            </button>
          </div>

          {cookbookTab === 'spice_guide' ? (
            <div className="space-y-3">
              <div className="text-[13px] text-[#655E55]">
                来源：阿平科普馆《五种肉类的「本命香料」去腥指南》
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {MEAT_SPICE_GUIDES.map((g) => (
                  <div
                    key={g.type}
                    className="rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#2D2823]">
                        {g.meatLabel}
                      </span>
                      <span className="rounded-full bg-[#EEF4EE] px-2.5 py-0.5 text-xs font-semibold text-[#3F5D41]">
                        {g.spice}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-[#655E55]">
                      腥味来源：{g.odorSource}
                    </div>
                    <div className="mt-1.5 text-xs leading-relaxed text-[#2D2823]">
                      {g.timing}
                    </div>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-[#C98A3E]/30 bg-[#FFFBF5] p-3 text-xs leading-relaxed text-[#8F591B]">
                <strong>料酒使用提醒：</strong>
                {COOKING_WINE_TIP}
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredCookbook.map((item) => {
                const tier = TIER_META[item.tier];
                return (
                  <div
                    key={item.recipe.id}
                    className="flex flex-col justify-between rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] p-3.5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] font-semibold text-[#655E55]">
                            {item.recipe.code} · {item.recipe.categoryLabel}
                          </span>
                          <h3 className="mt-0.5 text-sm font-semibold text-[#2D2823]">
                            {item.recipe.name}
                          </h3>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${tier.className}`}
                        >
                          {tier.label}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-[#655E55]">
                        {item.recipe.highlight}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {item.matchedCore.map((hit) => (
                          <span
                            key={`c-hit-${hit.slot.key}`}
                            className="rounded-full bg-[#EEF4EE] px-2 py-0.5 text-[11px] text-[#3F5D41]"
                          >
                            ✓ {hit.slot.label}
                          </span>
                        ))}
                        {item.missingCore.map((miss) => (
                          <span
                            key={`c-miss-${miss.key}`}
                            className="rounded-full bg-white px-2 py-0.5 text-[11px] text-[#8F591B] ring-1 ring-[#E8E0D5]"
                          >
                            缺 {miss.label}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => openRecipeDetail(item.recipe.id, true)}
                        className="inline-flex min-h-[36px] flex-1 items-center justify-center rounded-lg border border-[#E8E0D5] bg-white px-2.5 text-xs font-medium text-[#2D2823] hover:bg-[#F3EDE4]"
                      >
                        查看详情
                      </button>
                      <button
                        type="button"
                        disabled={busyRecipeId === item.recipe.id}
                        onClick={() => void handleEquipSlots(item, 'all_core')}
                        className="inline-flex min-h-[36px] flex-1 items-center justify-center rounded-lg bg-[#5C7C5E] px-2.5 text-xs font-medium text-white hover:bg-[#4E6B50] disabled:opacity-50"
                      >
                        配齐今日食材
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      {/* 单道菜谱五段式详情弹窗 */}
      <Modal
        open={Boolean(detailMatch)}
        onClose={closeRecipeDetail}
        title={
          detailMatch
            ? `${detailMatch.recipe.code} ${detailMatch.recipe.name}`
            : ''
        }
        subtitle={
          detailMatch
            ? `${detailMatch.recipe.categoryLabel} · 作者 ${detailMatch.recipe.author} · 约 ${detailMatch.recipe.prepMinutes} 分钟`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {detailMatch && (
          <div className="space-y-4">
            {detailFromCookbook && (
              <button
                type="button"
                onClick={closeRecipeDetail}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#3F5D41] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                返回全部菜谱
              </button>
            )}

            <div className="rounded-xl bg-[#FAF7F2] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    TIER_META[detailMatch.tier].className
                  }`}
                >
                  {TIER_META[detailMatch.tier].label}
                </span>
                <a
                  href={detailMatch.recipe.douyinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#3F5D41] hover:underline"
                >
                  打开抖音原视频
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-[#2D2823]">
                {detailMatch.recipe.highlight}
              </p>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {detailMatch.matchedCore.map((hit) => (
                  <span
                    key={`d-hit-${hit.slot.key}`}
                    className="inline-flex items-center gap-1 rounded-full bg-[#EEF4EE] px-2.5 py-0.5 text-xs font-medium text-[#3F5D41] tabular-nums"
                  >
                    <Check className="h-3 w-3" />
                    {hit.food.name}
                    {formatAmount(hit.amountG)}
                  </span>
                ))}
                {detailMatch.missingCore.map((miss) => (
                  <span
                    key={`d-miss-${miss.key}`}
                    className="rounded-full bg-[#FFFBF5] px-2.5 py-0.5 text-xs font-medium text-[#8F591B] ring-1 ring-[#C98A3E]/30"
                  >
                    缺 {miss.label}
                  </span>
                ))}
                {detailMatch.matchedOptional.map((hit) => (
                  <span
                    key={`d-ohit-${hit.slot.key}`}
                    className="rounded-full bg-white px-2.5 py-0.5 text-xs text-[#3F5D41] ring-1 ring-[#E8E0D5]"
                  >
                    可选已有：{hit.food.name}
                    {formatAmount(hit.amountG)}
                  </span>
                ))}
              </div>
            </div>

            {detailMatch.spiceGuides.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-[#B85D43]/25 bg-[#FDF7F5] p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#98422B]">
                  <Flame className="h-3.5 w-3.5" />
                  本命香料去腥贴士（#03）
                </div>
                {detailMatch.spiceGuides.map((g) => (
                  <p
                    key={g.type}
                    className="text-xs leading-relaxed text-[#2D2823]"
                  >
                    <strong>
                      {g.meatLabel} → {g.spice}
                    </strong>
                    ：{g.timing}
                  </p>
                ))}
              </div>
            )}

            <div className="space-y-3 text-[13px] leading-relaxed text-[#2D2823]">
              <section>
                <h4 className="font-semibold text-[#2D2823]">1. 材料与调料</h4>
                <p className="mt-1 text-[#655E55]">
                  <strong className="text-[#2D2823]">食材：</strong>
                  {detailMatch.recipe.ingredients
                    .map((i) => (i.isCore ? i.label : `${i.label}(可选)`))
                    .join('、')}
                </p>
                <p className="mt-0.5 text-[#655E55]">
                  <strong className="text-[#2D2823]">调料：</strong>
                  {detailMatch.recipe.seasonings}
                </p>
              </section>

              <section>
                <h4 className="font-semibold text-[#2D2823]">2. 配料过程</h4>
                <ul className="mt-1 list-inside list-disc space-y-1 text-[#655E55]">
                  {detailMatch.recipe.prepSteps.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </section>

              <section>
                <h4 className="font-semibold text-[#2D2823]">3. 烹饪过程</h4>
                <ol className="mt-1 list-inside list-decimal space-y-1 text-[#2D2823]">
                  {detailMatch.recipe.cookSteps.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ol>
              </section>

              <section>
                <h4 className="font-semibold text-[#2D2823]">4. 调味过程</h4>
                <ul className="mt-1 list-inside list-disc space-y-1 text-[#655E55]">
                  {detailMatch.recipe.seasonSteps.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </section>

              <section className="rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] p-3">
                <h4 className="font-semibold text-[#8F591B]">5. 注意事项</h4>
                <ul className="mt-1 list-inside list-disc space-y-1 text-xs text-[#655E55]">
                  {detailMatch.recipe.notes.map((n, idx) => (
                    <li key={idx}>{n}</li>
                  ))}
                </ul>
              </section>
            </div>

            <div className="flex flex-wrap gap-2.5 border-t border-[#E8E0D5] pt-3">
              <button
                type="button"
                disabled={busyRecipeId === detailMatch.recipe.id}
                onClick={() => void handleEquipSlots(detailMatch, 'all_core')}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#5C7C5E] px-4 text-sm font-semibold text-white transition hover:bg-[#4E6B50] disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                {busyRecipeId === detailMatch.recipe.id
                  ? '正在配齐...'
                  : detailMatch.missingCore.length > 0
                    ? '按此菜配齐今日食材'
                    : '设为今日要做并标记食材'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
};
