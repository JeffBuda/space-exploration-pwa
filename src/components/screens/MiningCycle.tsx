import { ProgressMeter } from '@/components/elements/ProgressMeter';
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
 * Accelerate Extraction is the primary CTA in the action dock (MiningActionDock).
 */
export function MiningCycle({ element, progressSeconds }: MiningCycleProps) {
  const duration = element ? cycleDurationForRarity(element.rarity) : 0;
  const progress = duration > 0 ? Math.min(100, (progressSeconds / duration) * 100) : 0;
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-secondary-foreground">Extraction Cycle</p>
      <ProgressMeter label="Cycle" value={progress} showValue className="w-full" />
    </div>
  );
}
