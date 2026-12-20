import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, ExternalLink, Sparkles } from 'lucide-react';
import {
  formatApkSize,
  isUpdateSnoozed,
  snoozeUpdate,
} from '../lib/update/versionCheck';
import {
  checkForAppUpdate,
  isNativeAndroidApp,
  openDownloadPage,
  startApkDownload,
  type UpdateCheckResult,
} from '../services/appUpdater';
import { Modal } from './Modal';

export interface AppUpdatePromptProps {
  externalResult?: UpdateCheckResult | null;
  onClearExternal?: () => void;
}

export const AppUpdatePrompt: React.FC<AppUpdatePromptProps> = ({
  externalResult,
  onClearExternal,
}) => {
  const [autoResult, setAutoResult] = useState<UpdateCheckResult | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const activeResult = externalResult ?? autoResult;
  const lastCheckMsRef = useRef(0);

  const runSilentCheck = useCallback(async () => {
    if (!isNativeAndroidApp()) return;
    const now = Date.now();
    if (now - lastCheckMsRef.current < 2 * 60 * 1000) return;
    lastCheckMsRef.current = now;
    try {
      const res = await checkForAppUpdate();
      if (res.hasUpdate && !isUpdateSnoozed(res.remote.versionCode)) {
        setAutoResult(res);
      }
    } catch {
      // 静默忽略后台自动检查异常
    }
  }, []);

  useEffect(() => {
    if (!isNativeAndroidApp()) return;
    void runSilentCheck();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runSilentCheck();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [runSilentCheck]);

  if (!activeResult) return null;

  const { localVersionName, remote, fullDownloadUrl } = activeResult;

  const handleClose = () => {
    snoozeUpdate(remote.versionCode);
    setStatusMessage(null);
    setAutoResult(null);
    onClearExternal?.();
  };

  const handleDownload = async () => {
    setDownloading(true);
    setStatusMessage(null);
    try {
      const mode = await startApkDownload(fullDownloadUrl, remote.versionName);
      setStatusMessage(
        mode === 'download_manager'
          ? '已开始下载，请留意通知栏进度；下载完成后会自动拉起安装。'
          : '已打开浏览器下载最新安装包，下载完成后点击安装即可。'
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : '启动下载失败，请点击下方浏览器下载。'
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal
      open={Boolean(activeResult)}
      onClose={handleClose}
      title="发现新版本"
      subtitle={`轻步健身 v${localVersionName} → v${remote.versionName} · ${formatApkSize(remote.sizeBytes)}`}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2 rounded-2xl bg-[#EEF4EE] px-4 py-3 text-xs text-[#365338]">
          <Sparkles className="h-4 w-4 shrink-0 text-[#5C7C5E]" />
          <span>发布日期：{remote.releasedAt} · 覆盖安装不会丢失本地或云端记录</span>
        </div>

        <div>
          <div className="text-xs font-semibold text-[#2D2823]">更新内容</div>
          <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-[#655E55]">
            {(remote.changelog?.length ? remote.changelog : ['常规体验与稳定性优化']).map(
              (item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#5C7C5E]" />
                  <span>{item}</span>
                </li>
              )
            )}
          </ul>
        </div>

        {statusMessage && (
          <div className="rounded-xl border border-[#5C7C5E]/25 bg-[#F8F5F0] px-3.5 py-2.5 text-xs leading-relaxed text-[#2D2823]">
            {statusMessage}
          </div>
        )}

        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownload()}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[#5C7C5E] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4E6B50] disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            {downloading ? '正在启动下载...' : '立即下载更新'}
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void openDownloadPage()}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-2 text-xs font-medium text-[#2D2823] hover:bg-[#F3EDE4]"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#5C7C5E]" />
              浏览器打开下载页
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#E8E0D5] bg-white px-3 py-2 text-xs font-medium text-[#655E55] hover:bg-[#F8F5F0]"
            >
              暂不更新
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
