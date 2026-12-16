import React, { useState } from 'react';
import {
  BarChart3,
  ChevronRight,
  Cloud,
  Droplets,
  Footprints,
  HardDrive,
  RefreshCw,
  ScanBarcode,
  Utensils,
} from 'lucide-react';
import { useApp, type ActiveTab } from '../store/AppContext';
import { AuthSyncModal } from './AuthSyncModal';
import { BrandMark } from './BrandMark';

const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  short: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'diet', label: '今日饮食', short: '饮食', icon: Utensils },
  { id: 'foods', label: '食物库', short: '食物库', icon: ScanBarcode },
  { id: 'water', label: '喝水', short: '喝水', icon: Droplets },
  { id: 'workout', label: '爬楼梯', short: '爬楼', icon: Footprints },
  { id: 'analytics', label: '统计', short: '统计', icon: BarChart3 },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeTab,
    setActiveTab,
    syncMode,
    syncing,
    syncNow,
    user,
    profile,
    toast,
    dismissToast,
  } = useApp();
  const [syncModalOpen, setSyncModalOpen] = useState(false);

  const accountLabel =
    syncMode === 'cloud' && user?.email ? user.email : '本机模式';
  const toGoKg =
    Math.round((profile.currentWeightKg - profile.targetWeightKg) * 10) / 10;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <a href="#main" className="skip-link">
        跳到主要内容
      </a>
      {/* 宽屏：左侧导航 */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-canvas px-4 pb-5 pt-6 lg:flex">
        <div className="mb-10 flex items-center gap-3 px-2">
          <BrandMark size={36} />
          <div className="text-[17px] font-extrabold tracking-tight text-ink">
            轻步
            <span className="ml-1.5 font-semibold text-muted">FitJournal</span>
          </div>
        </div>

        <nav aria-label="主导航" className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`group relative flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-surface text-ink ring-1 ring-line'
                    : 'text-muted hover:bg-sunken/70 hover:text-ink'
                }`}
              >
                {active && (
                  <span className="absolute inset-y-2.5 left-0 w-[3px] rounded-full bg-accent" />
                )}
                <Icon
                  strokeWidth={active ? 2.2 : 1.8}
                  className={`h-[18px] w-[18px] shrink-0 ${
                    active ? 'text-accent' : 'text-muted group-hover:text-ink'
                  }`}
                />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="space-y-4 border-t border-line pt-5">
          <div className="px-2">
            <div className="label">基准体重</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="num text-2xl font-bold text-ink">
                {profile.currentWeightKg}
                <span className="ml-1 text-sm font-medium text-muted">kg</span>
              </span>
              <span className="text-xs text-muted">
                {toGoKg > 0
                  ? `距目标 ${toGoKg} kg`
                  : `目标 ${profile.targetWeightKg} kg`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSyncModalOpen(true)}
              className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 text-left text-xs font-medium text-ink transition-colors hover:bg-sunken/70"
            >
              {syncMode === 'cloud' ? (
                <Cloud className="h-4 w-4 shrink-0 text-accent" />
              ) : (
                <HardDrive className="h-4 w-4 shrink-0 text-carbs" />
              )}
              <span className="min-w-0 flex-1 truncate">{accountLabel}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
            </button>

            {syncMode === 'cloud' && (
              <button
                type="button"
                onClick={() => void syncNow()}
                title="立即同步"
                aria-label="立即同步云端数据"
                className="icon-btn"
              >
                <RefreshCw
                  className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`}
                />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* 手机：顶部栏（不透明、发丝线、不模糊） */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-canvas px-4 pt-[env(safe-area-inset-top)] lg:hidden">
        <div className="flex items-center gap-2.5">
          <BrandMark size={28} />
          <span className="text-base font-extrabold tracking-tight text-ink">
            轻步
          </span>
          <span className="num ml-1 text-xs font-semibold text-muted">
            {profile.currentWeightKg} kg
          </span>
        </div>

        <div className="flex items-center">
          {syncMode === 'cloud' && (
            <button
              type="button"
              onClick={() => void syncNow()}
              aria-label="立即同步云端数据"
              className="icon-btn"
            >
              <RefreshCw
                className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`}
              />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSyncModalOpen(true)}
            aria-label={`账号：${accountLabel}`}
            className="inline-flex min-h-11 max-w-40 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-ink"
          >
            {syncMode === 'cloud' ? (
              <Cloud className="h-4 w-4 shrink-0 text-accent" />
            ) : (
              <HardDrive className="h-4 w-4 shrink-0 text-carbs" />
            )}
            <span className="truncate">
              {syncMode === 'cloud' && user?.email
                ? user.email.split('@')[0]
                : '本机'}
            </span>
          </button>
        </div>
      </header>

      {/* 主内容 */}
      <main id="main" className="pb-28 lg:pb-12 lg:pl-64">
        <div className="mx-auto max-w-[1120px] px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
          {children}
        </div>
      </main>

      {/* 手机：底部 5 Tab */}
      <nav
        aria-label="主导航"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-16 flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-ink' : 'text-muted'
                }`}
              >
                {active && (
                  <span className="absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-accent" />
                )}
                <Icon
                  strokeWidth={active ? 2.2 : 1.8}
                  className={`h-[22px] w-[22px] ${active ? 'text-accent' : ''}`}
                />
                <span className="text-xs font-semibold">{item.short}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* 全局提示 */}
      {toast && (
        <div
          role="status"
          className="pointer-events-none fixed inset-x-0 top-16 z-50 flex justify-center px-4 lg:top-6 lg:pl-64"
        >
          <div
            className={`sheet-enter pointer-events-auto flex max-w-md items-center gap-3 rounded-full px-4 py-2 text-sm font-semibold shadow-lg ${
              toast.tone === 'error'
                ? 'bg-protein text-white'
                : 'bg-ink text-white'
            }`}
          >
            <span className="min-w-0 truncate">{toast.text}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  const act = toast.action;
                  dismissToast();
                  act?.onClick();
                }}
                className="inline-flex min-h-8 shrink-0 items-center rounded-full bg-white/18 px-3 text-xs font-semibold text-white transition hover:bg-white/30"
              >
                {toast.action.label}
              </button>
            )}
          </div>
        </div>
      )}

      <AuthSyncModal
        open={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
      />
    </div>
  );
};
