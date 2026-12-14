export type TimerMode = 'countdown' | 'stopwatch';
export type TimerStatus = 'idle' | 'running' | 'paused';

export interface StairTimerState {
  mode: TimerMode;
  status: TimerStatus;
  accumulatedMs: number;
  startedAt: number | null;
  sessionStartIso: string | null;
  alarmTriggered: boolean;
}

export const STAIR_TIMER_STORAGE_KEY = 'fitjournal_stair_timer_v1';
export const DAILY_STAIR_GOAL_SECONDS = 30 * 60;

export function createInitialTimerState(mode: TimerMode = 'countdown'): StairTimerState {
  return {
    mode,
    status: 'idle',
    accumulatedMs: 0,
    startedAt: null,
    sessionStartIso: null,
    alarmTriggered: false,
  };
}

export function startTimer(state: StairTimerState, now: number = Date.now()): StairTimerState {
  if (state.status === 'running') return state;
  return {
    ...state,
    status: 'running',
    startedAt: now,
    sessionStartIso: state.sessionStartIso ?? new Date(now).toISOString(),
  };
}

export function pauseTimer(state: StairTimerState, now: number = Date.now()): StairTimerState {
  if (state.status !== 'running' || state.startedAt === null) return state;
  return {
    ...state,
    status: 'paused',
    accumulatedMs: state.accumulatedMs + Math.max(0, now - state.startedAt),
    startedAt: null,
  };
}

export function getElapsedSeconds(state: StairTimerState, now: number = Date.now()): number {
  const liveMs =
    state.status === 'running' && state.startedAt !== null ? Math.max(0, now - state.startedAt) : 0;
  return Math.floor((state.accumulatedMs + liveMs) / 1000);
}

export function getRemainingSeconds(
  state: StairTimerState,
  targetSeconds: number = DAILY_STAIR_GOAL_SECONDS,
  now: number = Date.now()
): number {
  const elapsed = getElapsedSeconds(state, now);
  return Math.max(0, targetSeconds - elapsed);
}

/**
 * 判断运行中的计时器是否首次到达每日目标时长（例如 30 分钟）：
 * - 倒计时模式：自动暂停并锁定为目标时长，标记 alarmTriggered = true 触发结束提醒
 * - 正计时模式：继续累计计时，同时标记 alarmTriggered = true 仅提醒一次
 */
export function evaluateTimerGoalCompletion(
  state: StairTimerState,
  goalSeconds: number,
  now: number = Date.now()
): { nextState: StairTimerState; justCompleted: boolean } {
  if (state.status !== 'running' || state.alarmTriggered || goalSeconds <= 0) {
    return { nextState: state, justCompleted: false };
  }

  const elapsed = getElapsedSeconds(state, now);
  if (elapsed < goalSeconds) {
    return { nextState: state, justCompleted: false };
  }

  if (state.mode === 'countdown') {
    return {
      justCompleted: true,
      nextState: {
        ...state,
        status: 'paused',
        accumulatedMs: goalSeconds * 1000,
        startedAt: null,
        alarmTriggered: true,
      },
    };
  }

  return {
    justCompleted: true,
    nextState: {
      ...state,
      alarmTriggered: true,
    },
  };
}

/**
 * 爬楼梯中等有氧强度（心率 110~150 BPM）约 8.0 METs
 */
export function estimateStairCalories(weightKg: number, durationSeconds: number): number {
  const hours = Math.max(0, durationSeconds) / 3600;
  return Math.round(8.0 * weightKg * hours);
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function loadPersistedTimer(): StairTimerState {
  try {
    const raw = localStorage.getItem(STAIR_TIMER_STORAGE_KEY);
    if (!raw) return createInitialTimerState();
    const parsed = JSON.parse(raw) as Partial<StairTimerState>;
    if (!parsed || typeof parsed.accumulatedMs !== 'number') {
      return createInitialTimerState();
    }
    return {
      mode: parsed.mode === 'stopwatch' ? 'stopwatch' : 'countdown',
      status:
        parsed.status === 'running' || parsed.status === 'paused' ? parsed.status : 'idle',
      accumulatedMs: parsed.accumulatedMs,
      startedAt: typeof parsed.startedAt === 'number' ? parsed.startedAt : null,
      sessionStartIso:
        typeof parsed.sessionStartIso === 'string' ? parsed.sessionStartIso : null,
      alarmTriggered: Boolean(parsed.alarmTriggered),
    };
  } catch {
    return createInitialTimerState();
  }
}

export function savePersistedTimer(state: StairTimerState): void {
  try {
    localStorage.setItem(STAIR_TIMER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 忽略本地存储写入限制
  }
}
