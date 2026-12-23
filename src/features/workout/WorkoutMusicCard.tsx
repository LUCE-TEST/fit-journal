import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Pause,
  Play,
  Radio,
  Search,
  SkipBack,
  SkipForward,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  RADIO_CATEGORY_LABELS,
  type RadioCategory,
  type RadioStation,
} from '../../data/radioStations';
import {
  mergeStationCatalog,
  toggleFavoriteStationId,
  type RadioPlayerSnapshot,
  type WorkoutRadioPrefs,
} from '../../lib/workout/radioPlayer';
import { fetchRadioStations } from '../../services/selfHostedClient';

interface WorkoutMusicCardProps {
  prefs: WorkoutRadioPrefs;
  onChangePrefs: (updater: (prev: WorkoutRadioPrefs) => WorkoutRadioPrefs) => void;
  snapshot: RadioPlayerSnapshot;
  stations: RadioStation[];
  activeStation: RadioStation;
  onPlayStation: (station: RadioStation) => void;
  onTogglePlay: () => void;
  onPrevStation: () => void;
  onNextStation: () => void;
  onSelectDiscoveredStation: (station: RadioStation) => void;
  canQueryServer: boolean;
}

type DrawerTab = 'all' | RadioCategory | 'favorites';

function inferClientCategory(
  raw: { name?: string; tags?: string; countrycode?: string },
  requested: DrawerTab
): RadioCategory {
  if (requested === 'cn_pop' || requested === 'workout' || requested === 'chill') {
    return requested;
  }
  const text = `${raw.name || ''} ${raw.tags || ''} ${raw.countrycode || ''}`.toLowerCase();
  if (/workout|fitness|cardio|dance|edm|gym|running|house/.test(text)) return 'workout';
  if (/classical|chill|ambient|piano|sleep|relax|lounge/.test(text)) return 'chill';
  return 'cn_pop';
}

async function searchRadioBrowserDirect(
  category: DrawerTab,
  query: string
): Promise<RadioStation[]> {
  const params = new URLSearchParams({
    limit: '16',
    hidebroken: 'true',
    order: 'clickcount',
    reverse: 'true',
  });
  const trimmed = query.trim();
  if (trimmed) {
    params.set('name', trimmed);
  } else if (category === 'workout') {
    params.set('tag', 'workout');
  } else if (category === 'chill') {
    params.set('tag', 'classical');
  } else {
    params.set('countrycode', 'CN');
    params.set('tag', 'music');
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://de1.api.radio-browser.info/json/stations/search?${params.toString()}`,
      { signal: controller.signal }
    );
    if (!res.ok) return [];
    const list = (await res.json()) as Array<Record<string, unknown>>;
    if (!Array.isArray(list)) return [];

    const out: RadioStation[] = [];
    for (const raw of list) {
      if (Number(raw.hls || 0) !== 0) continue;
      const codec = String(raw.codec || '');
      if (!/mp3|aac/i.test(codec)) continue;
      const streamUrl = String(raw.url_resolved || raw.url || '').trim();
      if (!/^https?:\/\//i.test(streamUrl) || /\.m3u8(\?|$)/i.test(streamUrl)) {
        continue;
      }
      const cat = inferClientCategory(
        {
          name: String(raw.name || ''),
          tags: String(raw.tags || ''),
          countrycode: String(raw.countrycode || ''),
        },
        category
      );
      const bitrate = Number(raw.bitrate || 0) > 0 ? Number(raw.bitrate) : undefined;
      out.push({
        id: `rb-${String(raw.stationuuid || streamUrl.slice(-16))}`,
        name: String(raw.name || '在线音乐电台').trim(),
        subtitle: `${RADIO_CATEGORY_LABELS[cat]} · Radio Browser${bitrate ? ` · ${bitrate}k` : ''}`,
        category: cat,
        categoryLabel: RADIO_CATEGORY_LABELS[cat],
        streamUrl,
        codec: codec.toUpperCase(),
        bitrateKbps: bitrate,
        tags: String(raw.tags || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 4),
        isPreset: false,
      });
    }
    return out;
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

export const WorkoutMusicCard: React.FC<WorkoutMusicCardProps> = ({
  prefs,
  onChangePrefs,
  snapshot,
  stations,
  activeStation,
  onPlayStation,
  onTogglePlay,
  onPrevStation,
  onNextStation,
  onSelectDiscoveredStation,
  canQueryServer,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<DrawerTab>('all');
  const [searchInput, setSearchInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchHint, setSearchHint] = useState<string | null>(null);
  const [discovered, setDiscovered] = useState<RadioStation[]>([]);

  const isPlaying = snapshot.status === 'playing';
  const isLoading = snapshot.status === 'loading';
  const isError = snapshot.status === 'error';

  const statusText = isPlaying
    ? '正在播放'
    : isLoading
      ? '缓冲中...'
      : isError
        ? '连接异常'
        : snapshot.status === 'paused'
          ? '已暂停'
          : '点击播放';

  const combinedStations = useMemo(
    () => mergeStationCatalog(stations, [], discovered),
    [discovered, stations]
  );

  const visibleStations = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return combinedStations.filter((st) => {
      if (activeTab === 'favorites') {
        if (!prefs.favoriteStationIds.includes(st.id)) return false;
      } else if (activeTab !== 'all' && st.category !== activeTab) {
        return false;
      }
      if (!q) return true;
      const text = `${st.name} ${st.subtitle} ${st.categoryLabel} ${st.tags.join(' ')}`.toLowerCase();
      return text.includes(q);
    });
  }, [activeTab, combinedStations, prefs.favoriteStationIds, searchInput]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchInput.trim();
    const categoryParam = activeTab === 'favorites' ? 'all' : activeTab;
    setSearching(true);
    setSearchHint(null);
    try {
      if (canQueryServer) {
        const res = await fetchRadioStations({
          category: categoryParam,
          q: query,
        });
        const extra = res.stations.filter((s) => !s.isPreset);
        setDiscovered(extra);
        setSearchHint(
          res.source === 'live'
            ? `已从 Radio Browser 获取 ${extra.length} 个直连电台`
            : '当前仅显示已验证内置电台（在线源暂不可用）'
        );
      } else {
        const extra = await searchRadioBrowserDirect(activeTab, query);
        setDiscovered(extra);
        setSearchHint(
          extra.length > 0
            ? `已在线搜索到 ${extra.length} 个免费直连电台`
            : '未搜到新的直连电台，已显示本地精选电台'
        );
      }
    } catch {
      setSearchHint('在线搜索暂不可用，已切换为内置精选电台');
    } finally {
      setSearching(false);
    }
  };

  const handleToggleFavorite = (station: RadioStation) => {
    onChangePrefs((prev) => {
      const nextFavs = toggleFavoriteStationId(prev.favoriteStationIds, station.id);
      const isNowFav = nextFavs.includes(station.id);
      const nextSaved =
        !station.isPreset && isNowFav
          ? mergeStationCatalog(prev.savedStations, [station])
          : prev.savedStations;
      return {
        ...prev,
        favoriteStationIds: nextFavs,
        savedStations: nextSaved,
      };
    });
  };

  const handleSelectRow = (station: RadioStation) => {
    if (!station.isPreset) {
      onSelectDiscoveredStation(station);
    }
    onPlayStation(station);
  };

  const favoriteCount = prefs.favoriteStationIds.length;
  const activeIsFav = prefs.favoriteStationIds.includes(activeStation.id);

  return (
    <div className="mt-4 w-full rounded-2xl border border-[#E8E0D5] bg-white p-3.5 sm:p-4">
      {/* 迷你播放主控栏 */}
      <div className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isPlaying
                  ? 'bg-[#EEF4EE] text-[#3F5D41]'
                  : isError
                    ? 'bg-[#FDF2EE] text-[#98422B]'
                    : 'bg-[#F8F5F0] text-[#5C7C5E]'
              }`}
              aria-hidden="true"
            >
              {isLoading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : isPlaying ? (
                <span className="flex items-end gap-0.5 h-4">
                  <span className="w-1 h-2 rounded-full bg-[#5C7C5E] animate-pulse" />
                  <span className="w-1 h-4 rounded-full bg-[#3F5D41] animate-pulse [animation-delay:150ms]" />
                  <span className="w-1 h-2.5 rounded-full bg-[#5C7C5E] animate-pulse [animation-delay:300ms]" />
                </span>
              ) : (
                <Radio className="h-5 w-5" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-sm font-semibold text-[#2D2823]">
                  {activeStation.name}
                </span>
                <span className="shrink-0 rounded-full bg-[#F3EDE4] px-2 py-0.5 text-[10px] font-medium text-[#655E55]">
                  {activeStation.categoryLabel}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#655E55]">
                <span
                  className={
                    isPlaying
                      ? 'font-medium text-[#3F5D41]'
                      : isError
                        ? 'font-medium text-[#98422B]'
                        : ''
                  }
                >
                  {statusText}
                </span>
                <span>·</span>
                <span className="truncate">{activeStation.subtitle}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleToggleFavorite(activeStation)}
            aria-label={activeIsFav ? '取消收藏当前电台' : '收藏当前电台'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] text-[#655E55] transition hover:bg-[#F3EDE4]"
          >
            <Star
              className={`h-4 w-4 ${
                activeIsFav ? 'fill-[#C98A3E] text-[#C98A3E]' : ''
              }`}
            />
          </button>
        </div>

        {/* 播放控制 + 跟随计时 + 选台 */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrevStation}
              aria-label="上一台"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] text-[#2D2823] transition hover:bg-[#F3EDE4]"
            >
              <SkipBack className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying || isLoading ? '暂停电台' : '播放电台'}
              className="inline-flex h-10 min-w-[78px] items-center justify-center gap-1.5 rounded-xl bg-[#5C7C5E] px-3.5 text-xs font-semibold text-white transition hover:bg-[#4E6B50]"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              <span>{isLoading ? '缓冲' : isPlaying ? '暂停' : '播放'}</span>
            </button>

            <button
              type="button"
              onClick={onNextStation}
              aria-label="下一台"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] text-[#2D2823] transition hover:bg-[#F3EDE4]"
            >
              <SkipForward className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-pressed={prefs.autoLinkTimer}
              onClick={() =>
                onChangePrefs((prev) => ({
                  ...prev,
                  autoLinkTimer: !prev.autoLinkTimer,
                }))
              }
              className={`min-h-[38px] rounded-xl px-2.5 text-xs font-medium transition ${
                prefs.autoLinkTimer
                  ? 'bg-[#EEF4EE] text-[#3F5D41] ring-1 ring-[#5C7C5E]/25'
                  : 'bg-[#F3EDE4] text-[#655E55]'
              }`}
            >
              跟随计时 {prefs.autoLinkTimer ? '开' : '关'}
            </button>

            <button
              type="button"
              onClick={() =>
                onChangePrefs((prev) => ({ ...prev, muted: !prev.muted }))
              }
              aria-label={prefs.muted ? '取消静音' : '静音'}
              className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[#E8E0D5] bg-[#FAF7F2] text-[#655E55] hover:bg-[#F3EDE4]"
            >
              {prefs.muted || prefs.volume === 0 ? (
                <VolumeX className="h-4 w-4 text-[#98422B]" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((v) => !v)}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-2.5 text-xs font-medium text-[#2D2823] transition hover:bg-[#F3EDE4]"
            >
              <span>选台</span>
              {drawerOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* 音量滑块（紧凑单行） */}
        <div className="flex items-center gap-2.5">
          <span className="shrink-0 text-[11px] text-[#655E55]">音量</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            aria-label="电台音量"
            value={prefs.muted ? 0 : Math.round(prefs.volume * 100)}
            onChange={(e) => {
              const nextVol = Number(e.target.value) / 100;
              onChangePrefs((prev) => ({
                ...prev,
                volume: nextVol,
                muted: nextVol === 0,
              }));
            }}
            className="h-1.5 flex-1 cursor-pointer accent-[#5C7C5E]"
          />
          <span className="w-8 shrink-0 text-right text-[11px] tabular-nums text-[#655E55]">
            {prefs.muted ? '0%' : `${Math.round(prefs.volume * 100)}%`}
          </span>
        </div>

        {/* 错误提示与一键切台恢复 */}
        {isError && snapshot.error && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#B85D43]/30 bg-[#FDF2EE] px-3 py-2 text-xs text-[#98422B]">
            <span className="min-w-0 flex-1">{snapshot.error}</span>
            <button
              type="button"
              onClick={onNextStation}
              className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#98422B] ring-1 ring-[#B85D43]/30 hover:bg-[#FAF7F2]"
            >
              换下一台
            </button>
          </div>
        )}
      </div>

      {/* 可展开选台抽屉 */}
      {drawerOpen && (
        <div className="mt-3 space-y-3 border-t border-[#E8E0D5] pt-3">
          {/* 分类页签 */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`min-h-[34px] rounded-full px-3 text-xs font-medium transition ${
                activeTab === 'all'
                  ? 'bg-[#5C7C5E] text-white'
                  : 'bg-[#F3EDE4] text-[#655E55] hover:text-[#2D2823]'
              }`}
            >
              推荐全部
            </button>
            {(Object.keys(RADIO_CATEGORY_LABELS) as RadioCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveTab(cat)}
                className={`min-h-[34px] rounded-full px-3 text-xs font-medium transition ${
                  activeTab === cat
                    ? 'bg-[#5C7C5E] text-white'
                    : 'bg-[#F3EDE4] text-[#655E55] hover:text-[#2D2823]'
                }`}
              >
                {RADIO_CATEGORY_LABELS[cat]}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setActiveTab('favorites')}
              className={`min-h-[34px] rounded-full px-3 text-xs font-medium transition ${
                activeTab === 'favorites'
                  ? 'bg-[#C98A3E] text-white'
                  : 'bg-[#FFFBF5] text-[#8F591B] ring-1 ring-[#C98A3E]/30'
              }`}
            >
              我的收藏 ({favoriteCount})
            </button>
          </div>

          {/* 搜索免费电台 */}
          <form onSubmit={(e) => void handleSearchSubmit(e)} className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#655E55]" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="搜免费电台，如 流行 / 经典 / 粤语 / workout"
                className="min-h-[38px] w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] pl-8 pr-3 text-xs text-[#2D2823] outline-none placeholder:text-[#8E867B] focus:border-[#5C7C5E]"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-[#EEF4EE] px-3 text-xs font-semibold text-[#3F5D41] transition hover:bg-[#DCE7DC] disabled:opacity-55"
            >
              {searching && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              搜索
            </button>
          </form>

          {searchHint && (
            <p className="text-[11px] text-[#655E55]">{searchHint}</p>
          )}

          {/* 电台列表 */}
          <div className="max-h-64 space-y-1.5 overflow-y-auto pr-0.5">
            {visibleStations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D8CEC0] bg-[#FAF7F2] px-3 py-4 text-center text-xs text-[#655E55]">
                {activeTab === 'favorites'
                  ? '暂无收藏电台，点击右侧星标即可收藏'
                  : '没有匹配的电台，试试换个关键词并点击「搜索」'}
              </div>
            ) : (
              visibleStations.map((st) => {
                const isSelected = st.id === activeStation.id;
                const isFav = prefs.favoriteStationIds.includes(st.id);
                return (
                  <div
                    key={st.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${
                      isSelected
                        ? 'border-[#5C7C5E]/45 bg-[#EEF4EE]/70'
                        : 'border-[#E8E0D5] bg-[#FAF7F2]/60 hover:bg-[#F3EDE4]/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectRow(st)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-[#2D2823]">
                          {st.name}
                        </span>
                        <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-[#655E55]">
                          {st.codec}
                        </span>
                        {isSelected && isPlaying && (
                          <span className="text-[10px] font-semibold text-[#3F5D41]">
                            播放中
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[#655E55]">
                        {st.subtitle}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(st)}
                      aria-label={isFav ? `取消收藏 ${st.name}` : `收藏 ${st.name}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#655E55] hover:bg-white"
                    >
                      <Star
                        className={`h-4 w-4 ${
                          isFav ? 'fill-[#C98A3E] text-[#C98A3E]' : ''
                        }`}
                      />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <p className="text-[11px] leading-relaxed text-[#655E55]">
            支持锁屏通知栏与 vivo WATCH GT 2 手表媒体控制页直接暂停/切台；切换至饮水或饮食页不断音。
          </p>
        </div>
      )}
    </div>
  );
};
