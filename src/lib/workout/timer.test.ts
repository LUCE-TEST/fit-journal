import { describe, expect, it } from 'vitest';
import {
  createInitialTimerState,
  evaluateTimerGoalCompletion,
  startTimer,
} from './timer';

describe('evaluateTimerGoalCompletion', () => {
  it('does not trigger before goalSeconds is reached', () => {
    const t0 = 1_700_000_000_000;
    const running = startTimer(createInitialTimerState('countdown'), t0);

    const res = evaluateTimerGoalCompletion(running, 1800, t0 + 1799 * 1000);
    expect(res.justCompleted).toBe(false);
    expect(res.nextState.status).toBe('running');
    expect(res.nextState.alarmTriggered).toBe(false);
  });

  it('triggers once when countdown reaches goalSeconds, pauses cleanly, and avoids double-firing', () => {
    const t0 = 1_700_000_000_000;
    const running = startTimer(createInitialTimerState('countdown'), t0);

    const first = evaluateTimerGoalCompletion(running, 1800, t0 + 1800 * 1000);
    expect(first.justCompleted).toBe(true);
    expect(first.nextState.status).toBe('paused');
    expect(first.nextState.accumulatedMs).toBe(1800 * 1000);
    expect(first.nextState.alarmTriggered).toBe(true);

    const second = evaluateTimerGoalCompletion(first.nextState, 1800, t0 + 1805 * 1000);
    expect(second.justCompleted).toBe(false);
  });

  it('handles background catch-up and fires once immediately when resumed past goal', () => {
    const t0 = 1_700_000_000_000;
    const running = startTimer(createInitialTimerState('countdown'), t0);

    const res = evaluateTimerGoalCompletion(running, 1800, t0 + 2100 * 1000);
    expect(res.justCompleted).toBe(true);
    expect(res.nextState.status).toBe('paused');
    expect(res.nextState.accumulatedMs).toBe(1800 * 1000);
  });

  it('triggers once in stopwatch mode while keeping the timer running', () => {
    const t0 = 1_700_000_000_000;
    const running = startTimer(createInitialTimerState('stopwatch'), t0);

    const first = evaluateTimerGoalCompletion(running, 1800, t0 + 1801 * 1000);
    expect(first.justCompleted).toBe(true);
    expect(first.nextState.status).toBe('running');
    expect(first.nextState.alarmTriggered).toBe(true);

    const second = evaluateTimerGoalCompletion(first.nextState, 1800, t0 + 1900 * 1000);
    expect(second.justCompleted).toBe(false);
  });
});
