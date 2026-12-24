import { createTapRhythm, type RhythmTimers, type TapRhythm } from '@/lib/tapRhythm';

/** The browser's timers, read at call time so fake timers in tests apply. */
const browserRhythmTimers: RhythmTimers<ReturnType<typeof setTimeout>> = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => {
    clearTimeout(handle);
  },
};

/** A tap rhythm that settles on the browser's clock. */
export function createAppTapRhythm(settleMs: number): TapRhythm {
  return createTapRhythm(settleMs, browserRhythmTimers);
}
