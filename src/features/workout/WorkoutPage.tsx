import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Flame,
  Footprints,
  HeartPulse,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { formatDisplayDate, shiftDate, todayString } from '../../lib/date';
import {
  DAILY_STAIR_GOAL_SECONDS,
  createInitialTimerState,
  estimateStairCalories,
  formatClock,
  getElapsedSeconds,
  getRemainingSeconds,
  loadPersistedTimer,
  pauseTimer,
  savePersistedTimer,
  startTimer,
  type StairTimerState,
  type TimerMode,
} from '../../lib/workout/timer';
import { useApp } from '../../store/AppContext';

export const WorkoutPage: React.FC = () => {
  const {
    profile,
    workoutLogs,
    addWorkoutLog,
    deleteWorkoutLog,
    showToast,
  } = useApp();

  const [timer, setTimer] = useState<StairTimerState>(() => loadPersistedTimer());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [manualMinutes, setManualMinutes] = useState('30');
  const [showManual, setShowManual] = useState(false);

  const today = todayString();
  const goalSeconds = (profile.dailyStairGoalMin || 30) * 60 || DAILY_STAIR_GOAL_SECONDS;

  // 运行时每秒刷新表盘显示
  useEffect(() => {
    if (timer.status !== 'running') return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [timer.status]);

  // 状态持久化，防止切后台或锁屏丢失计时
  useEffect(() => {
    savePersistedTimer(timer);
  }, [timer]);

  const elapsedSeconds = getElapsedSeconds(timer, nowMs);
  const remainingSeconds = getRemainingSeconds(timer, goalSeconds, nowMs);

  const todayLogs = useMemo(
    () => workoutLogs.filter((w) => w.logDate === today),
    [today, workoutLogs]
  );

  const todayCompletedSeconds = useMemo(
    () => todayLogs.reduce((sum, w) => sum + w.durationSeconds, 0),
    [todayLogs]
  );

  const todayTotalWithActive = todayCompletedSeconds + elapsedSeconds;
  const todayProgressPct = Math.min(
    100,
    Math.round((todayTotalWithActive / goalSeconds) * 100)
  );
  const todayDone = todayCompletedSeconds >= goalSeconds;

  // 连续达标天数 Streak
  const streak = useMemo(() => {
    const secByDate = new Map<string, number>();
    for (const w of workoutLogs) {
      secByDate.set(w.logDate, (secByDate.get(w.logDate) ?? 0) + w.durationSeconds);
    }
    let count = 0;
    let cursor =
      (secByDate.get(today) ?? 0) >= goalSeconds ? today : shiftDate(today, -1);
    while ((secByDate.get(cursor) ?? 0) >= goalSeconds) {
      count++;
      cursor = shiftDate(cursor, -1);
    }
    return count;
  }, [goalSeconds, today, workoutLogs]);

  const handleToggleRun = () => {
    const t = Date.now();
    setNowMs(t);
    setTimer((cur) =>
      cur.status === 'running' ? pauseTimer(cur, t) : startTimer(cur, t)
    );
  };

  const handleReset = () => {
    setTimer((cur) => createInitialTimerState(cur.mode));
    setNowMs(Date.now());
  };

  const handleSwitchMode = (mode: TimerMode) => {
    if (timer.status === 'running') {
      showToast('请先暂停计时再切换模式', 'info');
      return;
    }
    setTimer((cur) => ({ ...cur, mode }));
  };

  const handleSaveSession = async () => {
    const t = Date.now();
    const paused = timer.status === 'running' ? pauseTimer(timer, t) : timer;
    const secs = getElapsedSeconds(paused, t);
    if (secs < 10) {
      showToast('本次计时不足 10 秒，未生成打卡记录', 'info');
      return;
    }
    const kcal = estimateStairCalories(profile.currentWeightKg, secs);
    await addWorkoutLog({
      logDate: today,
      exerciseType: 'stair_climbing',
      durationSeconds: secs,
      startedAt: paused.sessionStartIso,
      endedAt: new Date(t).toISOString(),
      estimatedKcal: kcal,
    });
    setTimer(createInitialTimerState(paused.mode));
    setNowMs(t);
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Math.round(Number(manualMinutes));
    if (!Number.isFinite(mins) || mins < 1 || mins > 300) {
      showToast('请输入 1 ~ 300 之间的有效分钟数', 'error');
      return;
    }
    const secs = mins * 60;
    await addWorkoutLog({
      logDate: today,
      exerciseType: 'stair_climbing',
      durationSeconds: secs,
      startedAt: null,
      endedAt: new Date().toISOString(),
      estimatedKcal: estimateStairCalories(profile.currentWeightKg, secs),
    });
    setShowManual(false);
  };

  // 环形刻度计算
  const dialRadius = 104;
  const dialCircumference = 2 * Math.PI * dialRadius;
  const sessionRatio =
    timer.mode === 'countdown'
      ? Math.min(1, elapsedSeconds / goalSeconds)
      : Math.min(1, (elapsedSeconds % 3600) / goalSeconds);
  const dialOffset = dialCircumference * (1 - sessionRatio);

  const displayClock =
    timer.mode === 'countdown'
      ? formatClock(remainingSeconds)
      : formatClock(elapsedSeconds);

  return (
    <div className="space-y-6">
      {/* 顶部标题与今日进度 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#2D2823]">
            爬楼梯锻炼
          </h1>
          <p className="mt-1 text-xs text-[#7A7066]">
            每日目标 {profile.dailyStairGoalMin || 30} 分钟 · 支持多次分段累计完成
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start">
          <div className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E8E0D5] bg-white px-3.5 py-2 text-xs font-medium text-[#2D2823]">
            <Flame className="h-4 w-4 text-[#C98A3E]" />
            <span>连续达标 {streak} 天</span>
          </div>
          <div
            className={`inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-medium ${
              todayDone
                ? 'bg-[#5C7C5E] text-white'
                : 'border border-[#E8E0D5] bg-white text-[#2D2823]'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              今日 {Math.floor(todayCompletedSeconds / 60)} /{' '}
              {profile.dailyStairGoalMin || 30} 分钟
            </span>
          </div>
        </div>
      </div>

      {/* 主计时器大卡片 */}
      <div className="rounded-3xl border border-[#E8E0D5] bg-white p-6 shadow-2xs sm:p-8">
        <div className="mx-auto flex max-w-md flex-col items-center">
          {/* 模式切换 */}
          <div className="mb-6 inline-flex rounded-xl bg-[#F3EDE4] p-1">
            <button
              type="button"
              onClick={() => handleSwitchMode('countdown')}
              className={`rounded-lg px-4 py-1.5 text-xs font-medium transition ${
                timer.mode === 'countdown'
                  ? 'bg-white text-[#2D2823] shadow-2xs'
                  : 'text-[#7A7066]'
              }`}
            >
              30 分钟倒计时
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('stopwatch')}
              className={`rounded-lg px-4 py-1.5 text-xs font-medium transition ${
                timer.mode === 'stopwatch'
                  ? 'bg-white text-[#2D2823] shadow-2xs'
                  : 'text-[#7A7066]'
              }`}
            >
              正计时累计
            </button>
          </div>

          {/* 暖色调圆形计时表盘 */}
          <div className="relative flex h-60 w-60 items-center justify-center">
            <svg width="240" height="240" className="-rotate-90">
              <circle
                cx="120"
                cy="120"
                r={dialRadius}
                fill="none"
                stroke="#EFE8DD"
                strokeWidth="12"
              />
              <circle
                cx="120"
                cy="120"
                r={dialRadius}
                fill="none"
                stroke="#5C7C5E"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={dialCircumference}
                strokeDashoffset={dialOffset}
                className="transition-all duration-300 ease-out"
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[11px] font-medium tracking-wider text-[#7A7066]">
                {timer.mode === 'countdown' ? '距离 30 分钟剩余' : '本次已爬楼梯'}
              </span>
              <span className="mt-1 font-mono text-5xl font-bold tracking-tight text-[#2D2823]">
                {displayClock}
              </span>
              <span className="mt-2 rounded-full bg-[#F3EDE4] px-3 py-0.5 text-[11px] font-medium text-[#7A7066]">
                {timer.status === 'running'
                  ? `进行中 · 约 ${estimateStairCalories(profile.currentWeightKg, elapsedSeconds)} kcal`
                  : elapsedSeconds > 0
                    ? `已暂停 · 已计 ${formatClock(elapsedSeconds)}`
                    : `今日进度 ${todayProgressPct}%`}
              </span>
            </div>
          </div>

          {/* 控制按钮组 */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleToggleRun}
              className="inline-flex min-w-36 items-center justify-center gap-2 rounded-2xl bg-[#5C7C5E] px-6 py-3.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#4E6B50]"
            >
              {timer.status === 'running' ? (
                <>
                  <Pause className="h-4 w-4" />
                  暂停计时
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  {elapsedSeconds > 0 ? '继续爬楼梯' : '开始爬楼梯'}
                </>
              )}
            </button>

            {elapsedSeconds > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => void handleSaveSession()}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-[#5C7C5E] bg-[#5C7C5E]/10 px-5 py-3.5 text-sm font-semibold text-[#5C7C5E] transition hover:bg-[#5C7C5E]/20"
                >
                  <Save className="h-4 w-4" />
                  结束并打卡
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  aria-label="重置计时器"
                  className="inline-flex items-center justify-center rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] p-3.5 text-[#7A7066] transition hover:bg-[#F3EDE4] hover:text-[#2D2823]"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </>
            )}
          </div>

          {/* 核心要求：计时器正下方提示心率保持在 110 ~ 150 之间 */}
          <div className="mt-6 w-full rounded-2xl border border-[#C96852]/25 bg-[#FDF2EE] px-4 py-4">
            <div className="flex items-center justify-center gap-2.5 text-center">
              <span className="relative flex h-3 w-3 shrink-0 items-center justify-center">
                <span className="animate-heart-pulse absolute inline-flex h-full w-full rounded-full bg-[#C96852] opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#C96852]" />
              </span>
              <HeartPulse className="h-4 w-4 shrink-0 text-[#C96852]" />
              <span className="text-sm font-semibold text-[#9E4532]">
                建议心率保持在 110 ~ 150 BPM 之间
              </span>
            </div>
            <p className="mt-1.5 text-center text-xs text-[#8D5B50]">
              保持微喘但仍能说出完整短句的匀速节奏，兼顾高效燃脂与心肺安全；上楼全脚掌踩实，下楼可乘电梯减轻膝盖压力。
            </p>
          </div>
        </div>
      </div>

      {/* 今日及近期打卡流水 */}
      <div className="rounded-3xl border border-[#E8E0D5] bg-white p-5 shadow-2xs">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#2D2823]">
              爬楼梯打卡记录
            </h2>
            <p className="text-xs text-[#7A7066]">
              今日已累计 {Math.round((todayCompletedSeconds / 60) * 10) / 10} 分钟（共{' '}
              {todayLogs.length} 次）
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowManual((s) => !s)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-1.5 text-xs font-medium text-[#2D2823] hover:bg-[#F3EDE4]"
          >
            <Plus className="h-3.5 w-3.5 text-[#5C7C5E]" />
            手动补录分钟
          </button>
        </div>

        {showManual && (
          <form
            onSubmit={handleManualSubmit}
            className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] p-3"
          >
            <span className="text-xs text-[#7A7066]">补录今日爬楼梯时长：</span>
            <input
              type="number"
              min="1"
              max="300"
              value={manualMinutes}
              onChange={(e) => setManualMinutes(e.target.value)}
              className="w-20 rounded-xl border border-[#E8E0D5] bg-white px-2.5 py-1.5 text-sm font-semibold outline-none focus:border-[#5C7C5E]"
            />
            <span className="text-xs text-[#7A7066]">分钟</span>
            <button
              type="submit"
              className="ml-auto rounded-xl bg-[#5C7C5E] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#4E6B50]"
            >
              确认补录
            </button>
          </form>
        )}

        {workoutLogs.length === 0 ? (
          <div className="rounded-2xl bg-[#F8F5F0] py-8 text-center text-xs text-[#7A7066]">
            还没有爬楼梯打卡记录，点击上方「开始爬楼梯」完成今天的第一组吧！
          </div>
        ) : (
          <div className="space-y-2">
            {workoutLogs.slice(0, 12).map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between rounded-2xl bg-[#F8F5F0] px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#5C7C5E]/15 text-[#5C7C5E]">
                    <Footprints className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-[#2D2823]">
                      爬楼梯 {Math.round((log.durationSeconds / 60) * 10) / 10} 分钟
                    </div>
                    <div className="text-[11px] text-[#7A7066]">
                      {formatDisplayDate(log.logDate)} · 估算消耗{' '}
                      {Math.round(log.estimatedKcal)} kcal
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteWorkoutLog(log.id)}
                  aria-label="删除锻炼记录"
                  className="rounded-xl p-1.5 text-[#7A7066] hover:bg-white hover:text-[#B85D43]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
