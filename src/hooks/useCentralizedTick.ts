/**
 * Centralized tick loop hook.
 *
 * Runs a single requestAnimationFrame + performance.now() delta loop and
 * dispatches TICK actions into the game reducer. All foreground time
 * progression (transit, mining, scanning, energy regen, ambush countdown)
 * flows through this one loop. Supports a configurable speed multiplier
 * for testing/fast-forwarding.
 */
import { useEffect, useRef } from 'react';
import { gameReducer, type GameState, type GameAction } from '@/engine/gameStateMachine';

export interface UseCentralizedTickOptions {
  /** Current game state (for reading phase-specific timers). */
  state: GameState;
  /** Dispatch function for the game reducer. */
  dispatch: (action: GameAction) => void;
  /** Tick speed multiplier (1x = real-time, higher = fast-forward). */
  speedMultiplier: number;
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
  const lastTimestampRef = useRef<number | null>(null);
  const accumulatorRef = useRef(0);
  const animationFrameIdRef = useRef(0);

  useEffect(() => {
    const step = (now: number): void => {
      if (lastTimestampRef.current === null) {
        lastTimestampRef.current = now;
      } else {
        const deltaMs = (now - lastTimestampRef.current) * speedMultiplier;
        lastTimestampRef.current = now;
        accumulatorRef.current += deltaMs;
        // Dispatch one TICK per elapsed second (wall-clock seconds × multiplier)
        const deltaSeconds = accumulatorRef.current / 1000;
        if (deltaSeconds >= 1 / 60) {
          // Throttle to ~60Hz to avoid excessive dispatches
          dispatch({
            type: 'TICK',
            payload: { deltaMs: accumulatorRef.current, deltaSeconds },
          });
          accumulatorRef.current = 0;
        }
      }
      animationFrameIdRef.current = requestAnimationFrame(step);
    };

    animationFrameIdRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animationFrameIdRef.current);
  }, [dispatch, speedMultiplier, state]);
}
