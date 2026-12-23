import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  BellOff,
  BellRing,
  Bluetooth,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Flame,
  Footprints,
  HeartPulse,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  Watch,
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
import {
  bleHeartRateBridge,
  shouldTriggerHrZoneAlert,
  type BleDeviceInfo,
  type BleHrState,
} from '../../lib/workout/bleHeartRate';
import {
  TARGET_HR_MAX,
  TARGET_HR_MIN,
  classifyHeartRateZone,
  computeHeartRateStats,
  vivoWatchBridge,
  type NativeWatchStatus,
} from '../../lib/workout/watchBridge';
import {
  PRESET_RADIO_STATIONS,
  type RadioStation,
} from '../../data/radioStations';
import {
  getAdjacentStation,
  loadRadioPrefs,
  mergeStationCatalog,
  saveRadioPrefs,
  workoutRadio,
  type RadioPlayerSnapshot,
  type WorkoutRadioPrefs,
} from '../../lib/workout/radioPlayer';
import {
  getWatchLink,
  regenerateWatchPairCode,
  resetWatchHeartRate,
  type WatchHeartRateSample,
  type WatchLinkSnapshot,
} from '../../services/selfHostedClient';
import { useApp } from '../../store/AppContext';
import { WorkoutMusicCard } from './WorkoutMusicCard';

export const WorkoutPage: React.FC = () => {
  const {
    profile,
    workoutLogs,
    backendProvider,
    user,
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
  const [radioPrefs, setRadioPrefs] = useState<WorkoutRadioPrefs>(() =>
    loadRadioPrefs()
  );
  const [radioSnapshot, setRadioSnapshot] = useState<RadioPlayerSnapshot>(() =>
    workoutRadio.getSnapshot()
  );
  const [showReminderSettings, setShowReminderSettings] = useState(false);
  const [completionModalOpen, setCompletionModalOpen] = useState(false);
  const [alarmRinging, setAlarmRinging] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [notifPermission, setNotifPermission] = useState<AlarmNotifPermission>(
    () => getAlarmCapabilities().notificationPermission
  );

  // vivo WATCH GT 2 双向联动状态
  const [watchSyncEnabled, setWatchSyncEnabled] = useState(true);
  const [watchPanelOpen, setWatchPanelOpen] = useState(false);
  const [watchLink, setWatchLink] = useState<WatchLinkSnapshot | null>(null);
  const [nativeWatchStatus, setNativeWatchStatus] =
    useState<NativeWatchStatus | null>(null);
  const [nativeHrSamples, setNativeHrSamples] = useState<WatchHeartRateSample[]>(
    []
  );
  const [copiedPairCode, setCopiedPairCode] = useState(false);
  const [regeneratingCode, setRegeneratingCode] = useState(false);
  const [bleState, setBleState] = useState<BleHrState>({
    supported: false,
    bluetoothEnabled: false,
    connected: false,
    connecting: false,
    scanning: false,
    deviceName: '',
    deviceAddress: '',
    lastDeviceName: '',
    lastDeviceAddress: '',
  });
  const [bleDevices, setBleDevices] = useState<BleDeviceInfo[]>([]);
  const [bleError, setBleError] = useState<string | null>(null);
  const [hrGuardAlwaysOn, setHrGuardAlwaysOn] = useState(false);
  const hrAlertZoneRef = useRef<'low' | 'optimal' | 'high' | 'idle'>('idle');
  const hrAlertLastMsRef = useRef<number>(0);

  const isSelfHostedAuthed = Boolean(backendProvider === 'selfhosted' && user);
  const platform = useMemo(() => detectPlatformInfo(), []);
  const capabilities = useMemo(() => getAlarmCapabilities(), []);

  const today = todayString();
  const goalMinutes = profile.dailyStairGoalMin || 30;
  const goalSeconds = goalMinutes * 60 || DAILY_STAIR_GOAL_SECONDS;

  // 持久化提醒设置
  useEffect(() => {
    saveAlarmPrefs(alarmPrefs);
  }, [alarmPrefs]);

  // 持久化运动电台偏好并同步音量/静音
  useEffect(() => {
    saveRadioPrefs(radioPrefs);
    workoutRadio.setVolume(radioPrefs.volume);
    workoutRadio.setMuted(radioPrefs.muted);
  }, [radioPrefs]);

  // 订阅单例电台播放状态
  useEffect(() => {
    return workoutRadio.subscribe(setRadioSnapshot);
  }, []);

  const allRadioStations = useMemo(
    () => mergeStationCatalog(PRESET_RADIO_STATIONS, radioPrefs.savedStations),
    [radioPrefs.savedStations]
  );

  const activeRadioStation = useMemo(
    () =>
      allRadioStations.find((s) => s.id === radioPrefs.selectedStationId) ??
      PRESET_RADIO_STATIONS[0],
    [allRadioStations, radioPrefs.selectedStationId]
  );

  const handleSelectAndPlayStation = useCallback((station: RadioStation) => {
    setRadioPrefs((prev) => ({
      ...prev,
      selectedStationId: station.id,
      savedStations: station.isPreset
        ? prev.savedStations
        : mergeStationCatalog(prev.savedStations, [station]),
    }));
    workoutRadio.play(station);
  }, []);

  const handleToggleRadioPlay = useCallback(() => {
    const snap = workoutRadio.getSnapshot();
    if (snap.status === 'playing' || snap.status === 'loading') {
      workoutRadio.pause();
    } else {
      workoutRadio.play(activeRadioStation);
    }
  }, [activeRadioStation]);

  const handleSwitchAdjacentStation = useCallback(
    (delta: 1 | -1) => {
      const next = getAdjacentStation(
        allRadioStations,
        activeRadioStation.id,
        delta
      );
      if (next) {
        handleSelectAndPlayStation(next);
      }
    },
    [activeRadioStation.id, allRadioStations, handleSelectAndPlayStation]
  );

  // 绑定锁屏通知栏与 vivo 手表媒体控制「上一台/下一台」回调
  useEffect(() => {
    workoutRadio.setPlaylistCallbacks({
      onPrev: () => handleSwitchAdjacentStation(-1),
      onNext: () => handleSwitchAdjacentStation(1),
    });
  }, [handleSwitchAdjacentStation]);

  // 初始化安卓原生手表通道（仅在 Capacitor Android APK 内生效）
  useEffect(() => {
    let mounted = true;
    void vivoWatchBridge.getNativeStatus().then((st) => {
      if (mounted) setNativeWatchStatus(st);
    });
    const unsub = vivoWatchBridge.subscribeNativeHeartRate((sample) => {
      setNativeHrSamples((prev) => [...prev, sample].slice(-60));
    });

    // 初始化 BLE 心率广播直连（0x180D / 0x2A37）
    void bleHeartRateBridge.getState().then((st) => {
      if (mounted) setBleState(st);
    });
    const unsubBleDevice = bleHeartRateBridge.subscribeDeviceFound((dev) => {
      setBleDevices((prev) => {
        const idx = prev.findIndex(
          (item) => item.address.toUpperCase() === dev.address.toUpperCase()
        );
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = {
            ...next[idx],
            ...dev,
            hasHrService: next[idx].hasHrService || dev.hasHrService,
          };
          return next.sort(
            (a, b) => Number(b.hasHrService) - Number(a.hasHrService) || b.rssi - a.rssi
          );
        }
        return [...prev, dev].sort(
          (a, b) => Number(b.hasHrService) - Number(a.hasHrService) || b.rssi - a.rssi
        );
      });
    });
    const unsubBleHr = bleHeartRateBridge.subscribeHeartRate((sample) => {
      setNativeHrSamples((prev) =>
        [...prev, { bpm: sample.bpm, ts: sample.ts }].slice(-60)
      );
    });
    const unsubBleConn = bleHeartRateBridge.subscribeConnectionState((ev) => {
      setBleState((prev) => ({
        ...prev,
        connected: ev.state === 'connected',
        connecting: ev.state === 'connecting',
        scanning: ev.state === 'connecting' ? false : prev.scanning,
        deviceName: ev.state === 'disconnected' ? '' : ev.deviceName || prev.deviceName,
        deviceAddress:
          ev.state === 'disconnected' ? '' : ev.deviceAddress || prev.deviceAddress,
        lastDeviceName:
          ev.state === 'connected' && ev.deviceName
            ? ev.deviceName
            : prev.lastDeviceName,
        lastDeviceAddress:
          ev.state === 'connected' && ev.deviceAddress
            ? ev.deviceAddress
            : prev.lastDeviceAddress,
      }));
      if (ev.error) {
        setBleError(ev.error);
        showToast(ev.error, 'error');
      } else if (ev.state === 'connected') {
        setBleError(null);
        showToast(`已直连手表心率广播：${ev.deviceName || 'BLE 心率设备'}`);
      }
    });

    return () => {
      mounted = false;
      unsub();
      unsubBleDevice();
      unsubBleHr();
      unsubBleConn();
    };
  }, [showToast]);

  // 拉取并轮询云端手表联动状态（配对码 + 实时心率回传）
  const refreshWatchLink = useCallback(async () => {
    if (!isSelfHostedAuthed) return;
    try {
      const snap = await getWatchLink();
      setWatchLink(snap);
    } catch {
      // 忽略静默轮询网络抖动
    }
  }, [isSelfHostedAuthed]);

  useEffect(() => {
    if (!isSelfHostedAuthed) return;
    void refreshWatchLink();
  }, [isSelfHostedAuthed, refreshWatchLink]);

  useEffect(() => {
    if (!isSelfHostedAuthed) return;
    const shouldFastPoll =
      timer.status === 'running' || watchPanelOpen || watchLink?.connected;
    const intervalMs = shouldFastPoll ? 2000 : 10000;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshWatchLink();
      }
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [
    isSelfHostedAuthed,
    refreshWatchLink,
    timer.status,
    watchLink?.connected,
    watchPanelOpen,
  ]);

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
      void refreshWatchLink();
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
  }, [
    alarmPrefs.enabled,
    alarmPrefs.keepAwakeEnabled,
    refreshWatchLink,
    timer.status,
  ]);

  // 运动计时期间尝试维持屏幕常亮 (Wake Lock API)
  useEffect(() => {
    if (
      timer.status === 'running' &&
      alarmPrefs.enabled &&
      alarmPrefs.keepAwakeEnabled
    ) {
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

  const pushTimerStateToWatch = useCallback(
    (nextTimer: StairTimerState) => {
      if (!watchSyncEnabled) return;
      void vivoWatchBridge.syncTimerToWatch(
        {
          status: nextTimer.status,
          mode: nextTimer.mode,
          accumulatedMs: nextTimer.accumulatedMs,
          startedAt: nextTimer.startedAt,
          goalSeconds,
          updatedAt: Date.now(),
        },
        isSelfHostedAuthed
      );
    },
    [goalSeconds, isSelfHostedAuthed, watchSyncEnabled]
  );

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
    pushTimerStateToWatch(nextState);
    // 计时结束时立即暂停背景电台，避免铃声/语音播报与电台串音
    workoutRadio.pause();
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
  }, [
    alarmPrefs,
    goalMinutes,
    goalSeconds,
    nowMs,
    pushTimerStateToWatch,
    showToast,
    timer,
  ]);

  // 组件卸载清理
  useEffect(() => {
    return () => {
      workoutAlarm.stopAlarm();
      workoutRadio.stop();
      void workoutAlarm.releaseWakeLock();
    };
  }, []);

  // 状态持久化，防止切后台或锁屏丢失计时
  useEffect(() => {
    savePersistedTimer(timer);
  }, [timer]);

  // 合并本地原生 RPC 与云端手表实时心率样本
  const activeHrSamples = useMemo(() => {
    if (nativeHrSamples.length > 0) return nativeHrSamples;
    return watchLink?.heartRate.samples ?? [];
  }, [nativeHrSamples, watchLink?.heartRate.samples]);

  const activeHrStats = useMemo(() => {
    if (nativeHrSamples.length > 0) {
      return computeHeartRateStats(nativeHrSamples);
    }
    return (
      watchLink?.heartRate ?? {
        latestBpm: null,
        avgBpm: null,
        maxBpm: null,
        minBpm: null,
      }
    );
  }, [nativeHrSamples, watchLink?.heartRate]);

  const watchIsConnected = Boolean(
    bleState.connected || nativeWatchStatus?.connected || watchLink?.connected
  );

  const hasFreshHr = useMemo(() => {
    if (activeHrStats.latestBpm == null) return false;
    const latestSample = activeHrSamples[activeHrSamples.length - 1];
    if (!latestSample) return Boolean(bleState.connected || watchLink?.connected);
    return (
      Date.now() - latestSample.ts <= 30000 ||
      Boolean(bleState.connected || watchLink?.connected)
    );
  }, [
    activeHrSamples,
    activeHrStats.latestBpm,
    bleState.connected,
    watchLink?.connected,
  ]);

  const liveHrZone = useMemo(() => {
    if (!hasFreshHr || activeHrStats.latestBpm == null) return null;
    return classifyHeartRateZone(activeHrStats.latestBpm);
  }, [activeHrStats.latestBpm, hasFreshHr]);

  // 双向心率锁定预警：低于 110 或高于 150 BPM 时震动 + 通知镜像至手表
  useEffect(() => {
    if (!hasFreshHr || activeHrStats.latestBpm == null) return;
    const result = shouldTriggerHrZoneAlert({
      bpm: activeHrStats.latestBpm,
      monitoringActive: timer.status === 'running' || hrGuardAlwaysOn,
      lastZone: hrAlertZoneRef.current,
      lastAlertMs: hrAlertLastMsRef.current,
      nowMs: Date.now(),
    });
    hrAlertZoneRef.current = result.nextZone;
    hrAlertLastMsRef.current = result.nextAlertMs;
    if (result.alert) {
      void bleHeartRateBridge.triggerHrZoneAlert(
        result.alert,
        activeHrStats.latestBpm
      );
      showToast(
        result.alert === 'high'
          ? `心率 ${activeHrStats.latestBpm} BPM，高于 150 请适当减速`
          : `心率 ${activeHrStats.latestBpm} BPM，低于 110 可适当加快`,
        'info'
      );
    }
  }, [activeHrStats.latestBpm, hasFreshHr, hrGuardAlwaysOn, showToast, timer.status]);

  const handleToggleBleScan = async () => {
    setBleError(null);
    if (bleState.scanning) {
      await bleHeartRateBridge.stopScan();
      setBleState((prev) => ({ ...prev, scanning: false }));
      return;
    }
    setBleDevices([]);
    try {
      await bleHeartRateBridge.startScan();
      setBleState((prev) => ({ ...prev, scanning: true }));
      window.setTimeout(() => {
        setBleState((prev) => ({ ...prev, scanning: false }));
      }, 15_500);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '启动蓝牙扫描失败';
      setBleError(msg);
      showToast(msg, 'error');
    }
  };

  const handleConnectBle = async (address: string, name?: string) => {
    setBleError(null);
    try {
      setBleState((prev) => ({ ...prev, connecting: true, scanning: false }));
      await bleHeartRateBridge.connect(address, name);
    } catch (err) {
      setBleState((prev) => ({ ...prev, connecting: false }));
      const msg = err instanceof Error ? err.message : '连接手表失败';
      setBleError(msg);
      showToast(msg, 'error');
    }
  };

  const handleDisconnectBle = async () => {
    await bleHeartRateBridge.disconnect();
    setNativeHrSamples([]);
    showToast('已断开蓝牙心率广播连接', 'info');
  };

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
    const starting = timer.status !== 'running';
    if (starting && alarmPrefs.enabled && alarmPrefs.soundEnabled) {
      // 同步在用户点击回调内解锁 iOS Safari / 鸿蒙浏览器音频通道
      workoutAlarm.primeMedia(alarmPrefs.soundType);
    }
    if (radioPrefs.autoLinkTimer) {
      if (starting) {
        // 同步在点击手势内启动电台，兼容移动端自动播放限制
        workoutRadio.play(activeRadioStation);
      } else {
        workoutRadio.pause();
      }
    }
    const nextTimer = starting ? startTimer(timer, t) : pauseTimer(timer, t);
    setTimer(nextTimer);
    pushTimerStateToWatch(nextTimer);
  };

  const handleReset = () => {
    stopAllReminderAlerts();
    if (radioPrefs.autoLinkTimer) {
      workoutRadio.pause();
    }
    const fresh = createInitialTimerState(timer.mode);
    setTimer(fresh);
    setNowMs(Date.now());
    pushTimerStateToWatch(fresh);
    void vivoWatchBridge.stopNativeTimerNotification();
    if (isSelfHostedAuthed) {
      void resetWatchHeartRate().then(() => refreshWatchLink());
    }
    setNativeHrSamples([]);
  };

  const handleSwitchMode = (mode: TimerMode) => {
    if (timer.status === 'running') {
      showToast('请先暂停计时再切换模式', 'info');
      return;
    }
    const nextTimer = { ...timer, mode };
    setTimer(nextTimer);
    pushTimerStateToWatch(nextTimer);
  };

  const handleSaveSession = async () => {
    stopAllReminderAlerts();
    if (radioPrefs.autoLinkTimer) {
      workoutRadio.pause();
    }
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
      avgHeartRate: activeHrStats.avgBpm ?? null,
      maxHeartRate: activeHrStats.maxBpm ?? null,
    });
    const fresh = createInitialTimerState(paused.mode);
    setTimer(fresh);
    setNowMs(t);
    pushTimerStateToWatch(fresh);
    void vivoWatchBridge.stopNativeTimerNotification();
    if (isSelfHostedAuthed) {
      void resetWatchHeartRate().then(() => refreshWatchLink());
    }
    setNativeHrSamples([]);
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

  const handleCopyPairCode = async () => {
    if (!watchLink?.pairCode) return;
    try {
      await navigator.clipboard.writeText(watchLink.pairCode);
      setCopiedPairCode(true);
      showToast(`已复制手表配对码：${watchLink.pairCode}`);
      window.setTimeout(() => setCopiedPairCode(false), 2000);
    } catch {
      showToast(`配对码为 ${watchLink.pairCode}，请在手表端直接输入`, 'info');
    }
  };

  const handleRegeneratePairCode = async () => {
    if (!isSelfHostedAuthed || regeneratingCode) return;
    setRegeneratingCode(true);
    try {
      const updated = await regenerateWatchPairCode();
      setWatchLink(updated);
      showToast('已生成新的 6 位手表配对码');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '刷新配对码失败', 'error');
    } finally {
      setRegeneratingCode(false);
    }
  };

  const handleTestReminder = () => {
    workoutRadio.duckTemporarily(3500);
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
    notifPermission === 'granted' && alarmPrefs.notificationEnabled
      ? '系统通知'
      : null,
  ].filter(Boolean);

  // 实时心率曲线 SVG 坐标
  const sparklinePath = useMemo(() => {
    const list = activeHrSamples.slice(-24);
    if (list.length < 2) return '';
    const minVal = 60;
    const maxVal = 190;
    const w = 220;
    const h = 44;
    return list
      .map((s, idx) => {
        const x = (idx / (list.length - 1)) * w;
        const clamped = Math.max(minVal, Math.min(maxVal, s.bpm));
        const y = h - ((clamped - minVal) / (maxVal - minVal)) * h;
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [activeHrSamples]);

  return (
    <div className="space-y-6">
      {/* 顶部标题与今日进度 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#2D2823]">
            爬楼梯锻炼
          </h1>
          <p className="mt-1 text-xs text-[#655E55]">
            每日目标 {goalMinutes} 分钟 · 支持多次分段累计完成、结束提醒与 vivo WATCH GT 2 双向联动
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
                  : 'text-[#655E55]'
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
                  : 'text-[#655E55]'
              }`}
            >
              正计时累计
            </button>
          </div>

          {/* 暖色调圆形计时表盘（320×640 短屏自适应缩小，保证「开始爬楼梯」完整可见） */}
          <div className="relative flex h-44 w-44 items-center justify-center sm:h-60 sm:w-60">
            <svg viewBox="0 0 240 240" className="h-full w-full -rotate-90">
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
              <span className="text-[11px] font-medium tracking-wider text-[#655E55]">
                {timer.mode === 'countdown'
                  ? `距离 ${goalMinutes} 分钟剩余`
                  : '本次已爬楼梯'}
              </span>
              <span className="mt-1 font-mono text-4xl font-bold tracking-tight tabular-nums text-[#2D2823] sm:text-5xl">
                {displayClock}
              </span>
              <span className="mt-1.5 rounded-full bg-[#F3EDE4] px-2.5 py-0.5 text-[11px] font-medium text-[#655E55] sm:mt-2 sm:px-3">
                {timer.status === 'running'
                  ? `进行中 · 约 ${estimateStairCalories(profile.currentWeightKg, elapsedSeconds)} kcal`
                  : elapsedSeconds > 0
                    ? `已暂停 · 已计 ${formatClock(elapsedSeconds)}`
                    : `今日进度 ${todayProgressPct}%`}
              </span>
            </div>
          </div>

          {/* 控制按钮组 */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3 sm:mt-6">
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
                  className="inline-flex items-center justify-center rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] p-3.5 text-[#655E55] transition hover:bg-[#F3EDE4] hover:text-[#2D2823]"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </>
            )}
          </div>

          {/* 核心要求：计时器正下方提示心率保持在 110 ~ 150 之间 + 手表实时心率遥测 */}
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

            {hasFreshHr && activeHrStats.latestBpm != null && liveHrZone ? (
              <div className="mt-3 rounded-2xl border border-[#E8E0D5] bg-white/95 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-bold text-[#C96852]">
                      {activeHrStats.latestBpm}
                    </span>
                    <span className="text-xs font-medium text-[#655E55]">
                      BPM（手表实时）
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {bleState.connected && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF4EE] px-2 py-0.5 text-[10px] font-medium text-[#3F5D41]">
                        <Bluetooth className="h-3 w-3" />
                        {bleState.deviceName || 'BLE 已直连'}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        liveHrZone.zone === 'optimal'
                          ? 'bg-[#5C7C5E]/15 text-[#3F5D41]'
                          : liveHrZone.zone === 'high'
                            ? 'bg-[#B85D43]/18 text-[#9E3520]'
                            : 'bg-[#C98A3E]/15 text-[#9F6824]'
                      }`}
                    >
                      {liveHrZone.label}
                    </span>
                  </div>
                </div>

                {sparklinePath && (
                  <div className="mt-2.5 overflow-hidden rounded-xl bg-[#F8F5F0] px-2 py-1.5">
                    <svg
                      viewBox="0 0 220 44"
                      className="h-11 w-full"
                      preserveAspectRatio="none"
                      aria-label="实时心率曲线"
                    >
                      {/* 110~150 BPM 目标区间背景带 */}
                      <rect
                        x="0"
                        y={(44 - ((TARGET_HR_MAX - 60) / 130) * 44).toFixed(1)}
                        width="220"
                        height={(((TARGET_HR_MAX - TARGET_HR_MIN) / 130) * 44).toFixed(1)}
                        fill="#5C7C5E"
                        opacity="0.14"
                      />
                      <path
                        d={sparklinePath}
                        fill="none"
                        stroke="#C96852"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                )}

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#655E55]">
                  <span>{liveHrZone.hint}</span>
                  <span>
                    平均 {activeHrStats.avgBpm ?? activeHrStats.latestBpm} · 最高{' '}
                    {activeHrStats.maxBpm ?? activeHrStats.latestBpm} BPM
                  </span>
                </div>
              </div>
            ) : (
              <div className="mt-2 space-y-2.5">
                <p className="text-center text-xs text-[#8D5B50]">
                  保持微喘但仍能说出完整短句的匀速节奏，兼顾高效燃脂与心肺安全；上楼全脚掌踩实，下楼可乘电梯减轻膝盖压力。
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                  {bleState.supported && bleState.lastDeviceAddress && (
                    <button
                      type="button"
                      disabled={bleState.connecting}
                      onClick={() =>
                        void handleConnectBle(
                          bleState.lastDeviceAddress,
                          bleState.lastDeviceName
                        )
                      }
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#5C7C5E]/35 bg-white px-3.5 py-1.5 text-xs font-medium text-[#3F5D41] shadow-2xs hover:bg-[#EEF4EE] disabled:opacity-60"
                    >
                      <Bluetooth className="h-3.5 w-3.5" />
                      重连 {bleState.lastDeviceName || '上次手表'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!bleState.supported || bleState.connecting}
                    onClick={() => void handleToggleBleScan()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#5C7C5E] px-4 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#4E6B50] disabled:opacity-55"
                  >
                    {bleState.scanning || bleState.connecting ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Bluetooth className="h-3.5 w-3.5" />
                    )}
                    {bleState.connecting
                      ? '连接中...'
                      : bleState.scanning
                        ? '停止搜索'
                        : bleState.supported
                          ? '蓝牙连接手表心率'
                          : '蓝牙直连（请用安卓 APK）'}
                  </button>
                </div>

                {bleError && (
                  <div className="rounded-xl border border-[#B85D43]/25 bg-white px-3 py-2 text-center text-[11px] text-[#98422B]">
                    {bleError}
                  </div>
                )}

                {bleDevices.length > 0 && !bleState.connected && (
                  <div className="space-y-1.5 pt-1 text-left">
                    {bleDevices.map((dev) => (
                      <div
                        key={dev.address}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#D4DFD4] bg-white px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate font-medium text-[#2D2823]">
                              {dev.name}
                            </span>
                            {dev.hasHrService && (
                              <span className="rounded-full bg-[#EEF4EE] px-2 py-0.5 text-[10px] font-semibold text-[#3F5D41]">
                                心率广播
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-[#655E55]">
                            {dev.address} · 信号 {dev.rssi} dBm
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={bleState.connecting}
                          onClick={() => void handleConnectBle(dev.address, dev.name)}
                          className="shrink-0 rounded-lg bg-[#5C7C5E] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#4E6B50] disabled:opacity-55"
                        >
                          连接
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 免费音乐电台播放器（Radio Browser · 计时/锁屏/手表联动） */}
          <WorkoutMusicCard
            prefs={radioPrefs}
            onChangePrefs={setRadioPrefs}
            snapshot={radioSnapshot}
            stations={allRadioStations}
            activeStation={activeRadioStation}
            onPlayStation={handleSelectAndPlayStation}
            onTogglePlay={handleToggleRadioPlay}
            onPrevStation={() => handleSwitchAdjacentStation(-1)}
            onNextStation={() => handleSwitchAdjacentStation(1)}
            onSelectDiscoveredStation={(st) =>
              setRadioPrefs((prev) => ({
                ...prev,
                savedStations: mergeStationCatalog(prev.savedStations, [st]),
              }))
            }
            canQueryServer={backendProvider === 'selfhosted'}
          />

          {/* vivo WATCH GT 2 手表联动卡片（紧跟心率区，方便手机首屏操作） */}
          <div className="mt-4 w-full rounded-2xl border border-[#E8E0D5] bg-white p-3.5 sm:p-4">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Watch className="h-4 w-4 shrink-0 text-[#5C7C5E]" />
                  <span className="text-sm font-semibold text-[#2D2823]">
                    vivo WATCH GT 2 双向联动
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                      watchIsConnected
                        ? 'bg-[#5C7C5E]/15 text-[#3F5D41]'
                        : 'bg-[#F3EDE4] text-[#655E55]'
                    }`}
                  >
                    <Activity className="h-3 w-3" />
                    {bleState.connected
                      ? `BLE 已直连 · ${bleState.deviceName || '心率广播'}`
                      : nativeWatchStatus?.connected && nativeWatchStatus.sdkLinked
                        ? '已连接 · 蓝牙原生 RPC'
                        : watchLink?.connected
                          ? '已连接 · 实时双向同步中'
                          : '等待手表连接'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#655E55]">
                  {bleState.connected
                    ? '已直连手表心率广播，实时心率超出 110~150 BPM 自动震动提醒并镜像至手表'
                    : '推荐先在手表开启「心率广播」开关，点击上方或下方按钮即可蓝牙直连（免装手表端 App）'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setWatchPanelOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-1.5 text-xs font-medium text-[#2D2823] hover:bg-[#F3EDE4]"
                >
                  手表配对与设置
                  {watchPanelOpen ? (
                    <ChevronUp className="h-3.5 w-3.5 text-[#655E55]" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-[#655E55]" />
                  )}
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={watchSyncEnabled}
                  onClick={() => setWatchSyncEnabled((v) => !v)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    watchSyncEnabled
                      ? 'bg-[#5C7C5E] text-white'
                      : 'border border-[#E8E0D5] bg-[#F8F5F0] text-[#655E55]'
                  }`}
                >
                  {watchSyncEnabled ? '联动开启' : '已关闭'}
                </button>
              </div>
            </div>

            {/* 蓝牙心率广播直连控制栏（免装手表 .rpk） */}
            <div className="mt-3 rounded-2xl border border-[#5C7C5E]/25 bg-[#F4F8F4] p-3.5 text-xs">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <Bluetooth className="h-4 w-4 shrink-0 text-[#5C7C5E]" />
                  <div>
                    <div className="font-semibold text-[#2D2823]">
                      蓝牙心率广播直连（推荐 · 免装手表 App）
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#516652]">
                      {bleState.supported
                        ? '先在手表打开「心率广播」开关，再点右侧按钮搜索并连接'
                        : '请在安卓 APK 中使用蓝牙直连；网页端可继续用下方 6 位配对码联动'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {bleState.connected ? (
                    <button
                      type="button"
                      onClick={() => void handleDisconnectBle()}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#C96852]/35 bg-white px-3 py-1.5 text-xs font-medium text-[#9E4532] hover:bg-[#FDF2EE]"
                    >
                      断开连接
                    </button>
                  ) : (
                    <>
                      {bleState.supported && bleState.lastDeviceAddress && (
                        <button
                          type="button"
                          disabled={bleState.connecting}
                          onClick={() =>
                            void handleConnectBle(
                              bleState.lastDeviceAddress,
                              bleState.lastDeviceName
                            )
                          }
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#5C7C5E]/35 bg-white px-3 py-1.5 text-xs font-medium text-[#3F5D41] hover:bg-[#EEF4EE] disabled:opacity-60"
                        >
                          重连 {bleState.lastDeviceName || '上次手表'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!bleState.supported || bleState.connecting}
                        onClick={() => void handleToggleBleScan()}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#5C7C5E] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#4E6B50] disabled:opacity-55"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${bleState.scanning || bleState.connecting ? 'animate-spin' : ''}`}
                        />
                        {bleState.connecting
                          ? '连接中...'
                          : bleState.scanning
                            ? '停止搜索'
                            : '搜索手表心率广播'}
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#D4DFD4] pt-2.5">
                <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-medium text-[#365338]">
                  <input
                    type="checkbox"
                    checked={hrGuardAlwaysOn}
                    onChange={(e) => {
                      setHrGuardAlwaysOn(e.target.checked);
                      hrAlertLastMsRef.current = 0;
                    }}
                    className="h-4 w-4 rounded accent-[#5C7C5E]"
                  />
                  常开 110~150 震动预警（不点开始计时也会在超范围时震动提醒）
                </label>
                <span className="text-[11px] text-[#516652]">
                  低于 110 单震 · 高于 150 双震
                </span>
              </div>
            </div>

            {watchPanelOpen && (
              <div className="mt-3.5 space-y-3 border-t border-[#E8E0D5] pt-3.5 text-xs">
                {/* 6 位配对码区 */}
                {isSelfHostedAuthed && watchLink ? (
                  <div className="flex flex-col gap-3 rounded-2xl border border-[#5C7C5E]/25 bg-[#F4F8F4] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="text-[11px] font-medium text-[#516652]">
                        BlueOS 手表 6 位配对码（在 vivo WATCH GT 2「轻步健身」内输入）
                      </div>
                      <div className="mt-1 font-mono text-2xl font-bold tracking-[0.22em] text-[#2D2823]">
                        {watchLink.pairCode.slice(0, 3)} {watchLink.pairCode.slice(3)}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyPairCode()}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#D4DFD4] bg-white px-3 py-1.5 text-xs font-medium text-[#2D2823] hover:border-[#5C7C5E]"
                      >
                        {copiedPairCode ? (
                          <Check className="h-3.5 w-3.5 text-[#5C7C5E]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 text-[#5C7C5E]" />
                        )}
                        {copiedPairCode ? '已复制' : '复制配对码'}
                      </button>

                      <button
                        type="button"
                        disabled={regeneratingCode}
                        onClick={() => void handleRegeneratePairCode()}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#D4DFD4] bg-white px-3 py-1.5 text-xs font-medium text-[#655E55] hover:text-[#2D2823] disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${regeneratingCode ? 'animate-spin' : ''}`}
                        />
                        刷新配对码
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#C98A3E]/30 bg-[#FFFBF5] px-3 py-2.5 text-[11px] text-[#7D531E]">
                    提示：请用阿里云端账号登录即可生成专属 6 位手表配对码，手表与手机即可通过实时通道双向同步。
                  </div>
                )}

                {/* 双通道架构说明 */}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="rounded-xl bg-[#F8F5F0] p-3">
                    <div className="font-semibold text-[#2D2823]">
                      1. 手表端 · BlueOS 3.0 伴侣 (`watch-blueos/`)
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#655E55]">
                      已适配 vivo WATCH GT 2（432×514）。用「蓝河 Studio」导入项目并安装到手表的手表，输入上方 6 位配对码后即可实时接收手机倒计时并通过光学传感器回传心率。
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#F8F5F0] p-3">
                    <div className="font-semibold text-[#2D2823]">
                      2. 手机端 · vivo 原生 APK (`android/`)
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#655E55]">
                      已内置 `VivoWatchPlugin` 原生插件（状态：
                      {nativeWatchStatus?.available
                        ? nativeWatchStatus.sdkLinked
                          ? '蓝牙 RPC 已激活'
                          : '安卓通知桥接已就绪，放入 device-rpc.aar 即启用蓝牙 RPC'
                        : '当前为网页端，可用云端通道直接联动'}
                      ）。
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 计时结束提醒控制栏（适配 Mac / Windows / 安卓 / 苹果 / 鸿蒙） */}
          <div className="mt-3.5 w-full rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0]/85 p-3.5 sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {alarmPrefs.enabled ? (
                    <BellRing className="h-4 w-4 shrink-0 text-[#5C7C5E]" />
                  ) : (
                    <BellOff className="h-4 w-4 shrink-0 text-[#655E55]" />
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
                <p className="mt-1 text-xs text-[#655E55]">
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
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#655E55]" />
                  提醒设置
                  {showReminderSettings ? (
                    <ChevronUp className="h-3.5 w-3.5 text-[#655E55]" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-[#655E55]" />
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
                      : 'border border-[#E8E0D5] bg-white text-[#655E55]'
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
                              : 'border border-[#E8E0D5] bg-white text-[#655E55] hover:text-[#2D2823]'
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
                        <span className="ml-1 text-[10px] font-normal text-[#655E55]">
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
                        <span className="ml-1 text-[10px] font-normal text-[#655E55]">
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
                        <span className="ml-1 text-[10px] font-normal text-[#655E55]">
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
                      <span className="text-[10px] text-[#655E55]">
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
            <p className="text-xs text-[#655E55]">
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
            <span className="text-xs text-[#655E55]">补录今日爬楼梯时长：</span>
            <input
              type="number"
              min="1"
              max="300"
              value={manualMinutes}
              onChange={(e) => setManualMinutes(e.target.value)}
              className="w-20 rounded-xl border border-[#E8E0D5] bg-white px-2.5 py-1.5 text-sm font-semibold outline-none focus:border-[#5C7C5E]"
            />
            <span className="text-xs text-[#655E55]">分钟</span>
            <button
              type="submit"
              className="ml-auto rounded-xl bg-[#5C7C5E] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#4E6B50]"
            >
              确认补录
            </button>
          </form>
        )}

        {workoutLogs.length === 0 ? (
          <div className="rounded-2xl bg-[#F8F5F0] py-8 text-center text-xs text-[#655E55]">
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
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-[#2D2823]">
                        爬楼梯 {Math.round((log.durationSeconds / 60) * 10) / 10} 分钟
                      </span>
                      {log.avgHeartRate != null && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF2EE] px-2 py-0.5 text-[10px] font-semibold text-[#C96852]">
                          <HeartPulse className="h-3 w-3" />
                          均 {log.avgHeartRate}
                          {log.maxHeartRate != null ? ` / 最高 ${log.maxHeartRate}` : ''}{' '}
                          BPM
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#655E55]">
                      {formatDisplayDate(log.logDate)} · 估算消耗{' '}
                      {Math.round(log.estimatedKcal)} kcal
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteWorkoutLog(log.id)}
                  aria-label="删除锻炼记录"
                  className="rounded-xl p-1.5 text-[#655E55] hover:bg-white hover:text-[#B85D43]"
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
                  className={`h-8 w-8 ${alarmRinging ? 'motion-safe:animate-bounce' : ''}`}
                />
              </div>

              <h2 className="mt-4 text-xl font-bold text-[#2D2823]">
                🎉 爬楼梯 {goalMinutes} 分钟计时结束！
              </h2>
              <p className="mt-1.5 text-sm text-[#655E55]">
                本次已计{' '}
                <span className="font-semibold text-[#2D2823]">
                  {formatClock(elapsedSeconds)}
                </span>
                ，估算消耗{' '}
                <span className="font-semibold text-[#C98A3E]">
                  {estimateStairCalories(profile.currentWeightKg, elapsedSeconds)} kcal
                </span>
                {activeHrStats.avgBpm != null && (
                  <>
                    {' '}
                    · 手表均心率{' '}
                    <span className="font-semibold text-[#C96852]">
                      {activeHrStats.avgBpm} BPM
                    </span>
                  </>
                )}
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
                  className="inline-flex w-full items-center justify-center rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] px-5 py-3 text-xs font-medium text-[#655E55] transition hover:bg-[#F3EDE4] hover:text-[#2D2823]"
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
