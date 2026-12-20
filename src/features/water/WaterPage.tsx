import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Droplets,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ProgressRing } from '../../components/ProgressRing';
import { todayString } from '../../lib/date';
import {
  computeWaterPeriodStats,
  DEFAULT_WATER_COUNT,
  DEFAULT_WATER_END_TIME,
  DEFAULT_WATER_GOAL_ML,
  DEFAULT_WATER_START_TIME,
  generateWaterReminderTimes,
  getNextCupMl,
  getNextWaterReminder,
} from '../../lib/water/waterSchedule';
import { waterReminderBridge } from '../../lib/water/waterBridge';
import {
  getAlarmCapabilities,
  loadAlarmPrefs,
  workoutAlarm,
  type AlarmNotifPermission,
} from '../../lib/workout/alarm';
import { useApp } from '../../store/AppContext';

const WATER_TRIGGERED_STORAGE_KEY = 'fitjournal_water_triggered_slot_v1';

export const WaterPage: React.FC = () => {
  const {
    profile,
    waterLogs,
    updateWaterSettings,
    addWaterLog,
    deleteWaterLog,
    showToast,
  } = useApp();

  const today = todayString();
  const capabilities = useMemo(() => getAlarmCapabilities(), []);

  const [goalDraft, setGoalDraft] = useState(
    String(profile.dailyWaterGoalMl ?? DEFAULT_WATER_GOAL_ML)
  );
  const [countDraft, setCountDraft] = useState(
    String(profile.dailyWaterCount ?? DEFAULT_WATER_COUNT)
  );
  const [startDraft, setStartDraft] = useState(
    profile.waterStartTime || DEFAULT_WATER_START_TIME
  );
  const [endDraft, setEndDraft] = useState(
    profile.waterEndTime || DEFAULT_WATER_END_TIME
  );
  const [reminderEnabled, setReminderEnabled] = useState(
    profile.waterReminderEnabled ?? true
  );
  const [scheduleTimes, setScheduleTimes] = useState<string[]>(() =>
    profile.waterScheduleTimes && profile.waterScheduleTimes.length > 0
      ? profile.waterScheduleTimes
      : generateWaterReminderTimes(
          profile.dailyWaterCount ?? DEFAULT_WATER_COUNT,
          profile.waterStartTime || DEFAULT_WATER_START_TIME,
          profile.waterEndTime || DEFAULT_WATER_END_TIME
        )
  );

  const [customMl, setCustomMl] = useState('');
  const [newTimeInput, setNewTimeInput] = useState('10:30');
  const [statsDays, setStatsDays] = useState<7 | 30>(7);
  const [savingSettings, setSavingSettings] = useState(false);
  const [dueModalOpen, setDueModalOpen] = useState(false);
  const [dueTimeLabel, setDueTimeLabel] = useState('');
  const [nowTick, setNowTick] = useState(() => new Date());
  const [notifPerm, setNotifPerm] = useState<AlarmNotifPermission>(
    () => getAlarmCapabilities().notificationPermission
  );

  // 云端同步回传后刷新表单草稿
  useEffect(() => {
    setGoalDraft(String(profile.dailyWaterGoalMl ?? DEFAULT_WATER_GOAL_ML));
    setCountDraft(String(profile.dailyWaterCount ?? DEFAULT_WATER_COUNT));
    setStartDraft(profile.waterStartTime || DEFAULT_WATER_START_TIME);
    setEndDraft(profile.waterEndTime || DEFAULT_WATER_END_TIME);
    setReminderEnabled(profile.waterReminderEnabled ?? true);
    if (profile.waterScheduleTimes && profile.waterScheduleTimes.length > 0) {
      setScheduleTimes(profile.waterScheduleTimes);
    } else {
      setScheduleTimes(
        generateWaterReminderTimes(
          profile.dailyWaterCount ?? DEFAULT_WATER_COUNT,
          profile.waterStartTime || DEFAULT_WATER_START_TIME,
          profile.waterEndTime || DEFAULT_WATER_END_TIME
        )
      );
    }
  }, [
    profile.dailyWaterCount,
    profile.dailyWaterGoalMl,
    profile.waterEndTime,
    profile.waterReminderEnabled,
    profile.waterScheduleTimes,
    profile.waterStartTime,
  ]);

  const effectiveGoalMl = Math.max(
    200,
    Number(goalDraft) || profile.dailyWaterGoalMl || DEFAULT_WATER_GOAL_ML
  );
  const effectiveCount = Math.max(
    1,
    Math.min(
      24,
      Number(countDraft) || profile.dailyWaterCount || DEFAULT_WATER_COUNT
    )
  );
  const suggestedCupMl = Math.max(
    50,
    Math.round(effectiveGoalMl / effectiveCount / 10) * 10
  );

  // 同步原生安卓 AlarmManager 推送计划（APK 内后台锁屏准时推送 & 镜像到 vivo WATCH GT 2）
  useEffect(() => {
    void waterReminderBridge.syncNativeSchedule({
      enabled: profile.waterReminderEnabled ?? true,
      times:
        profile.waterScheduleTimes && profile.waterScheduleTimes.length > 0
          ? profile.waterScheduleTimes
          : generateWaterReminderTimes(
              profile.dailyWaterCount ?? DEFAULT_WATER_COUNT,
              profile.waterStartTime || DEFAULT_WATER_START_TIME,
              profile.waterEndTime || DEFAULT_WATER_END_TIME
            ),
      cupMl: Math.max(
        50,
        Math.round(
          (profile.dailyWaterGoalMl ?? DEFAULT_WATER_GOAL_ML) /
            Math.max(1, profile.dailyWaterCount ?? DEFAULT_WATER_COUNT) /
            10
        ) * 10
      ),
    });
  }, [
    profile.dailyWaterCount,
    profile.dailyWaterGoalMl,
    profile.waterEndTime,
    profile.waterReminderEnabled,
    profile.waterScheduleTimes,
    profile.waterStartTime,
  ]);

  // 常驻检查当前时刻是否命中喝水时间点（跨页面后台运行）
  useEffect(() => {
    const checkWaterReminder = () => {
      const now = new Date();
      setNowTick(now);

      const isEnabled = profile.waterReminderEnabled ?? true;
      if (!isEnabled) return;

      const activeTimes =
        profile.waterScheduleTimes && profile.waterScheduleTimes.length > 0
          ? profile.waterScheduleTimes
          : generateWaterReminderTimes(
              profile.dailyWaterCount ?? DEFAULT_WATER_COUNT,
              profile.waterStartTime || DEFAULT_WATER_START_TIME,
              profile.waterEndTime || DEFAULT_WATER_END_TIME
            );

      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      if (!activeTimes.includes(hhmm)) return;

      const slotKey = `${todayString()}_${hhmm}`;
      try {
        if (localStorage.getItem(WATER_TRIGGERED_STORAGE_KEY) === slotKey) {
          return;
        }
        localStorage.setItem(WATER_TRIGGERED_STORAGE_KEY, slotKey);
      } catch {
        // 忽略存储异常
      }

      const cup = Math.max(
        50,
        Math.round(
          (profile.dailyWaterGoalMl ?? DEFAULT_WATER_GOAL_ML) /
            Math.max(1, profile.dailyWaterCount ?? DEFAULT_WATER_COUNT) /
            10
        ) * 10
      );
      setDueTimeLabel(hhmm);
      setDueModalOpen(true);

      const prefs = loadAlarmPrefs();
      workoutAlarm.playSingleAlert(
        { ...prefs, enabled: true },
        {
          title: '💧 该喝水啦！（轻步健身提醒）',
          body: `现在是 ${hhmm}，建议补充约 ${cup} mL 温水，保持减脂代谢与身体水分。`,
          voiceText: `现在是${hhmm}，该喝水啦，建议补充约${cup}毫升水。`,
        }
      );
    };

    checkWaterReminder();
    const id = window.setInterval(checkWaterReminder, 15000);
    return () => window.clearInterval(id);
  }, [
    profile.dailyWaterCount,
    profile.dailyWaterGoalMl,
    profile.waterEndTime,
    profile.waterReminderEnabled,
    profile.waterScheduleTimes,
    profile.waterStartTime,
  ]);

  const todayLogs = useMemo(
    () => waterLogs.filter((w) => w.logDate === today),
    [today, waterLogs]
  );

  const todayTotalMl = useMemo(
    () => todayLogs.reduce((s, w) => s + w.amountMl, 0),
    [todayLogs]
  );

  const todayRemainingMl = Math.max(0, effectiveGoalMl - todayTotalMl);

  const nextCup = useMemo(
    () =>
      getNextCupMl(effectiveGoalMl, effectiveCount, todayTotalMl, todayLogs.length),
    [effectiveCount, effectiveGoalMl, todayLogs.length, todayTotalMl]
  );

  const nextReminder = useMemo(
    () =>
      reminderEnabled
        ? getNextWaterReminder(scheduleTimes, nowTick)
        : null,
    [nowTick, reminderEnabled, scheduleTimes]
  );

  const periodStats = useMemo(
    () =>
      computeWaterPeriodStats(waterLogs, effectiveGoalMl, statsDays, today),
    [effectiveGoalMl, statsDays, today, waterLogs]
  );

  const handleRegenerateSchedule = (
    nextCount = effectiveCount,
    nextStart = startDraft,
    nextEnd = endDraft
  ) => {
    const times = generateWaterReminderTimes(nextCount, nextStart, nextEnd);
    setScheduleTimes(times);
    return times;
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingSettings(true);
    try {
      const cleanTimes =
        scheduleTimes.length > 0
          ? scheduleTimes
          : generateWaterReminderTimes(effectiveCount, startDraft, endDraft);
      await updateWaterSettings({
        dailyWaterGoalMl: effectiveGoalMl,
        dailyWaterCount: effectiveCount,
        waterReminderEnabled: reminderEnabled,
        waterStartTime: startDraft,
        waterEndTime: endDraft,
        waterScheduleTimes: cleanTimes,
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddTimeChip = () => {
    const val = newTimeInput.trim();
    if (!/^\d{2}:\d{2}$/.test(val)) return;
    if (scheduleTimes.includes(val)) return;
    setScheduleTimes((prev) => [...prev, val].sort());
  };

  const handleRemoveTimeChip = (time: string) => {
    setScheduleTimes((prev) => prev.filter((t) => t !== time));
  };

  const handleTestWaterPush = async () => {
    const sentNative = await waterReminderBridge.sendNativeTestPush(
      suggestedCupMl
    );
    const prefs = loadAlarmPrefs();
    workoutAlarm.playSingleAlert(
      { ...prefs, enabled: true },
      {
        title: '💧 喝水提醒推送测试',
        body: `该喝水啦！建议饮用 ${suggestedCupMl} mL 温水。`,
        voiceText: `喝水提醒推送测试成功，建议每次饮用约${suggestedCupMl}毫升水。`,
      }
    );
    setDueTimeLabel(
      `${String(new Date().getHours()).padStart(2, '0')}:${String(
        new Date().getMinutes()
      ).padStart(2, '0')}`
    );
    setDueModalOpen(true);
    showToast(
      sentNative
        ? '已发送手机原生通知推送（将同步至 vivo WATCH GT 2）'
        : '已触发喝水推送（铃声 + 语音 + 页内弹窗）'
    );
  };

  const handleRequestNotifPermission = async () => {
    const res = await workoutAlarm.requestNotificationPermission();
    setNotifPerm(res);
    if (res === 'granted') {
      showToast('已授权系统通知，到点会自动推送喝水提醒');
    } else {
      showToast('通知权限未开启，可直接使用铃声 + 语音 + 页内弹窗提醒', 'info');
    }
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ml = Math.round(Number(customMl));
    if (!Number.isFinite(ml) || ml < 10 || ml > 3000) {
      showToast('请输入 10 ~ 3000 mL 之间的水量', 'error');
      return;
    }
    await addWaterLog(ml, today, '自定义饮水');
    setCustomMl('');
  };

  return (
    <div className="space-y-6">
      {/* 顶部标题 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#2D2823]">
            每日喝水提醒与饮水统计
          </h1>
          <p className="mt-1 text-xs text-[#655E55]">
            自定义全天饮水量、喝水次数与手机推送时刻表，辅助燃脂代谢与减脂期饱腹感
          </p>
        </div>

        <div className="inline-flex items-center gap-2 self-start rounded-2xl border border-[#3B82A6]/25 bg-[#F2F7FA] px-3.5 py-2 text-xs font-medium text-[#2A627F]">
          <Clock className="h-4 w-4" />
          {nextReminder ? (
            <span>
              下次提醒：{nextReminder.isTomorrow ? '明日 ' : '今日 '}
              <strong>{nextReminder.time}</strong>（约 {nextReminder.inMinutes} 分钟后）
            </span>
          ) : (
            <span>喝水定时提醒已关闭</span>
          )}
        </div>
      </div>

      {/* 今日喝水核心看板 + 一键记水 */}
      <div className="rounded-3xl border border-[#E8E0D5] bg-white p-5 shadow-2xs sm:p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
          <div className="flex items-center gap-5 lg:w-80 lg:border-r lg:border-[#E8E0D5] lg:pr-6">
            <ProgressRing
              value={todayTotalMl}
              max={effectiveGoalMl}
              size={112}
              strokeWidth={10}
              color={todayTotalMl >= effectiveGoalMl ? '#5C7C5E' : '#3B82A6'}
            >
              <span className="text-lg font-bold text-[#2D2823]">
                {todayTotalMl}
              </span>
              <span className="text-[10px] text-[#655E55]">今日 mL</span>
            </ProgressRing>

            <div className="space-y-1.5">
              <div className="text-xs text-[#655E55]">今日目标饮水量</div>
              <div className="text-xl font-semibold text-[#2D2823]">
                {effectiveGoalMl} mL
              </div>
              <div className="text-xs text-[#655E55]">
                已喝 <strong>{todayLogs.length}</strong> / {effectiveCount} 次 ·{' '}
                {todayRemainingMl > 0
                  ? `还差 ${todayRemainingMl} mL`
                  : '🎉 今日已达标'}
              </div>
            </div>
          </div>

          <div className="flex-1 space-y-3">
            <div className="text-[13px] text-[#655E55]">
              {nextCup.isFinalRemainder ? (
                <>
                  距今日目标仅差{' '}
                  <strong className="text-[#3B82A6]">{nextCup.nextMl} mL</strong>
                  ，点一次即可补完
                </>
              ) : (
                <>
                  快捷记录喝水（按设定次数，每次约{' '}
                  <strong className="text-[#3B82A6]">{nextCup.avgCupMl} mL</strong>）
                </>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  void addWaterLog(
                    nextCup.nextMl,
                    today,
                    nextCup.isFinalRemainder ? '补足剩余' : '按次打卡'
                  )
                }
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#3B82A6] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#316E8E]"
              >
                <Droplets className="h-4 w-4" />
                {nextCup.isFinalRemainder
                  ? `补完最后 ${nextCup.nextMl} mL`
                  : `喝一杯 (${nextCup.nextMl} mL)`}
              </button>

              {[200, 300, 500].map((ml) => (
                <button
                  key={ml}
                  type="button"
                  onClick={() => void addWaterLog(ml, today, '快捷喝水')}
                  className="min-h-[44px] rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3.5 py-2 text-[13px] font-medium text-[#2D2823] transition hover:border-[#3B82A6] hover:text-[#3B82A6]"
                >
                  + {ml} mL
                </button>
              ))}
            </div>

            <form onSubmit={handleCustomSubmit} className="flex items-center gap-2 pt-1">
              <input
                type="number"
                min="10"
                max="3000"
                step="10"
                value={customMl}
                onChange={(e) => setCustomMl(e.target.value)}
                placeholder="输入其他水量 (mL)"
                className="min-h-[42px] w-44 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-2 text-[13px] outline-none focus:border-[#3B82A6]"
              />
              <button
                type="submit"
                className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-[#3B82A6]/40 bg-white px-3 py-2 text-[13px] font-medium text-[#2A627F] hover:bg-[#F2F7FA]"
              >
                <Plus className="h-3.5 w-3.5" />
                记录水量
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* 可折叠的提醒时刻与系统推送设置（让今日饮水记录紧接打卡区） */}
      <details className="group rounded-2xl border border-[#E8E0D5] bg-white">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3.5 text-sm font-semibold text-[#2D2823] hover:bg-[#FAF7F2]">
          <span className="flex items-center gap-2">
            {reminderEnabled ? (
              <Bell className="h-4 w-4 text-[#3B82A6]" />
            ) : (
              <BellOff className="h-4 w-4 text-[#655E55]" />
            )}
            提醒时刻与推送设置（{effectiveGoalMl} mL · {effectiveCount} 次/天）
          </span>
          <span className="text-xs font-medium text-[#655E55] group-open:hidden">
            展开调整
          </span>
          <span className="hidden text-xs font-medium text-[#655E55] group-open:inline">
            收起
          </span>
        </summary>
        <form
          onSubmit={handleSaveSettings}
          className="border-t border-[#E8E0D5] p-5 sm:p-6"
        >
        <div className="flex flex-col gap-3 border-b border-[#E8E0D5] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#2D2823]">
              {reminderEnabled ? (
                <Bell className="h-4 w-4 text-[#3B82A6]" />
              ) : (
                <BellOff className="h-4 w-4 text-[#655E55]" />
              )}
              自定义水量、次数与手机推送设置
            </h2>
            <p className="mt-1 text-xs text-[#655E55]">
              修改目标水量或次数后可点击「按次数均分时间」自动排布整天提醒，支持自定义增删时间点
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleTestWaterPush()}
              className="inline-flex items-center gap-1 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-1.5 text-xs font-medium text-[#2D2823] hover:border-[#3B82A6] hover:text-[#3B82A6]"
            >
              <Send className="h-3.5 w-3.5 text-[#3B82A6]" />
              测试喝水推送
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={reminderEnabled}
              onClick={() => setReminderEnabled((v) => !v)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                reminderEnabled
                  ? 'bg-[#3B82A6] text-white'
                  : 'border border-[#E8E0D5] bg-[#F8F5F0] text-[#655E55]'
              }`}
            >
              {reminderEnabled ? '推送提醒：开启' : '推送提醒：关闭'}
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-4">
          <div className="rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0]/70 p-3.5">
            <label className="block text-xs font-medium text-[#655E55]">
              1. 一天目标水量 (mL)
            </label>
            <input
              type="number"
              min="500"
              max="6000"
              step="50"
              value={goalDraft}
              onChange={(e) => setGoalDraft(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#E8E0D5] bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#3B82A6]"
            />
            <div className="mt-2 flex flex-wrap gap-1">
              {[2000, 2500, 3000, 3500].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setGoalDraft(String(v))}
                  className="rounded-lg bg-white px-2 py-0.5 text-[10px] font-medium text-[#655E55] ring-1 ring-[#E8E0D5] hover:text-[#3B82A6]"
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0]/70 p-3.5">
            <label className="block text-xs font-medium text-[#655E55]">
              2. 一天喝水次数 (次)
            </label>
            <input
              type="number"
              min="1"
              max="24"
              value={countDraft}
              onChange={(e) => setCountDraft(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#E8E0D5] bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#3B82A6]"
            />
            <div className="mt-2 flex flex-wrap gap-1">
              {[6, 8, 10, 12].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setCountDraft(String(c));
                    handleRegenerateSchedule(c, startDraft, endDraft);
                  }}
                  className="rounded-lg bg-white px-2 py-0.5 text-[10px] font-medium text-[#655E55] ring-1 ring-[#E8E0D5] hover:text-[#3B82A6]"
                >
                  {c}次
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0]/70 p-3.5">
            <label className="block text-xs font-medium text-[#655E55]">
              开始提醒时间
            </label>
            <input
              type="time"
              value={startDraft}
              onChange={(e) => setStartDraft(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#E8E0D5] bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#3B82A6]"
            />
            <p className="mt-2 text-[10px] text-[#655E55]">每次约 {suggestedCupMl} mL</p>
          </div>

          <div className="rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0]/70 p-3.5">
            <label className="block text-xs font-medium text-[#655E55]">
              结束提醒时间
            </label>
            <input
              type="time"
              value={endDraft}
              onChange={(e) => setEndDraft(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#E8E0D5] bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#3B82A6]"
            />
            <button
              type="button"
              onClick={() =>
                handleRegenerateSchedule(effectiveCount, startDraft, endDraft)
              }
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#3B82A6] hover:underline"
            >
              <RefreshCw className="h-3 w-3" />
              按次数均分时间点
            </button>
          </div>
        </div>

        {/* 提醒时刻表编辑区 */}
        <div className="mt-4 rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0]/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#2D2823]">
              3. 每日提醒时间点（共 {scheduleTimes.length} 个 · 到点推送手机通知）
            </span>
            <div className="flex items-center gap-1.5">
              <input
                type="time"
                value={newTimeInput}
                onChange={(e) => setNewTimeInput(e.target.value)}
                className="rounded-lg border border-[#E8E0D5] bg-white px-2 py-1 text-xs outline-none"
              />
              <button
                type="button"
                onClick={handleAddTimeChip}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-[#3B82A6] ring-1 ring-[#E8E0D5] hover:bg-[#F2F7FA]"
              >
                <Plus className="h-3 w-3" />
                加时间点
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {scheduleTimes.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#3B82A6]/30 bg-white px-3 py-1 text-xs font-medium text-[#2D2823]"
              >
                <Clock className="h-3 w-3 text-[#3B82A6]" />
                {t}
                <button
                  type="button"
                  onClick={() => handleRemoveTimeChip(t)}
                  aria-label={`删除 ${t}`}
                  className="text-[#655E55] hover:text-[#B85D43]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>

          <div className="mt-3 flex flex-col gap-2 border-t border-[#E8E0D5] pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-[11px] text-[#655E55]">
              {waterReminderBridge.isNativeAndroid()
                ? '✅ 安卓 APK 已激活系统 AlarmManager 后台定时推送（锁屏也会通知，并可同步到 vivo WATCH GT 2）'
                : capabilities.isSecureContext
                  ? notifPerm === 'granted'
                    ? '✅ 浏览器通知已授权：到点将推送系统横幅 + 响铃 + 语音'
                    : '网页端点击右侧授权系统通知；在 vivo 手机安装本项目的 APK 可实现锁屏离线准时推送'
                  : '当前为 HTTP 网页环境，停留在应用内到点会触发铃声 + 语音 + 弹窗；安装本项目安卓 APK 后支持锁屏后台原生推送'}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!waterReminderBridge.isNativeAndroid() &&
                capabilities.isSecureContext &&
                notifPerm !== 'granted' && (
                  <button
                    type="button"
                    onClick={() => void handleRequestNotifPermission()}
                    className="rounded-xl border border-[#3B82A6]/40 bg-white px-3 py-1.5 text-xs font-medium text-[#3B82A6] hover:bg-[#F2F7FA]"
                  >
                    授权系统推送
                  </button>
                )}

              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C7C5E] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#4E6B50] disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {savingSettings ? '保存中...' : '保存喝水设置并生效'}
              </button>
            </div>
          </div>
        </div>
      </form>
      </details>

      {/* 喝水统计量图表 + 今日喝水流水 */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-3xl border border-[#E8E0D5] bg-white p-5 shadow-2xs lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#2D2823]">
                喝水统计量分析
              </h2>
              <p className="text-xs text-[#655E55]">
                日均 {periodStats.avgMl} mL · 达标 {periodStats.metDays} /{' '}
                {statsDays} 天 · 累计 {periodStats.totalCount} 次
              </p>
            </div>

            <div className="inline-flex rounded-xl bg-[#F3EDE4] p-1">
              {([7, 30] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setStatsDays(d)}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                    statsDays === d
                      ? 'bg-white text-[#2D2823] shadow-2xs'
                      : 'text-[#655E55]'
                  }`}
                >
                  近 {d} 天
                </button>
              ))}
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={periodStats.series}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DD" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#655E55' }}
                  axisLine={{ stroke: '#E8E0D5' }}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#655E55' }}
                  axisLine={{ stroke: '#E8E0D5' }}
                  width={44}
                />
                <Tooltip
                  formatter={(value: number) => [`${value} mL`, '饮水量']}
                  contentStyle={{
                    borderRadius: 12,
                    borderColor: '#E8E0D5',
                    fontSize: 12,
                  }}
                />
                <ReferenceLine
                  y={effectiveGoalMl}
                  stroke="#5C7C5E"
                  strokeDasharray="4 4"
                  label={{
                    value: `目标 ${effectiveGoalMl}mL`,
                    fill: '#5C7C5E',
                    fontSize: 10,
                    position: 'insideTopRight',
                  }}
                />
                <Bar
                  dataKey="totalMl"
                  fill="#3B82A6"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-3xl border border-[#E8E0D5] bg-white p-5 shadow-2xs">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#2D2823]">
                今日喝水记录
              </h2>
              <p className="text-xs text-[#655E55]">
                共 {todayLogs.length} 次 · 合计 {todayTotalMl} mL
              </p>
            </div>
          </div>

          {todayLogs.length === 0 ? (
            <div className="rounded-2xl bg-[#F8F5F0] py-10 text-center text-xs text-[#655E55]">
              今天还没有喝水记录，先点击上方「喝一杯」吧！
            </div>
          ) : (
            <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {todayLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between rounded-2xl bg-[#F8F5F0] px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#3B82A6]/15 text-[#3B82A6]">
                      <Droplets className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#2D2823]">
                        {log.amountMl} mL
                      </div>
                      <div className="text-[11px] text-[#655E55]">
                        {new Date(log.createdAt).toLocaleTimeString('zh-CN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                        {log.note ? ` · ${log.note}` : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteWaterLog(log.id)}
                    aria-label="删除饮水记录"
                    className="rounded-lg p-1 text-[#655E55] hover:bg-white hover:text-[#B85D43]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 到点全屏强提醒弹窗 */}
      {dueModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="喝水提醒弹窗"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#2D2823]/50 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-sm rounded-3xl border border-[#E8E0D5] bg-white p-6 text-center shadow-2xl">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#3B82A6]/15 text-[#3B82A6]">
                <Droplets className="h-7 w-7 motion-safe:animate-bounce" />
              </div>
              <h2 className="mt-4 text-xl font-bold text-[#2D2823]">
                💧 该喝水啦！（{dueTimeLabel}）
              </h2>
              <p className="mt-1.5 text-sm text-[#655E55]">
                建议补充约{' '}
                <strong className="text-[#3B82A6]">{suggestedCupMl} mL</strong>{' '}
                温水（今日已喝 {todayTotalMl} / {effectiveGoalMl} mL）
              </p>

              <div className="mt-5 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void addWaterLog(suggestedCupMl, today, '定时提醒打卡');
                    setDueModalOpen(false);
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#3B82A6] py-3 text-sm font-semibold text-white hover:bg-[#316E8E]"
                >
                  <Droplets className="h-4 w-4" />
                  已喝一杯 (+{suggestedCupMl} mL)
                </button>
                <button
                  type="button"
                  onClick={() => setDueModalOpen(false)}
                  className="w-full rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] py-2.5 text-xs font-medium text-[#655E55] hover:text-[#2D2823]"
                >
                  稍后提醒 / 关闭
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
