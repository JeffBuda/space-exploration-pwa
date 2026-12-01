import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseCountdownTimerProps {
  /** Total duration of the timer in seconds. */
  durationSeconds: number;
  /** Fired when the remaining time reaches 0. */
  onComplete: () => void;
  /** Start running immediately on mount. @default false */
  autoStart?: boolean;
}

export interface UseCountdownTimerReturn {
  /** Seconds remaining (0..durationSeconds). */
  remainingSeconds: number;
  /** Whether the timer is currently running. */
  isRunning: boolean;
  /** Start (or resume) the countdown. No-op when already complete; reset first. */
  start: () => void;
  /** Stop the countdown without resetting remaining time. */
  pause: () => void;
  /** Reset remaining time to the current duration and stop. */
  reset: () => void;
  /** Change the duration (used when the active element changes). */
  setDuration: (seconds: number) => void;
  /** Subtract seconds from the remaining time; completes at 0. */
  advance: (seconds: number) => void;
}

/**
 * Delta-driven countdown timer using requestAnimationFrame + performance.now().
 * Never setInterval. Remaining time is the source of truth (kept in a ref so
 * render closures never race the animation frame); React state mirrors it for
 * display. Pure logic — no engine, DOM, or Date dependencies beyond rAF/performance.
 */
export function useCountdownTimer({
  durationSeconds,
  onComplete,
  autoStart = false,
}: UseCountdownTimerProps): UseCountdownTimerReturn {
  const [remaining, setRemaining] = useState(durationSeconds);
  const [isRunning, setIsRunning] = useState(autoStart);
  const rafRef = useRef<ReturnType<typeof requestAnimationFrame> | null>(null);
  const lastTimeRef = useRef<DOMHighResTimeStamp | null>(null);
  const remainingRef = useRef(durationSeconds);
  const durationRef = useRef(durationSeconds);
  const onCompleteRef = useRef(onComplete);

  const cancelFrame = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastTimeRef.current = null;
  }, []);

  const reset = useCallback(() => {
    cancelFrame();
    remainingRef.current = durationRef.current;
    setRemaining(durationRef.current);
    setIsRunning(false);
  }, [cancelFrame]);

  const setDuration = useCallback((seconds: number) => {
    durationRef.current = Math.max(0, seconds);
  }, []);

  const advance = useCallback(
    (seconds: number) => {
      const next = Math.max(0, remainingRef.current - seconds);
      remainingRef.current = next;
      setRemaining(next);
      if (next <= 0) {
        cancelFrame();
        setIsRunning(false);
        onCompleteRef.current();
      }
    },
    [cancelFrame]
  );

  function tick(now: DOMHighResTimeStamp): void {
    if (lastTimeRef.current === null) {
      lastTimeRef.current = now;
      rafRef.current = requestAnimationFrame(tick);
      return;
    }
    const delta = (now - lastTimeRef.current) / 1000;
    lastTimeRef.current = now;
    const next = Math.max(0, remainingRef.current - delta);
    remainingRef.current = next;
    setRemaining(next);
    if (next <= 0) {
      setIsRunning(false);
      rafRef.current = null;
      lastTimeRef.current = null;
      onCompleteRef.current();
      return;
    }
    rafRef.current = requestAnimationFrame(tick);
  }

  const start = useCallback(() => {
    if (remainingRef.current <= 0) return;
    setIsRunning(true);
    lastTimeRef.current = null;
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(tick);
    }
  }, [cancelFrame]); // eslint-disable-line react-hooks/exhaustive-deps

  const pause = useCallback(() => {
    setIsRunning(false);
    cancelFrame();
  }, [cancelFrame]);

  // Keep effect refs in sync with props (render stays pure; no ref access here).
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);
  useEffect(() => {
    durationRef.current = durationSeconds;
  }, [durationSeconds]);

  useEffect(() => {
    if (autoStart) start();
    return cancelFrame;
  }, [autoStart, start, cancelFrame]);

  return { remainingSeconds: remaining, isRunning, start, pause, reset, setDuration, advance };
}
