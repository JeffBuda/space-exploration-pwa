import { cn } from '@/lib/utils';
import { formatClock } from '@/lib/game';

export interface CycleRingProps {
  /** Accessible name, e.g. "Extraction cycle". */
  label: string;
  /** How far through the cycle, 0–100. */
  progress: number;
  /** Seconds until the cycle ends. */
  remainingSeconds: number;
  /** Words after the clock, e.g. "left in this cycle". */
  caption?: string;
  className?: string;
}

const RADIUS = 44;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * CycleRing — circular countdown for a timed task. The engine owns the timer; this only draws it.
 * The ring animates only when the player has not asked for reduced motion.
 */
export function CycleRing({
  label,
  progress,
  remainingSeconds,
  caption = 'left in this cycle',
  className,
}: CycleRingProps) {
  const percent = Math.round(Math.min(100, Math.max(0, progress)));
  const clock = formatClock(remainingSeconds);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={`${clock} ${caption}`}
      className={cn('relative mx-auto aspect-square w-40', className)}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={RADIUS} fill="none" strokeWidth="8" className="stroke-muted" />
        <circle
          cx="50"
          cy="50"
          r={RADIUS}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - percent / 100)}
          className="stroke-primary motion-safe:transition-[stroke-dashoffset] motion-safe:duration-300"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-display font-bold text-foreground">{clock}</span>
        <span className="text-label text-muted-foreground">{caption}</span>
      </div>
    </div>
  );
}
