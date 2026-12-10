import { ProgressMeter } from '@/components/elements/ProgressMeter';
import type { SoldieringCircuitConfig } from '../types';
import { percentOfWindowLeft, secondsLeft } from './circuitView';

interface WindowClockProps {
  readonly config: SoldieringCircuitConfig;
  readonly step: number;
}

/** The time left in the window, as a meter and as seconds. */
export function WindowClock({ config, step }: WindowClockProps) {
  return (
    <div className="flex flex-col gap-2">
      <ProgressMeter value={percentOfWindowLeft(config, step)} ariaLabel="Window remaining" />
      <p aria-live="polite" className="text-label text-muted-foreground tabular-nums">
        {`${String(secondsLeft(config, step))} s left`}
      </p>
    </div>
  );
}
