import { useState, type ReactNode } from 'react';
import { createAppTapRhythm } from './rhythmTimers';
import { DOCK_SETTLE_MS, TapRhythmContext } from './TapRhythmContext';

/** Owns one tap rhythm for the whole app, so each screen's CTAs see the clicker taps of the screen before. */
export function TapRhythmProvider({ children }: { children: ReactNode }) {
  const [rhythm] = useState(() => createAppTapRhythm(DOCK_SETTLE_MS));
  return <TapRhythmContext.Provider value={rhythm}>{children}</TapRhythmContext.Provider>;
}
