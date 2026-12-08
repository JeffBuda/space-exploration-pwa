import { useCallback, useEffect, useRef, useState } from 'react';
import { GAME_CONSTANTS } from '@/engine/constants';
import { NO_COMBO, registerTap, skipSecondsForTier, type TapCombo } from '@/engine/tapCombo';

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

  useEffect(
    () => () => {
      if (resetTimer.current !== null) clearTimeout(resetTimer.current);
    },
    []
  );

  const tap = useCallback((): void => {
    comboRef.current = registerTap(comboRef.current, Date.now());
    const next = comboRef.current.tier;
    setTier(next);
    if (resetTimer.current !== null) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => {
      setTier(0);
      resetTimer.current = null;
    }, GAME_CONSTANTS.CLICKER_DECAY_MS);
    onTap?.(skipSecondsForTier(next), next);
  }, [onTap]);

  return { tier, secondsPerTap: skipSecondsForTier(tier), tap };
}
