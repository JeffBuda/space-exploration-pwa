import { describe, expect, it, vi } from 'vitest';
import { createTapRhythm, NO_TAP_RHYTHM, type RhythmTimers } from './tapRhythm';

const SETTLE = 800;

interface ManualTimer {
  readonly dueMs: number;
  readonly run: () => void;
}

/** A clock the test moves by hand; the store gets its timers through the injected adapter. */
function manualTimers() {
  let nowMs = 0;
  let pending: readonly ManualTimer[] = [];
  const timers: RhythmTimers<ManualTimer> = {
    setTimeout: (run, ms) => {
      const timer = { dueMs: nowMs + ms, run };
      pending = [...pending, timer];
      return timer;
    },
    clearTimeout: (handle) => {
      pending = pending.filter((timer) => timer !== handle);
    },
  };
  const advance = (ms: number): void => {
    nowMs += ms;
    const due = pending.filter((timer) => timer.dueMs <= nowMs);
    pending = pending.filter((timer) => timer.dueMs > nowMs);
    due.forEach((timer) => {
      timer.run();
    });
  };
  return { timers, advance };
}

describe('createTapRhythm', () => {
  it('remembers the moment of the last clicker tap', () => {
    const rhythm = createTapRhythm(SETTLE, manualTimers().timers);
    expect(rhythm.lastClickerTapMs()).toBeNull();
    rhythm.recordClickerTap(1000);
    rhythm.recordClickerTap(1250);
    expect(rhythm.lastClickerTapMs()).toBe(1250);
  });

  it('settles from a tap until the window passes with no further tap', () => {
    const clock = manualTimers();
    const rhythm = createTapRhythm(SETTLE, clock.timers);
    expect(rhythm.isSettling()).toBe(false);
    rhythm.recordClickerTap(0);
    expect(rhythm.isSettling()).toBe(true);
    clock.advance(SETTLE);
    expect(rhythm.isSettling()).toBe(false);
  });

  it('restarts the window on each new tap', () => {
    const clock = manualTimers();
    const rhythm = createTapRhythm(SETTLE, clock.timers);
    rhythm.recordClickerTap(0);
    clock.advance(500);
    rhythm.recordClickerTap(500);
    clock.advance(500);
    expect(rhythm.isSettling()).toBe(true);
    clock.advance(300);
    expect(rhythm.isSettling()).toBe(false);
  });

  it('notifies subscribers on each tap and when the window ends, until unsubscribed', () => {
    const clock = manualTimers();
    const rhythm = createTapRhythm(SETTLE, clock.timers);
    const listener = vi.fn();
    const unsubscribe = rhythm.subscribe(listener);
    rhythm.recordClickerTap(0);
    expect(listener).toHaveBeenCalledTimes(1);
    clock.advance(SETTLE);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    rhythm.recordClickerTap(SETTLE);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe('NO_TAP_RHYTHM', () => {
  it('ignores taps so a gate outside the app shell never closes', () => {
    NO_TAP_RHYTHM.recordClickerTap(1000);
    expect(NO_TAP_RHYTHM.lastClickerTapMs()).toBeNull();
    expect(NO_TAP_RHYTHM.isSettling()).toBe(false);
    expect(typeof NO_TAP_RHYTHM.subscribe(() => undefined)).toBe('function');
  });
});
