import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Download,
  HardDrive,
  LogOut,
  Upload,
} from 'lucide-react';
import { isSupabaseConfigured } from '../services/supabaseClient';
import { useApp } from '../store/AppContext';
import { Modal } from './Modal';

interface AuthSyncModalProps {
  open: boolean;
  onClose: () => void;
}

export const AuthSyncModal: React.FC<AuthSyncModalProps> = ({
  open,
  onClose,
}) => {
  const {
    syncMode,
    user,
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
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="多端同步与数据备份"
      subtitle="支持 Mac、iPhone 与 Android 之间实时云同步"
    >
      <div className="space-y-5">
        {/* 当前模式指示 */}
        <div className="flex items-center justify-between rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] p-4">
          <div className="flex items-center gap-3">
            {syncMode === 'cloud' ? (
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#5C7C5E]/15 text-[#5C7C5E]">
                <Cloud className="h-5 w-5" />
              </div>
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C98A3E]/15 text-[#C98A3E]">
                <HardDrive className="h-5 w-5" />
              </div>
            )}
            <div>
              <div className="text-sm font-medium text-[#2D2823]">
                {syncMode === 'cloud' ? 'Supabase 云端实时同步中' : '当前为本地模式'}
              </div>
              <div className="text-xs text-[#7A7066]">
                {syncMode === 'cloud' && user
                  ? `已登录账号：${user.email}`
                  : '数据暂存于本机浏览器，不影响完整使用'}
              </div>
            </div>
          </div>
          {syncMode === 'cloud' && (
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E0D5] bg-white px-3 py-1.5 text-xs font-medium text-[#7A7066] hover:text-[#2D2823]"
            >
              <LogOut className="h-3.5 w-3.5" />
              退出
            </button>
          )}
        </div>

        {/* Supabase 登录/配置区 */}
        {!isSupabaseConfigured ? (
          <div className="rounded-2xl border border-[#E8E0D5] bg-[#F3EDE4]/70 p-4 text-xs leading-relaxed text-[#2D2823]">
            <p className="font-semibold text-[#2D2823]">
              如何开启 Mac / iPhone / Android 云端实时同步：
            </p>
            <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-[#7A7066]">
              <li>在 Supabase 创建一个免费项目，在 SQL Editor 运行仓库内的 `supabase/schema.sql`。</li>
              <li>复制项目根目录 `.env.example` 为 `.env.local`。</li>
              <li>填入 `VITE_SUPABASE_URL` 与 `VITE_SUPABASE_ANON_KEY` 后重启应用，即可在此登录同步。</li>
            </ol>
          </div>
        ) : syncMode === 'local' ? (
          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            <div className="flex gap-2 rounded-xl bg-[#F3EDE4] p-1">
              <button
                type="button"
                onClick={() => setMode('signin')}
                className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition ${
                  mode === 'signin'
                    ? 'bg-white text-[#2D2823] shadow-xs'
                    : 'text-[#7A7066]'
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
                    : 'text-[#7A7066]'
                }`}
              >
                注册新账号
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#7A7066]">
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
              <label className="mb-1 block text-xs font-medium text-[#7A7066]">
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
        ) : (
          <div className="flex items-center gap-2 rounded-2xl bg-[#5C7C5E]/10 px-4 py-3 text-xs text-[#5C7C5E]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>你的饮食、食物库、爬楼梯和体重记录会在所有已登录设备上实时保持一致。</span>
          </div>
        )}

        {/* JSON 备份工具 */}
        <div className="border-t border-[#E8E0D5] pt-4">
          <div className="mb-2.5 text-xs font-medium text-[#7A7066]">
            本地 JSON 备份与迁移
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
