import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BellOff,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flame,
  Footprints,
  HeartPulse,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDisplayDate, shiftDate, todayString } from '../../lib/date';
import {
  ALARM_SOUND_LABELS,
  detectPlatformInfo,
  getAlarmCapabilities,
  loadAlarmPrefs,
  saveAlarmPrefs,
  workoutAlarm,
  type AlarmNotifPermission,
  type AlarmSoundType,
  type WorkoutAlarmPrefs,
} from '../../lib/workout/alarm';
import {
  DAILY_STAIR_GOAL_SECONDS,
  createInitialTimerState,
  estimateStairCalories,
  evaluateTimerGoalCompletion,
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

  const [alarmPrefs, setAlarmPrefs] = useState<WorkoutAlarmPrefs>(() =>
    loadAlarmPrefs()
  );
  const [showReminderSettings, setShowReminderSettings] = useState(false);
  const [completionModalOpen, setCompletionModalOpen] = useState(false);
  const [alarmRinging, setAlarmRinging] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [notifPermission, setNotifPermission] = useState<AlarmNotifPermission>(
    () => getAlarmCapabilities().notificationPermission
  );

  const platform = useMemo(() => detectPlatformInfo(), []);
  const capabilities = useMemo(() => getAlarmCapabilities(), []);

  const today = todayString();
  const goalMinutes = profile.dailyStairGoalMin || 30;
  const goalSeconds = goalMinutes * 60 || DAILY_STAIR_GOAL_SECONDS;

  // 持久化提醒设置
  useEffect(() => {
    saveAlarmPrefs(alarmPrefs);
  }, [alarmPrefs]);

  // 运行时高频刷新表盘显示
  useEffect(() => {
    if (timer.status !== 'running') return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [timer.status]);

  // 手机锁屏/切后台回到前台时立即对齐系统时间，并重新申请屏幕常亮
  useEffect(() => {
    if (timer.status !== 'running') return;
    const handleWakeUp = () => {
      setNowMs(Date.now());
      if (alarmPrefs.enabled && alarmPrefs.keepAwakeEnabled) {
        void workoutAlarm.acquireWakeLock().then(setWakeLockActive);
      }
    };
    document.addEventListener('visibilitychange', handleWakeUp);
    window.addEventListener('focus', handleWakeUp);
    return () => {
      document.removeEventListener('visibilitychange', handleWakeUp);
      window.removeEventListener('focus', handleWakeUp);
    };
  }, [alarmPrefs.enabled, alarmPrefs.keepAwakeEnabled, timer.status]);

  // 运动计时期间尝试维持屏幕常亮 (Wake Lock API)
  useEffect(() => {
    if (timer.status === 'running' && alarmPrefs.enabled && alarmPrefs.keepAwakeEnabled) {
      let cancelled = false;
      void workoutAlarm.acquireWakeLock().then((ok) => {
        if (!cancelled) setWakeLockActive(ok);
      });
      return () => {
        cancelled = true;
      };
    }
    setWakeLockActive(false);
    void workoutAlarm.releaseWakeLock();
  }, [alarmPrefs.enabled, alarmPrefs.keepAwakeEnabled, timer.status]);

  // 检测计时到达每日目标时长（30 分钟）并触发跨平台结束提醒
  useEffect(() => {
    if (timer.status !== 'running') return;
    const { nextState, justCompleted } = evaluateTimerGoalCompletion(
      timer,
      goalSeconds,
      nowMs
    );
    if (!justCompleted) return;

    setTimer(nextState);
    if (alarmPrefs.enabled) {
      setCompletionModalOpen(true);
      setAlarmRinging(true);
      workoutAlarm.startCompletionAlarm(alarmPrefs, {
        title: `🎉 爬楼梯 ${goalMinutes} 分钟计时结束！`,
        body: '今日运动目标已达成，请先放松拉伸并点击打卡记录。',
        voiceText: `爬楼梯${goalMinutes}分钟计时结束，恭喜达成今日目标，请放松拉伸并记得打卡。`,
        onAutoStop: () => setAlarmRinging(false),
      });
    } else {
      showToast(`爬楼梯 ${goalMinutes} 分钟已结束，记得点击打卡记录`);
    }
  }, [alarmPrefs, goalMinutes, goalSeconds, nowMs, showToast, timer]);

  // 组件卸载清理
  useEffect(() => {
    return () => {
      workoutAlarm.stopAlarm();
      void workoutAlarm.releaseWakeLock();
    };
  }, []);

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

  const stopAllReminderAlerts = () => {
    workoutAlarm.stopAlarm();
    setAlarmRinging(false);
    setCompletionModalOpen(false);
  };

  const handleToggleRun = () => {
    const t = Date.now();
    setNowMs(t);
    if (timer.status !== 'running' && alarmPrefs.enabled && alarmPrefs.soundEnabled) {
      // 同步在用户点击回调内解锁 iOS Safari / 鸿蒙浏览器音频通道
      workoutAlarm.primeMedia(alarmPrefs.soundType);
    }
    setTimer((cur) =>
      cur.status === 'running' ? pauseTimer(cur, t) : startTimer(cur, t)
    );
  };

  const handleReset = () => {
    stopAllReminderAlerts();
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
    stopAllReminderAlerts();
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

  const handleTestReminder = () => {
    const activePrefs: WorkoutAlarmPrefs = {
      ...alarmPrefs,
      enabled: true,
    };
    workoutAlarm.playSingleAlert(activePrefs, {
      title: '🔔 爬楼梯结束提醒试听',
      body: `已为 ${platform.label} 开启铃声、语音与页内弹窗提醒。`,
      voiceText: '爬楼梯三十分钟计时结束提醒试听，祝你锻炼顺利。',
    });
    const activeParts = [
      activePrefs.soundEnabled ? '铃声' : null,
      activePrefs.voiceEnabled && capabilities.supportsVoice ? '语音' : null,
      activePrefs.vibrateEnabled && capabilities.supportsVibration ? '震动' : null,
      notifPermission === 'granted' ? '系统通知' : null,
    ].filter(Boolean);
    showToast(
      `已试听结束提醒（${activeParts.length > 0 ? activeParts.join(' + ') : '页内弹窗'}）`
    );
  };

  const handleRequestNotifPermission = async () => {
    const res = await workoutAlarm.requestNotificationPermission();
    setNotifPermission(res);
    if (res === 'granted') {
      setAlarmPrefs((prev) => ({ ...prev, notificationEnabled: true }));
      showToast('已授权系统通知提醒');
    } else if (res === 'denied') {
      showToast('浏览器通知权限被拒绝，可改用铃声 + 语音 + 页内弹窗', 'info');
    }
  };

  const updatePref = <K extends keyof WorkoutAlarmPrefs>(
    key: K,
    value: WorkoutAlarmPrefs[K]
  ) => {
    setAlarmPrefs((prev) => ({ ...prev, [key]: value }));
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

  const channelChips = [
    alarmPrefs.soundEnabled ? '铃声' : null,
    alarmPrefs.voiceEnabled && capabilities.supportsVoice ? '语音播报' : null,
    alarmPrefs.vibrateEnabled && capabilities.supportsVibration ? '震动' : null,
    !platform.isMobile ? '标签页闪烁' : '页内强弹窗',
    notifPermission === 'granted' && alarmPrefs.notificationEnabled ? '系统通知' : null,
  ].filter(Boolean);

  return (
    <div className="space-y-6">
      {/* 顶部标题与今日进度 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#2D2823]">
            爬楼梯锻炼
          </h1>
          <p className="mt-1 text-xs text-[#7A7066]">
            每日目标 {goalMinutes} 分钟 · 支持多次分段累计完成与跨设备结束提醒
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
              今日 {Math.floor(todayCompletedSeconds / 60)} / {goalMinutes} 分钟
            </span>
          </div>
        </div>
      </div>

      {/* 主计时器大卡片 */}
      <div className="rounded-3xl border border-[#E8E0D5] bg-white p-6 shadow-2xs sm:p-8">
        <div className="mx-auto flex max-w-lg flex-col items-center">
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
              {goalMinutes} 分钟倒计时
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
                {timer.mode === 'countdown' ? `距离 ${goalMinutes} 分钟剩余` : '本次已爬楼梯'}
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

          {/* 计时结束提醒控制栏（适配 Mac / Windows / 安卓 / 苹果 / 鸿蒙） */}
          <div className="mt-4 w-full rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0]/85 p-3.5 sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {alarmPrefs.enabled ? (
                    <BellRing className="h-4 w-4 shrink-0 text-[#5C7C5E]" />
                  ) : (
                    <BellOff className="h-4 w-4 shrink-0 text-[#7A7066]" />
                  )}
                  <span className="text-sm font-semibold text-[#2D2823]">
                    计时结束提醒
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#5C7C5E] ring-1 ring-[#E8E0D5]">
                    <Smartphone className="h-3 w-3" />
                    {platform.label}
                  </span>
                  {wakeLockActive && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#C98A3E]/15 px-2 py-0.5 text-[10px] font-medium text-[#9F6824]">
                      <Sun className="h-3 w-3" />
                      屏幕常亮中
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-[#7A7066]">
                  {alarmPrefs.enabled
                    ? `到 ${goalMinutes} 分钟将触发：${channelChips.join(' · ') || '页内强弹窗'}`
                    : '已关闭结束提醒，仅静默计时'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleTestReminder}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E8E0D5] bg-white px-3 py-1.5 text-xs font-medium text-[#2D2823] transition hover:border-[#5C7C5E] hover:text-[#5C7C5E]"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#5C7C5E]" />
                  试听提醒
                </button>

                <button
                  type="button"
                  onClick={() => setShowReminderSettings((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E8E0D5] bg-white px-3 py-1.5 text-xs font-medium text-[#2D2823] transition hover:bg-[#F3EDE4]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#7A7066]" />
                  提醒设置
                  {showReminderSettings ? (
                    <ChevronUp className="h-3.5 w-3.5 text-[#7A7066]" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-[#7A7066]" />
                  )}
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={alarmPrefs.enabled}
                  onClick={() => updatePref('enabled', !alarmPrefs.enabled)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    alarmPrefs.enabled
                      ? 'bg-[#5C7C5E] text-white'
                      : 'border border-[#E8E0D5] bg-white text-[#7A7066]'
                  }`}
                >
                  {alarmPrefs.enabled ? '已开启' : '已关闭'}
                </button>
              </div>
            </div>

            {showReminderSettings && (
              <div className="mt-3.5 space-y-3 border-t border-[#E8E0D5] pt-3.5 text-xs">
                {/* 铃声与音色选择 */}
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[#2D2823]">
                    <input
                      type="checkbox"
                      checked={alarmPrefs.soundEnabled}
                      onChange={(e) =>
                        updatePref('soundEnabled', e.target.checked)
                      }
                      className="h-4 w-4 rounded accent-[#5C7C5E]"
                    />
                    提示铃声（循环响铃直到手动确认）
                  </label>

                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(ALARM_SOUND_LABELS) as AlarmSoundType[]).map(
                      (sound) => (
                        <button
                          key={sound}
                          type="button"
                          onClick={() => {
                            updatePref('soundType', sound);
                            workoutAlarm.playSingleAlert({
                              ...alarmPrefs,
                              enabled: true,
                              soundEnabled: true,
                              voiceEnabled: false,
                              vibrateEnabled: false,
                              notificationEnabled: false,
                              soundType: sound,
                            });
                          }}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                            alarmPrefs.soundType === sound
                              ? 'bg-[#5C7C5E] text-white'
                              : 'border border-[#E8E0D5] bg-white text-[#7A7066] hover:text-[#2D2823]'
                          }`}
                        >
                          {ALARM_SOUND_LABELS[sound]}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* 语音播报 & 震动 & 屏幕常亮 */}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center justify-between rounded-xl bg-white px-3 py-2 ring-1 ring-[#E8E0D5]">
                    <span className="font-medium text-[#2D2823]">
                      中文语音播报
                      {!capabilities.supportsVoice && (
                        <span className="ml-1 text-[10px] font-normal text-[#7A7066]">
                          (当前浏览器不支持)
                        </span>
                      )}
                    </span>
                    <input
                      type="checkbox"
                      disabled={!capabilities.supportsVoice}
                      checked={
                        capabilities.supportsVoice && alarmPrefs.voiceEnabled
                      }
                      onChange={(e) =>
                        updatePref('voiceEnabled', e.target.checked)
                      }
                      className="h-4 w-4 rounded accent-[#5C7C5E]"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center justify-between rounded-xl bg-white px-3 py-2 ring-1 ring-[#E8E0D5]">
                    <span className="font-medium text-[#2D2823]">
                      手机震动提醒
                      {!capabilities.supportsVibration && (
                        <span className="ml-1 text-[10px] font-normal text-[#7A7066]">
                          (安卓/鸿蒙支持)
                        </span>
                      )}
                    </span>
                    <input
                      type="checkbox"
                      disabled={!capabilities.supportsVibration}
                      checked={
                        capabilities.supportsVibration &&
                        alarmPrefs.vibrateEnabled
                      }
                      onChange={(e) =>
                        updatePref('vibrateEnabled', e.target.checked)
                      }
                      className="h-4 w-4 rounded accent-[#5C7C5E]"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center justify-between rounded-xl bg-white px-3 py-2 ring-1 ring-[#E8E0D5]">
                    <span className="font-medium text-[#2D2823]">
                      运动时保持屏幕常亮
                      {!capabilities.supportsWakeLock ||
                      !capabilities.isSecureContext ? (
                        <span className="ml-1 text-[10px] font-normal text-[#7A7066]">
                          (需 HTTPS/本机)
                        </span>
                      ) : null}
                    </span>
                    <input
                      type="checkbox"
                      checked={alarmPrefs.keepAwakeEnabled}
                      onChange={(e) =>
                        updatePref('keepAwakeEnabled', e.target.checked)
                      }
                      className="h-4 w-4 rounded accent-[#5C7C5E]"
                    />
                  </label>

                  <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2 ring-1 ring-[#E8E0D5]">
                    <span className="font-medium text-[#2D2823]">
                      系统桌面/横幅通知
                    </span>
                    {!capabilities.isSecureContext ? (
                      <span className="text-[10px] text-[#7A7066]">
                        HTTP 降级为页内强提醒
                      </span>
                    ) : notifPermission === 'granted' ? (
                      <span className="rounded-full bg-[#5C7C5E]/15 px-2 py-0.5 text-[10px] font-medium text-[#3F5D41]">
                        已授权
                      </span>
                    ) : notifPermission === 'denied' ? (
                      <span className="text-[10px] text-[#B85D43]">
                        已在浏览器禁用
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleRequestNotifPermission()}
                        className="rounded-lg bg-[#5C7C5E]/12 px-2.5 py-1 text-[11px] font-medium text-[#5C7C5E] hover:bg-[#5C7C5E]/20"
                      >
                        点击授权
                      </button>
                    )}
                  </div>
                </div>

                {/* 当前设备专属适配说明 */}
                <div className="rounded-xl border border-[#5C7C5E]/25 bg-[#F4F8F4] px-3 py-2.5 text-[11px] leading-relaxed text-[#3F5D41]">
                  <strong>{platform.label}适配说明：</strong>
                  {platform.tip}
                </div>
              </div>
            )}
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

      {/* 计时结束全屏强提醒弹窗（通过 Portal 挂载到 body，切到其他标签页也能直接弹出） */}
      {completionModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="爬楼梯计时结束提醒"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#2D2823]/55 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-md rounded-3xl border border-[#E8E0D5] bg-white p-6 text-center shadow-2xl">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#5C7C5E]/15 text-[#5C7C5E]">
                <BellRing
                  className={`h-8 w-8 ${alarmRinging ? 'animate-bounce' : ''}`}
                />
              </div>

              <h2 className="mt-4 text-xl font-bold text-[#2D2823]">
                🎉 爬楼梯 {goalMinutes} 分钟计时结束！
              </h2>
              <p className="mt-1.5 text-sm text-[#7A7066]">
                本次已计{' '}
                <span className="font-semibold text-[#2D2823]">
                  {formatClock(elapsedSeconds)}
                </span>
                ，估算消耗{' '}
                <span className="font-semibold text-[#C98A3E]">
                  {estimateStairCalories(profile.currentWeightKg, elapsedSeconds)} kcal
                </span>
              </p>

              {alarmRinging && (
                <div className="mt-4 flex items-center justify-center gap-2 rounded-2xl border border-[#C98A3E]/30 bg-[#FFFBF5] px-3 py-2 text-xs font-medium text-[#9F6824]">
                  <span>正在响铃/震动提醒中…</span>
                  <button
                    type="button"
                    onClick={() => {
                      workoutAlarm.stopAlarm();
                      setAlarmRinging(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 text-[11px] font-semibold text-[#2D2823] ring-1 ring-[#E8E0D5] hover:bg-[#F3EDE4]"
                  >
                    <VolumeX className="h-3 w-3" />
                    先静音
                  </button>
                </div>
              )}

              <div className="mt-6 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleSaveSession()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#5C7C5E] px-5 py-3.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#4E6B50]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  停止提醒并立即打卡
                </button>
                <button
                  type="button"
                  onClick={stopAllReminderAlerts}
                  className="inline-flex w-full items-center justify-center rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] px-5 py-3 text-xs font-medium text-[#7A7066] transition hover:bg-[#F3EDE4] hover:text-[#2D2823]"
                >
                  关闭提醒（暂不打卡）
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
