import { useCallback, useEffect, useRef, useState } from 'react';
import { TIME_SKIP_CONFIG } from '@/engine/constants';
import { NO_COMBO, registerTap, skipSecondsForTier, type TapCombo } from '@/engine/tapCombo';
import { useTapRhythm } from './TapRhythmContext';

export interface TapComboView {
  /** Tier to show. It falls back to 0 once the streak has timed out. */
  tier: number;
  secondsPerTap: number;
  tap: () => void;
}

/** Binds the engine's tap-combo rules to one clicker button. It adds only the wall clock and the display reset. */
export function useTapCombo(onTap?: (skipSeconds: number, tier: number) => void): TapComboView {
  const comboRef = useRef<TapCombo>(NO_COMBO);
  const [tier, setTier] = useState(0);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rhythm = useTapRhythm();

  useEffect(
    () => () => {
      if (resetTimer.current !== null) clearTimeout(resetTimer.current);
    },
    []
  );

  const tap = useCallback((): void => {
    const now = Date.now();
    comboRef.current = registerTap(comboRef.current, now);
    rhythm.recordClickerTap(now);
    const next = comboRef.current.tier;
    setTier(next);
    if (resetTimer.current !== null) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => {
      setTier(0);
      resetTimer.current = null;
    }, TIME_SKIP_CONFIG.decayMs);
    onTap?.(skipSecondsForTier(next), next);
  }, [onTap, rhythm]);

  return { tier, secondsPerTap: skipSecondsForTier(tier), tap };
}
