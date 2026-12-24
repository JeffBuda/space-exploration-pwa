import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from 'react';
import { appendDebugLog } from '@/lib/debugLog';
import { judgeCtaTap } from '@/lib/tapSettle';
import { DOCK_SETTLE_MS, useTapRhythm } from './TapRhythmContext';

export interface DockSettle {
  /** True while the dock's CTAs ignore taps, so they render as settling. */
  readonly settling: boolean;
  /** Decides one CTA tap and logs the decision to the Debug log (category `ui`). */
  readonly admit: (ctaLabel: string) => boolean;
}

export const DockSettleContext = createContext<DockSettle | null>(null);

/** The enclosing dock's settle gate, or null outside a dock (then nothing is gated). */
export function useDockSettle(): DockSettle | null {
  return useContext(DockSettleContext);
}

const notSettling = (): boolean => false;

export function useDockSettleGate(): DockSettle {
  const rhythm = useTapRhythm();
  const settling = useSyncExternalStore(rhythm.subscribe, rhythm.isSettling, notSettling);

  const admit = useCallback(
    (ctaLabel: string): boolean => {
      const now = Date.now();
      const verdict = judgeCtaTap(ctaLabel, rhythm.lastClickerTapMs(), now, DOCK_SETTLE_MS);
      appendDebugLog('tap-settle', verdict.text, now, 'ui');
      return verdict.allowed;
    },
    [rhythm]
  );

  return useMemo(() => ({ settling, admit }), [settling, admit]);
}
