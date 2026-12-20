import React, { useState } from 'react';
import {
  HardDrive,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { BrandMark } from './BrandMark';

export const AuthGate: React.FC = () => {
  const {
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8F5F0] px-4 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] text-[#2D2823]">
      <div className="w-full max-w-md space-y-5">
        {/* 统一品牌主标（阶梯与落点） */}
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#5C7C5E] text-white shadow-sm">
            <BrandMark className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-[#2D2823]">
            轻步健身
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#655E55]">
            {isCloudBackendConfigured
              ? '登录同一账号，多端记录实时同步'
              : '记录饮食、饮水与爬楼梯进度，数据仅保存在本机'}
          </p>
        </div>

        {/* 主操作区 */}
        <div className="rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6">
          {isCloudBackendConfigured ? (
            <div className="space-y-4">
              <div className="flex gap-1.5 rounded-xl bg-[#F3EDE4] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[42px] flex-1 rounded-lg text-sm font-medium transition ${
                    mode === 'signin'
                      ? 'bg-white text-[#2D2823] shadow-2xs'
                      : 'text-[#655E55]'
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
                  className={`min-h-[42px] flex-1 rounded-lg text-sm font-medium transition ${
                    mode === 'signup'
                      ? 'bg-white text-[#2D2823] shadow-2xs'
                      : 'text-[#655E55]'
                  }`}
                >
                  注册新账号
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="auth-email"
                    className="mb-1 block text-[13px] font-medium text-[#655E55]"
                  >
                    登录邮箱
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#655E55]" />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="your@email.com"
                      className="min-h-[46px] w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] py-2.5 pl-10 pr-3.5 text-sm text-[#2D2823] placeholder:text-[#655E55]/75 outline-none focus:border-[#5C7C5E]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="mb-1 block text-[13px] font-medium text-[#655E55]"
                  >
                    账号密码（至少 6 位）
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#655E55]" />
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••"
                      className="min-h-[46px] w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] py-2.5 pl-10 pr-3.5 text-sm text-[#2D2823] placeholder:text-[#655E55]/75 outline-none focus:border-[#5C7C5E]"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <div className="rounded-xl bg-[#FDF2EE] px-3.5 py-2.5 text-[13px] text-[#98422B]">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] w-full rounded-xl bg-[#5C7C5E] text-[15px] font-semibold text-white transition hover:bg-[#4E6B50] disabled:opacity-60"
                >
                  {busy
                    ? '正在连接...'
                    : mode === 'signin'
                      ? '登录并进入'
                      : '注册并进入'}
                </button>
              </form>

              <div className="flex items-center justify-center gap-1.5 pt-1 text-[13px] text-[#655E55]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#5C7C5E]" />
                <span>账号数据独立保存</span>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1.5 text-sm leading-relaxed text-[#655E55]">
                <p className="font-semibold text-[#2D2823]">
                  当前为本机体验模式
                </p>
                <p>
                  你的饮食、饮水、爬楼梯与体重记录都会保存在这台设备的浏览器里，无需注册即可开始。
                </p>
              </div>

              <button
                type="button"
                onClick={enterLocalGuestMode}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#5C7C5E] text-[15px] font-semibold text-white transition hover:bg-[#4E6B50]"
              >
                <HardDrive className="h-4 w-4" />
                直接开始使用
              </button>

              <details className="border-t border-[#E8E0D5] pt-3 text-[13px] text-[#655E55]">
                <summary className="cursor-pointer font-medium text-[#3F5D41] hover:underline">
                  帮助：开启多端云同步（开发者部署说明）
                </summary>
                <ol className="mt-2.5 list-inside list-decimal space-y-1.5 leading-relaxed text-[#655E55]">
                  <li>
                    启动内置 Node.js 22 后端（<code className="rounded bg-[#F3EDE4] px-1">npm run server</code>），或在 Supabase 执行{' '}
                    <code className="rounded bg-[#F3EDE4] px-1">supabase/schema.sql</code> 并填入{' '}
                    <code className="rounded bg-[#F3EDE4] px-1">.env.local</code>。
                  </li>
                  <li>
                    部署至阿里云服务器或 Vercel / Cloudflare Pages 后，登录同一账号即可在手机与电脑同步数据。
                  </li>
                </ol>
              </details>
            </div>
          )}
        </div>
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-6 z-50 flex justify-center px-4"
        >
          <div
            className={`rounded-2xl border px-4 py-2.5 text-[13px] font-medium shadow-lg backdrop-blur-md ${
              toast.tone === 'error'
                ? 'border-[#B85D43]/30 bg-[#FDF2EE] text-[#98422B]'
                : toast.tone === 'info'
                  ? 'border-[#E8E0D5] bg-[#FFFFFF] text-[#2D2823]'
                  : 'border-[#5C7C5E]/30 bg-[#EEF4EE] text-[#365338]'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}
    </div>
  );
};
