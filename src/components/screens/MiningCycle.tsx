import { CycleRing } from '@/components/elements/CycleRing';
import { cycleDurationForRarity } from '@/lib/game';
import { type PeriodicElement } from '@/lib/elements';

export interface MiningCycleProps {
  element: PeriodicElement | null;
  /** Engine-owned seconds accrued toward the current extraction cycle. */
  progressSeconds: number;
}

/**
 * Presentational extraction-cycle panel. The cycle timer lives in the game
 * engine (TICK / TIME_SKIP_CLICK in LANDED_MINING); this only displays it.
 * Tap to accelerate is the primary CTA in the action dock (MiningActionDock).
 */
export function MiningCycle({ element, progressSeconds }: MiningCycleProps) {
  const duration = element ? cycleDurationForRarity(element.rarity) : 0;
  const progress = duration > 0 ? Math.min(100, (progressSeconds / duration) * 100) : 0;
  return (
    <CycleRing
      label="Extraction cycle"
      progress={progress}
      remainingSeconds={Math.max(0, duration - progressSeconds)}
    />
  );
}
