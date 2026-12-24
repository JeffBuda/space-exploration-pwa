import { createContext, useContext } from 'react';
import { TIME_SKIP_CONFIG } from '@/engine/constants';
import { NO_TAP_RHYTHM, type TapRhythm } from '@/lib/tapRhythm';

/** The clicker's own decay window: a tap sooner than this still belongs to the rapid-tap rhythm. */
export const DOCK_SETTLE_MS = TIME_SKIP_CONFIG.decayMs;

export const TapRhythmContext = createContext<TapRhythm>(NO_TAP_RHYTHM);

export function useTapRhythm(): TapRhythm {
  return useContext(TapRhythmContext);
}
