import React, { useState } from 'react';
import {
  ChevronDown,
  Globe,
  HardDrive,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10 text-ink">
      <div className="w-full max-w-md space-y-5">
        {/* 统一品牌主标 */}
        <div className="text-center">
          <div className="flex justify-center">
            <BrandMark size={52} />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink">
            轻步健身 · FitJournal
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            {backendProvider === 'selfhosted'
              ? '登录个人账号，电脑、手机与手表端记录实时统一'
              : '记录每日饮食、喝水与 30 分钟爬楼梯，稳步靠近目标体重'}
          </p>
        </div>

        {/* 主卡片 */}
        <div className="card card-pad">
          {isCloudBackendConfigured ? (
            <div className="space-y-4">
              <div
                role="group"
                aria-label="登录或注册"
                className="segmented grid w-full grid-cols-2"
              >
                <button
                  type="button"
                  aria-pressed={mode === 'signin'}
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg(null);
                  }}
                  className="min-h-10"
                >
                  账号登录
                </button>
                <button
                  type="button"
                  aria-pressed={mode === 'signup'}
                  onClick={() => {
                    setMode('signup');
                    setErrorMsg(null);
                  }}
                  className="min-h-10"
                >
                  注册新账号
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="auth-email"
                    className="mb-1.5 block text-xs font-semibold text-ink"
                  >
                    登录邮箱
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="your@email.com"
                      className="field pl-10"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="mb-1.5 block text-xs font-semibold text-ink"
                  >
                    账号密码（至少 6 位）
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••"
                      className="field pl-10"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <div className="rounded-xl bg-protein-soft px-3.5 py-2.5 text-xs font-medium text-protein-strong">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="btn btn-primary w-full"
                >
                  {busy
                    ? '正在连接云端...'
                    : mode === 'signin'
                      ? '登录并进入'
                      : '注册并初始化账号'}
                </button>
              </form>

              <div className="flex items-center justify-center gap-1.5 pt-1 text-xs text-muted">
                <ShieldCheck className="h-4 w-4 text-accent" />
                <span>个人数据按账号隔离保存，支持多端云同步</span>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1.5 text-center">
                <h2 className="text-lg font-bold text-ink">
                  立即开始记录今日饮食与运动
                </h2>
                <p className="text-sm leading-relaxed text-muted">
                  当前为本机离线模式，所有饮食、喝水、爬楼与体重记录安全保存在当前设备，也可随时导出 JSON 备份。
                </p>
              </div>

              <button
                type="button"
                onClick={enterLocalGuestMode}
                className="btn btn-primary w-full"
              >
                <HardDrive className="h-4 w-4" />
                直接在本机开始使用
              </button>

              <details className="rounded-2xl border border-line bg-subtle px-4 py-3 text-xs text-muted">
                <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-ink">
                  <span>开发者：如何开启多端云同步？</span>
                  <ChevronDown className="h-4 w-4 text-muted" />
                </summary>
                <ol className="mt-3 space-y-2 border-t border-line pt-3 leading-relaxed">
                  <li>
                    1. 启动内置自建服务端（<code className="rounded bg-surface px-1 py-0.5 text-ink">npm run server</code>）或在云端部署。
                  </li>
                  <li>
                    2. 或创建 Supabase 项目并执行 <code className="rounded bg-surface px-1 py-0.5 text-ink">supabase/schema.sql</code>，在环境变量填入 URL 与 Anon Key。
                  </li>
                </ol>
              </details>
            </div>
          )}
        </div>

        {/* 底部特性提示 */}
        <div className="grid grid-cols-2 gap-2.5 text-xs font-medium text-muted">
          <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-3.5 py-2.5">
            <Smartphone className="h-4 w-4 shrink-0 text-accent" />
            <span>饮食与喝水全天记录</span>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-3.5 py-2.5">
            <Globe className="h-4 w-4 shrink-0 text-carbs" />
            <span>支持 JSON 备份迁移</span>
          </div>
        </div>
      </div>

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-6 z-50 flex justify-center px-4">
          <div
            className={`rounded-full px-4 py-2.5 text-xs font-semibold shadow-lg ${
              toast.tone === 'error'
                ? 'bg-protein text-white'
                : 'bg-ink text-white'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}
    </div>
  );
};
