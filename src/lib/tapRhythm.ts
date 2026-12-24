import { noop } from './noop';

/**
 * The player's clicker-tap rhythm, shared across screens. `isSettling` is true from a clicker
 * tap until `settleMs` passes with no further tap; the store ends that window itself and tells
 * subscribers, so React can read it without a timer effect.
 */
export interface TapRhythm {
  readonly recordClickerTap: (atMs: number) => void;
  readonly lastClickerTapMs: () => number | null;
  readonly isSettling: () => boolean;
  /** Calls `listener` when a tap is recorded and when the settle window ends. Returns the unsubscribe. */
  readonly subscribe: (listener: () => void) => () => void;
}

/** Injected by the platform layer (hooks/app), so this module stays portable. */
export interface RhythmTimers<Handle> {
  readonly setTimeout: (callback: () => void, ms: number) => Handle;
  readonly clearTimeout: (handle: Handle) => void;
}

export function createTapRhythm<Handle>(settleMs: number, timers: RhythmTimers<Handle>): TapRhythm {
  let lastTapMs: number | null = null;
  let settling = false;
  let settleTimer: Handle | undefined = undefined;
  const listeners = new Set<() => void>();

  const notify = (): void => {
    listeners.forEach((listener) => {
      listener();
    });
  };

  const endSettle = (): void => {
    settling = false;
    settleTimer = undefined;
    notify();
  };

  return {
    recordClickerTap(atMs) {
      lastTapMs = atMs;
      if (settleTimer !== undefined) timers.clearTimeout(settleTimer);
      settling = true;
      settleTimer = timers.setTimeout(endSettle, settleMs);
      notify();
    },
    lastClickerTapMs: () => lastTapMs,
    isSettling: () => settling,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Never records a tap, so a gate built on it never closes. The default outside the app shell. */
export const NO_TAP_RHYTHM: TapRhythm = {
  recordClickerTap: noop,
  lastClickerTapMs: () => null,
  isSettling: () => false,
  subscribe: () => noop,
};
