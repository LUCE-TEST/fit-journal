import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Download,
  ExternalLink,
  HardDrive,
  LogOut,
  RefreshCw,
  Smartphone,
  Upload,
} from 'lucide-react';
import { BUNDLED_VERSION_NAME } from '../lib/update/versionCheck';
import {
  checkForAppUpdate,
  getInstalledAppVersion,
  openDownloadPage,
  type UpdateCheckResult,
} from '../services/appUpdater';
import { useApp } from '../store/AppContext';
import { Modal } from './Modal';

interface AuthSyncModalProps {
  open: boolean;
  onClose: () => void;
  onUpdateFound?: (result: UpdateCheckResult) => void;
}

export const AuthSyncModal: React.FC<AuthSyncModalProps> = ({
  open,
  onClose,
  onUpdateFound,
}) => {
  const {
    backendProvider,
    isCloudBackendConfigured,
    syncMode,
    syncing,
    lastSyncedAt,
    hasLocalDraftData,
    user,
    syncNow,
    migrateLocalDataToCloud,
    exitLocalGuestMode,
    signInWithEmail,
    signUpWithEmail,
    signOut,
    exportBackupJson,
    importBackupJson,
    showToast,
  } = useApp();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [installedVersion, setInstalledVersion] = useState(BUNDLED_VERSION_NAME);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    void getInstalledAppVersion().then((info) => {
      setInstalledVersion(info.versionName);
    });
  }, [open]);

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const result = await checkForAppUpdate();
      if (result.hasUpdate) {
        onUpdateFound?.(result);
      } else if (!result.remote.apkAvailable) {
        showToast('服务器暂未上传安装包，当前已是最新网页版', 'info');
      } else {
        showToast(`当前已是最新版本（v${result.localVersionName}）`);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : '检查更新失败，请稍后重试',
        'error'
      );
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email.trim(), password);
      } else {
        await signUpWithEmail(email.trim(), password);
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '账号操作失败');
    } finally {
      setBusy(false);
    }
  };

  const handleExport = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `轻步健身备份-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出 JSON 备份文件');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importBackupJson(text);
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导入失败', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const lastSyncedLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '刚刚';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="账号同步与多端设置"
      subtitle="同一账号下，Mac / iPhone / 安卓（含 4G/5G 流量）访问同一份数据"
    >
      <div className="space-y-5">
        {/* 当前模式指示 */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] p-4">
          <div className="flex min-w-0 items-center gap-3">
            {syncMode === 'cloud' ? (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#5C7C5E]/15 text-[#5C7C5E]">
                <Cloud className="h-5 w-5" />
              </div>
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C98A3E]/15 text-[#C98A3E]">
                <HardDrive className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="text-sm font-medium text-[#2D2823]">
                {syncMode === 'cloud'
                  ? backendProvider === 'selfhosted'
                    ? '阿里云私有云端同步中'
                    : 'Supabase 云端实时同步中'
                  : '本机体验模式'}
              </div>
              <div className="truncate text-xs text-[#655E55]">
                {syncMode === 'cloud' && user
                  ? `${user.email} · 最近同步 ${lastSyncedLabel}`
                  : '仅保存于当前浏览器，未跨设备同步'}
              </div>
            </div>
          </div>

          {syncMode === 'cloud' ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                void signOut();
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E8E0D5] bg-white px-3 py-1.5 text-xs font-medium text-[#655E55] hover:text-[#2D2823]"
            >
              <LogOut className="h-3.5 w-3.5" />
              退出账号
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                exitLocalGuestMode();
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#E8E0D5] bg-white px-3 py-1.5 text-xs font-medium text-[#2D2823] hover:bg-[#F3EDE4]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              登录页
            </button>
          )}
        </div>

        {/* 云端状态 / 迁移 / 配置指引 */}
        {syncMode === 'cloud' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#5C7C5E]/10 px-4 py-3 text-xs text-[#3F5D41]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#5C7C5E]" />
                <span>在任意设备登录此账号，都会看到完全一致的数据。</span>
              </div>
              <button
                type="button"
                disabled={syncing}
                onClick={() => void syncNow()}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#5C7C5E] ring-1 ring-[#5C7C5E]/25 hover:bg-[#F8F5F0]"
              >
                <RefreshCw
                  className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`}
                />
                立即同步
              </button>
            </div>

            {hasLocalDraftData && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#C98A3E]/30 bg-[#C98A3E]/10 p-3.5 text-xs">
                <div className="text-[#7D531E]">
                  检测到本机浏览器曾保存过体验数据，可一键合并到当前云端账号。
                </div>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => void migrateLocalDataToCloud()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#C98A3E] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#B47A33] disabled:opacity-60"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  上传合并
                </button>
              </div>
            )}
          </div>
        ) : !isCloudBackendConfigured ? (
          <div className="rounded-2xl border border-[#E8E0D5] bg-[#F3EDE4]/70 p-4 text-xs leading-relaxed text-[#2D2823]">
            <p className="font-semibold text-[#2D2823]">
              如何开启「多端账号统一 + 安卓 4G/5G 流量访问」：
            </p>
            <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-[#655E55]">
              <li>
                在 Supabase 建免费项目，运行{' '}
                <code className="rounded bg-white px-1">supabase/schema.sql</code>
                ，将 URL 与 Anon Key 填入{' '}
                <code className="rounded bg-white px-1">.env.local</code>。
              </li>
              <li>
                将代码推送到 GitHub 后，在 Vercel / Cloudflare Pages 导入项目并填入同一组环境变量部署。
              </li>
              <li>
                使用生成的公网 <code className="rounded bg-white px-1">https://</code> 网址，手机连 4G/5G 流量登录同一账号即可随时同步。
              </li>
            </ol>
          </div>
        ) : (
          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            <div className="flex gap-2 rounded-xl bg-[#F3EDE4] p-1">
              <button
                type="button"
                onClick={() => setMode('signin')}
                className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition ${
                  mode === 'signin'
                    ? 'bg-white text-[#2D2823] shadow-xs'
                    : 'text-[#655E55]'
                }`}
              >
                邮箱登录
              </button>
              <button
                type="button"
                onClick={() => setMode('signup')}
                className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition ${
                  mode === 'signup'
                    ? 'bg-white text-[#2D2823] shadow-xs'
                    : 'text-[#655E55]'
                }`}
              >
                注册新账号
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#655E55]">
                邮箱地址
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3.5 py-2.5 text-sm outline-none focus:border-[#5C7C5E]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#655E55]">
                密码（至少 6 位）
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className="w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3.5 py-2.5 text-sm outline-none focus:border-[#5C7C5E]"
              />
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-[#B85D43]/10 px-3 py-2 text-xs text-[#B85D43]">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#5C7C5E] py-2.5 text-sm font-medium text-white transition hover:bg-[#4E6B50] disabled:opacity-60"
            >
              {busy ? '处理中...' : mode === 'signin' ? '登录并同步' : '注册账号'}
            </button>
          </form>
        )}

        {/* 安卓客户端与版本更新 */}
        <div className="border-t border-[#E8E0D5] pt-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#655E55]">
              <Smartphone className="h-3.5 w-3.5 text-[#5C7C5E]" />
              安卓客户端与版本更新
            </span>
            <span className="rounded-full bg-[#EEF4EE] px-2 py-0.5 text-[11px] font-medium text-[#3F5D41] tabular-nums">
              v{installedVersion}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={checkingUpdate}
              onClick={() => void handleCheckUpdate()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] py-2.5 text-xs font-medium text-[#2D2823] transition hover:bg-[#F3EDE4] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 text-[#5C7C5E] ${checkingUpdate ? 'animate-spin' : ''}`}
              />
              {checkingUpdate ? '检查中...' : '检查更新'}
            </button>
            <button
              type="button"
              onClick={() => void openDownloadPage()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] py-2.5 text-xs font-medium text-[#2D2823] transition hover:bg-[#F3EDE4]"
            >
              <ExternalLink className="h-4 w-4 text-[#5C7C5E]" />
              打开 APK 下载页
            </button>
          </div>
        </div>

        {/* JSON 备份工具 */}
        <div className="border-t border-[#E8E0D5] pt-4">
          <div className="mb-2.5 text-xs font-medium text-[#655E55]">
            JSON 备份与导入迁移
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] py-2.5 text-xs font-medium text-[#2D2823] transition hover:bg-[#F3EDE4]"
            >
              <Download className="h-4 w-4 text-[#5C7C5E]" />
              导出数据备份
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] py-2.5 text-xs font-medium text-[#2D2823] transition hover:bg-[#F3EDE4]"
            >
              <Upload className="h-4 w-4 text-[#C98A3E]" />
              导入恢复数据
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImport}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
};
