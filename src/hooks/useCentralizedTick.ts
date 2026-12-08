/**
 * Centralized tick loop hook.
 *
 * Dispatches `TICK` into the game reducer on the interval the engine asks for
 * (`tickCadenceMs`). All foreground time progression (transit, mining, scanning,
 * energy regen, ambush countdown) flows through this one loop. The delta is the
 * measured time since the last tick, so a late timer still advances the game
 * correctly. Supports a speed multiplier for testing/fast-forwarding.
 */
import { useEffect, useRef } from 'react';
import type { GameState, GameAction } from '@/engine/gameStateMachine';
import { OFFLINE_WELCOME_BACK_THRESHOLD_MS } from '@/engine/offlineProgression';
import { tickCadenceMs } from '@/engine/tickCadence';

export interface UseCentralizedTickOptions {
  /** Current game state (the engine reads it to pick the tick interval). */
  state: GameState;
  /** Dispatch function for the game reducer. */
  dispatch: (action: GameAction) => void;
  /** Tick speed multiplier (1x = real-time, higher = fast-forward). */
  speedMultiplier: number;
}

/**
 * Where to measure the next delta from after the page returns. A short hidden gap
 * becomes one tick. A gap beyond the welcome-back threshold is left to offline
 * progression, which the visibility handler runs, so it is not counted twice.
 */
export function resumeBaselineMs(lastTickAtMs: number, nowMs: number): number {
  return nowMs - lastTickAtMs > OFFLINE_WELCOME_BACK_THRESHOLD_MS ? nowMs : lastTickAtMs;
}

/**
 * Custom hook that runs the centralized tick loop.
 * Only one instance should exist (in App.tsx).
 */
export function useCentralizedTick({
  state,
  dispatch,
  speedMultiplier,
}: UseCentralizedTickOptions): void {
  const cadenceMs = tickCadenceMs(state);
  const lastTickAtRef = useRef<number | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = (): void => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };
    const start = (delayMs: number): void => {
      stop();
      timer = setTimeout(fire, delayMs);
    };
    function fire(): void {
      const nowMs = performance.now();
      const deltaMs = (nowMs - (lastTickAtRef.current ?? nowMs)) * speedMultiplier;
      lastTickAtRef.current = nowMs;
      if (deltaMs > 0) {
        dispatch({ type: 'TICK', payload: { deltaMs, deltaSeconds: deltaMs / 1000 } });
      }
      start(cadenceMs);
    }
    const handleVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') {
        stop();
        return;
      }
      const nowMs = performance.now();
      lastTickAtRef.current = resumeBaselineMs(lastTickAtRef.current ?? nowMs, nowMs);
      start(0);
    };

    lastTickAtRef.current ??= performance.now();
    if (document.visibilityState === 'visible') start(cadenceMs);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return (): void => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [cadenceMs, dispatch, speedMultiplier]);
}
