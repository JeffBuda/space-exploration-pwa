import { useCallback, useEffect, useRef, useState } from 'react';
import { MINIGAME } from '@/engine/constants';
import type { MinigameLog } from '@/engine/minigames/minigame.types';
import type { MinigameSim, SimState } from '@/engine/minigames/minigame.sim.types';
import { inputRun, runLog, startRun, stepRun, type MinigameRun } from '@/engine/minigames/run';
import { advanceFixedSteps, type FixedStepClock } from '@/lib/fixedStepLoop';
import { browserFrameSource, type FrameSource } from '@/lib/frameSource';

const CLOCK: FixedStepClock = {
  stepMs: 1000 / MINIGAME.STEPS_PER_SECOND,
  maxFrameMs: 100,
};

/** The HUD re-renders every this many sim steps (10 Hz); painters get every step. */
const HUD_STEPS = 6;

export interface MinigameRunner<S extends SimState> {
  /** The sim state as of the last HUD update (≈10 Hz, plus every mode change). */
  readonly state: S;
  /** Logs `input` for the step about to run. */
  readonly input: (input: readonly number[]) => void;
  /** Calls `listener(state)` after every sim step; returns the unsubscribe. */
  readonly onStep: (listener: (state: S) => void) => () => void;
}

export interface MinigameRunnerOptions<C, S extends SimState, I> {
  readonly sim: MinigameSim<C, S, I>;
  readonly config: C;
  /** Called once per run, with the input log, when the sim reaches a terminal mode. */
  readonly onFinish: (log: MinigameLog) => void;
  readonly frames?: FrameSource;
  /** A new value starts a fresh run, so a caller need not remount the hook for attempt two. */
  readonly runKey?: string | number;
}

/**
 * Plays a minigame sim at a fixed step in the UI and logs its inputs. It decides nothing:
 * the reducer replays the submitted log and is the only judge. A slow device gets slower
 * sim time, never a different verdict.
 */
export function useMinigameRunner<C, S extends SimState, I>(
  options: MinigameRunnerOptions<C, S, I>
): MinigameRunner<S> {
  const { sim, config, onFinish, frames = browserFrameSource, runKey } = options;
  const [initial] = useState(() => startRun(sim, config));
  const runRef = useRef<MinigameRun<S>>(initial);
  const listeners = useRef(new Set<(state: S) => void>());
  const [state, setState] = useState<S>(initial.state);
  const finishRef = useRef(onFinish);
  const finishedRef = useRef(false);
  const [seenKey, setSeenKey] = useState(runKey);
  useEffect(() => {
    finishRef.current = onFinish;
  }, [onFinish]);

  if (seenKey !== runKey) {
    setSeenKey(runKey);
    setState(startRun(sim, config).state);
  }
  const startedKeyRef = useRef(runKey);
  useEffect(() => {
    if (startedKeyRef.current === runKey) return;
    startedKeyRef.current = runKey;
    runRef.current = startRun(sim, config);
    finishedRef.current = false;
  }, [runKey, sim, config]);

  useEffect(() => {
    let carryMs = 0;
    let lastMs: number | null = null;
    const stop = frames.subscribe((nowMs) => {
      const frame = advanceFixedSteps(CLOCK, carryMs, lastMs === null ? 0 : nowMs - lastMs);
      lastMs = nowMs;
      carryMs = frame.carryMs;
      for (let i = 0; i < frame.steps && !finishedRef.current; i += 1) {
        runRef.current = stepRun(sim, config, runRef.current);
        const current = runRef.current.state;
        listeners.current.forEach((listener) => {
          listener(current);
        });
        finishedRef.current = sim.isTerminal(current);
        if (finishedRef.current || current.step % HUD_STEPS === 0) setState(current);
        if (finishedRef.current) finishRef.current(runLog(runRef.current));
      }
    });
    return stop;
  }, [sim, config, frames]);

  const input = useCallback(
    (raw: readonly number[]) => {
      runRef.current = inputRun(runRef.current, raw, sim.inputBudget);
    },
    [sim]
  );
  const onStep = useCallback((listener: (next: S) => void) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);
  return { state, input, onStep };
}
