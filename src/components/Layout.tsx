import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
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

const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'diet', label: '今日饮食', sub: '体重公式与摄入', icon: Utensils },
  { id: 'foods', label: '食物热量库', sub: '包装袋 OCR 录入', icon: ScanBarcode },
  { id: 'water', label: '喝水提醒', sub: '饮水目标与推送', icon: Droplets },
  { id: 'workout', label: '爬楼梯锻炼', sub: '每日 30 分钟计时', icon: Footprints },
  { id: 'analytics', label: '统计分析', sub: '体重趋势与归因', icon: BarChart3 },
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
  } = useApp();
  const [syncModalOpen, setSyncModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8F5F0] text-[#2D2823]">
      {/* Mac / 宽屏左侧固定导航栏 */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-[#E8E0D5] bg-[#F3EDE4]/70 px-4 py-6 lg:flex">
        <div className="mb-8 flex items-center gap-3 px-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#5C7C5E] text-white shadow-xs">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-semibold tracking-tight text-[#2D2823]">
              轻步健身
            </div>
            <div className="text-[11px] text-[#7A7066]">FitJournal · 三端同步</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left transition ${
                  active
                    ? 'bg-[#FFFFFF] text-[#2D2823] shadow-xs ring-1 ring-[#E8E0D5]'
                    : 'text-[#7A7066] hover:bg-[#FFFFFF]/60 hover:text-[#2D2823]'
                }`}
              >
                <Icon
                  className={`h-5 w-5 shrink-0 ${
                    active ? 'text-[#5C7C5E]' : 'text-[#7A7066]'
                  }`}
                />
                <div>
                  <div className="text-sm font-medium leading-tight">
                    {item.label}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#7A7066]">
                    {item.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto space-y-3 border-t border-[#E8E0D5] pt-4">
          <div className="rounded-2xl bg-[#FFFFFF]/80 px-3.5 py-2.5 ring-1 ring-[#E8E0D5]">
            <div className="text-[11px] text-[#7A7066]">当前基准体重</div>
            <div className="mt-0.5 flex items-baseline justify-between">
              <span className="text-lg font-semibold text-[#2D2823]">
                {profile.currentWeightKg} kg
              </span>
              <span className="text-xs text-[#7A7066]">
                目标 {profile.targetWeightKg} kg
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSyncModalOpen(true)}
              className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-2xl border border-[#E8E0D5] bg-[#FFFFFF] px-3 py-2.5 text-xs font-medium text-[#2D2823] transition hover:bg-[#FAF7F2]"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                {syncMode === 'cloud' ? (
                  <Cloud className="h-4 w-4 shrink-0 text-[#5C7C5E]" />
                ) : (
                  <HardDrive className="h-4 w-4 shrink-0 text-[#C98A3E]" />
                )}
                <span className="truncate">
                  {syncMode === 'cloud' && user?.email
                    ? user.email
                    : '本机体验模式'}
                </span>
              </span>
              <span className="shrink-0 text-[11px] text-[#7A7066]">账号</span>
            </button>

            {syncMode === 'cloud' && (
              <button
                type="button"
                onClick={() => void syncNow()}
                title="立即同步云端数据"
                aria-label="立即同步云端数据"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#E8E0D5] bg-[#FFFFFF] text-[#5C7C5E] transition hover:bg-[#FAF7F2]"
              >
                <RefreshCw
                  className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`}
                />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* 手机端顶部精简状态栏 */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#E8E0D5] bg-[#F8F5F0]/90 px-4 py-3 backdrop-blur-md lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#5C7C5E] text-white">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <span className="text-sm font-semibold text-[#2D2823]">轻步健身</span>
            <span className="ml-2 rounded-full bg-[#F3EDE4] px-2 py-0.5 text-[11px] text-[#7A7066]">
              {profile.currentWeightKg} kg
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {syncMode === 'cloud' && (
            <button
              type="button"
              onClick={() => void syncNow()}
              aria-label="立即同步云端数据"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E8E0D5] bg-[#FFFFFF] text-[#5C7C5E]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`}
              />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSyncModalOpen(true)}
            className="inline-flex max-w-40 items-center gap-1.5 rounded-full border border-[#E8E0D5] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#2D2823]"
          >
            {syncMode === 'cloud' ? (
              <Cloud className="h-3.5 w-3.5 shrink-0 text-[#5C7C5E]" />
            ) : (
              <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#C98A3E]" />
            )}
            <span className="truncate">
              {syncMode === 'cloud' && user?.email
                ? user.email.split('@')[0]
                : '本机体验'}
            </span>
          </button>
        </div>
      </header>

      {/* 主内容容器 */}
      <main className="pb-24 lg:pb-10 lg:pl-60">
        <div className="mx-auto max-w-[1120px] px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </main>

      {/* 手机端底部 5 Tab 导航栏 */}
      <nav
        aria-label="主导航"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E8E0D5] bg-[#FFFFFF]/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center rounded-xl py-1.5 transition ${
                  active ? 'text-[#5C7C5E]' : 'text-[#7A7066]'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="mt-1 text-[11px] font-medium">
                  {item.id === 'diet'
                    ? '饮食'
                    : item.id === 'foods'
                      ? '食物库'
                      : item.id === 'water'
                        ? '喝水'
                        : item.id === 'workout'
                          ? '爬楼梯'
                          : '统计'}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* 全局 Toast 提示 */}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-50 flex justify-center px-4 lg:top-6 lg:pl-60">
          <div
            className={`rounded-2xl border px-4 py-2.5 text-xs font-medium shadow-lg backdrop-blur-md ${
              toast.tone === 'error'
                ? 'border-[#B85D43]/30 bg-[#FDF2EE] text-[#B85D43]'
                : toast.tone === 'info'
                  ? 'border-[#E8E0D5] bg-[#FFFFFF] text-[#2D2823]'
                  : 'border-[#5C7C5E]/30 bg-[#EEF4EE] text-[#3F5D41]'
            }`}
          >
            {toast.text}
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
