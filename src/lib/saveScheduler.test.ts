import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSaveScheduler } from './saveScheduler';

describe('createSaveScheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const setup = () => {
    const save = vi.fn<(value: number) => void>();
    return { save, scheduler: createSaveScheduler<number>({ save, intervalMs: 2000 }) };
  };

  it('saves the first change at once', () => {
    const { save, scheduler } = setup();
    scheduler.schedule(1, false);
    expect(save).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('holds later changes until the interval ends, then saves only the latest', () => {
    const { save, scheduler } = setup();
    scheduler.schedule(1, false);
    for (let value = 2; value <= 50; value += 1) {
      vi.advanceTimersByTime(20);
      scheduler.schedule(value, false);
    }
    expect(save).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2000);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith(50);
  });

  it('saves an urgent change at once and drops the pending save', () => {
    const { save, scheduler } = setup();
    scheduler.schedule(1, false);
    scheduler.schedule(2, false);
    scheduler.schedule(3, true);
    expect(save).toHaveBeenLastCalledWith(3);
    vi.advanceTimersByTime(5000);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('saves a change that arrives after a full quiet interval at once', () => {
    const { save, scheduler } = setup();
    scheduler.schedule(1, false);
    vi.advanceTimersByTime(2500);
    scheduler.schedule(2, false);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('cancel drops the pending save', () => {
    const { save, scheduler } = setup();
    scheduler.schedule(1, false);
    scheduler.schedule(2, false);
    scheduler.cancel();
    vi.advanceTimersByTime(5000);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
