import { Rocket } from 'lucide-react';
import { ProgressMeter } from '@/components/elements/ProgressMeter';

export interface LaneProgressProps {
  /** Accessible name of the progress bar. */
  label: string;
  fromName: string;
  toName: string;
  /** How far along the lane, 0–100. */
  progress: number;
}

/** LaneProgress — origin ● — ship — ○ destination, composed over a ProgressMeter. */
export function LaneProgress({ label, fromName, toName, progress }: LaneProgressProps) {
  const percent = Math.max(0, Math.min(100, progress));
  return (
    <div className="w-full space-y-1">
      <div className="relative pt-5">
        <Rocket
          aria-hidden="true"
          className="absolute top-0 h-5 w-5 -translate-x-1/2 rotate-45 text-primary"
          style={{ left: `${percent}%` }}
        />
        <ProgressMeter value={percent} label={label} accelerateTail />
      </div>
      <div className="flex items-center justify-between gap-2 text-label font-semibold text-foreground">
        <span className="min-w-0 truncate">● {fromName}</span>
        <span className="min-w-0 truncate text-right">○ {toName}</span>
      </div>
    </div>
  );
}
