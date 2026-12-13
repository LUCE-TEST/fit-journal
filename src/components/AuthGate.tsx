import React, { useState } from 'react';
import {
  Activity,
  Cloud,
  Globe,
  HardDrive,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useApp } from '../store/AppContext';

export const AuthGate: React.FC = () => {
  const {
    backendProvider,
    isCloudBackendConfigured,
    signInWithEmail,
    signUpWithEmail,
    enterLocalGuestMode,
    toast,
  } = useApp();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email.trim(), password);
      } else {
        await signUpWithEmail(email.trim(), password);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '操作失败，请重试');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8F5F0] px-4 py-10 text-[#2D2823]">
      <div className="w-full max-w-md space-y-5">
        {/* 品牌头图 */}
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-[#5C7C5E] text-white shadow-sm">
            <Activity className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-[#2D2823]">
            轻步健身 · FitJournal
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#7A7066]">
            {backendProvider === 'selfhosted'
              ? '阿里云私有服务器 · 登录同一账号，Mac / iPhone / 安卓（含 4G/5G 流量）全端数据实时统一'
              : '登录同一账号，Mac / iPhone / 安卓（含手机流量）全端数据实时统一'}
          </p>
        </div>

        {/* 主卡片 */}
        <div className="rounded-3xl border border-[#E8E0D5] bg-white p-6 shadow-sm">
          {isCloudBackendConfigured ? (
            <div className="space-y-4">
              <div className="flex gap-1.5 rounded-2xl bg-[#F3EDE4] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg(null);
                  }}
                  className={`flex-1 rounded-xl py-2 text-xs font-medium transition ${
                    mode === 'signin'
                      ? 'bg-white text-[#2D2823] shadow-2xs'
                      : 'text-[#7A7066]'
                  }`}
                >
                  账号登录
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorMsg(null);
                  }}
                  className={`flex-1 rounded-xl py-2 text-xs font-medium transition ${
                    mode === 'signup'
                      ? 'bg-white text-[#2D2823] shadow-2xs'
                      : 'text-[#7A7066]'
                  }`}
                >
                  注册新账号
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#7A7066]">
                    登录邮箱
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A7066]" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="your@email.com"
                      className="w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-[#5C7C5E]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#7A7066]">
                    账号密码（至少 6 位）
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A7066]" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-[#5C7C5E]"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <div className="rounded-xl bg-[#B85D43]/10 px-3.5 py-2.5 text-xs text-[#B85D43]">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#5C7C5E] py-3 text-sm font-medium text-white transition hover:bg-[#4E6B50] disabled:opacity-60"
                >
                  {busy
                    ? '正在连接云端...'
                    : mode === 'signin'
                      ? '登录并进入'
                      : '注册并初始化账号'}
                </button>
              </form>

              <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-[#7A7066]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#5C7C5E]" />
                <span>个人数据已按账号严格隔离，支持三端云同步</span>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-[#C98A3E]/30 bg-[#C98A3E]/10 p-3.5">
                <Cloud className="mt-0.5 h-5 w-5 shrink-0 text-[#C98A3E]" />
                <div className="text-xs leading-relaxed text-[#2D2823]">
                  <div className="font-semibold">
                    尚未配置云端环境变量（.env.local）
                  </div>
                  <p className="mt-1 text-[#7A7066]">
                    要开启「账号登录 + 多端统一数据 + 安卓手机 4G/5G 流量访问」，请完成以下两步：
                  </p>
                </div>
              </div>

              <ol className="space-y-2.5 rounded-2xl bg-[#F8F5F0] p-4 text-xs leading-relaxed text-[#2D2823]">
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#5C7C5E] text-[10px] font-bold text-white">
                    1
                  </span>
                  <span>
                    在 <strong>Supabase</strong> 建免费项目并执行{' '}
                    <code className="rounded bg-white px-1 py-0.5">
                      supabase/schema.sql
                    </code>
                    ，将 URL 与 Anon Key 填入{' '}
                    <code className="rounded bg-white px-1 py-0.5">
                      .env.local
                    </code>
                    。
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#5C7C5E] text-[10px] font-bold text-white">
                    2
                  </span>
                  <span>
                    将项目部署到 <strong>Vercel</strong> 或{' '}
                    <strong>Cloudflare Pages</strong>（填入同一组环境变量），即可获得公网 HTTPS 网址，安卓手机连流量也能随时访问同一份数据。
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={enterLocalGuestMode}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E8E0D5] bg-white py-2.5 text-xs font-medium text-[#2D2823] transition hover:bg-[#F3EDE4]"
              >
                <HardDrive className="h-4 w-4 text-[#C98A3E]" />
                暂以本机体验模式进入（仅限当前设备）
              </button>
            </div>
          )}
        </div>

        {/* 底部三端特性提示 */}
        <div className="grid grid-cols-2 gap-2.5 text-[11px] text-[#7A7066]">
          <div className="flex items-center gap-2 rounded-2xl border border-[#E8E0D5] bg-white/75 px-3 py-2.5">
            <Smartphone className="h-4 w-4 shrink-0 text-[#5C7C5E]" />
            <span>手机流量公网可访问</span>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-[#E8E0D5] bg-white/75 px-3 py-2.5">
            <Globe className="h-4 w-4 shrink-0 text-[#C98A3E]" />
            <span>三端数据实时一致</span>
          </div>
        </div>
      </div>

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-6 z-50 flex justify-center px-4">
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
    </div>
  );
};
