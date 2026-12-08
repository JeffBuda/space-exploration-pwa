import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MinigameLog } from '@/engine/minigames/minigame.types';
import { replay } from '@/engine/minigames/replay';
import { SIGNAL_JAMMER_SIM as sim } from '@/engine/minigames/signalJammer.sim';
import type { JammerConfig } from '@/engine/minigames/signalJammer.types';
import { createFakeFrames } from '@/test/fakeFrames';
import { useMinigameRunner } from './useMinigameRunner';

const config: JammerConfig = { wave: { frequencyTenths: 30, periodMs: 500 } };
/** Slightly over one 60 Hz step, so float rounding never costs a step. */
const FRAME_MS = 17;

function setup() {
  const frames = createFakeFrames();
  const onFinish = vi.fn<(log: MinigameLog) => void>();
  const view = renderHook(() => useMinigameRunner({ sim, config, onFinish, frames }));
  /** Delivers `count` evenly spaced 60 Hz frames, the first one only starting the clock. */
  const play = (count: number, from = 0) =>
    act(() => {
      for (let i = 0; i <= count; i += 1) frames.emit(from + i * FRAME_MS);
    });
  return { ...view, onFinish, play, frames };
}

describe('useMinigameRunner', () => {
  it('runs one sim step per fixed step and refreshes the HUD about every six', () => {
    const { result, play } = setup();
    const seen: number[] = [];
    result.current.onStep((state) => seen.push(state.step));
    play(12);
    expect(seen).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(result.current.state.step).toBe(12);
  });

  it('finishes once, with the logged inputs, when the signal is jammed', () => {
    const { result, play, onFinish } = setup();
    play(3);
    act(() => {
      result.current.input([30, 500]);
    });
    play(10, 3 * FRAME_MS);
    expect(onFinish).toHaveBeenCalledTimes(1);
    const log = onFinish.mock.calls[0][0];
    expect(log).toEqual({ steps: 4, events: [{ step: 3, input: [30, 500] }] });
    expect(replay(sim, config, log).won).toBe(true);
    expect(result.current.state.mode).toBe('JAMMED');
  });

  it('clamps a stalled frame: a long gap runs a few steps, not the whole window', () => {
    const { result, frames } = setup();
    act(() => {
      frames.emit(0);
      frames.emit(60_000);
    });
    expect(result.current.state.step).toBe(6);
  });

  it('stops listening after unsubscribe and unmount', () => {
    const { result, play, unmount } = setup();
    const listener = vi.fn();
    const off = result.current.onStep(listener);
    play(2);
    off();
    play(2, 2 * FRAME_MS);
    expect(listener).toHaveBeenCalledTimes(2);
    unmount();
  });
});
