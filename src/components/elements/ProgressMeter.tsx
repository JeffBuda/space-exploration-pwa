import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

export interface ProgressMeterProps {
  value: number;
  indeterminate?: boolean;
  label?: string;
  ariaLabel?: string;
  showValue?: boolean;
  accelerateTail?: boolean;
  className?: string;
}

/**
 * ProgressMeter — elemental progress bar built on the shadcn/ui Progress
 * (@radix-ui/react-progress). Adds an optional indeterminate sweep and an
 * easing tail so the final 20% visibly accelerates toward completion.
 */
function easeTail(clamped: number): number {
  if (clamped <= 80) return clamped;
  return Math.min(100, 80 + (clamped - 80) * 1.5);
}

function ProgressMeter({
  value,
  indeterminate = false,
  label,
  ariaLabel,
  showValue = false,
  accelerateTail = false,
  className,
}: ProgressMeterProps) {
  const clamped = Math.max(0, Math.min(100, value));
  // Whole-percent quantization: the engine ticks at ~60Hz, but the bar only
  // repaints when the visible value changes. No CSS transition on purpose —
  // a transition restarted every tick renders as a flickering "ghost" bar.
  const display = Math.round(accelerateTail ? easeTail(clamped) : clamped);

  const a11yLabel = ariaLabel ?? label;

  const header = label ? (
    <div className="flex items-center justify-between text-xs">
      <span className="text-muted-foreground">{label}</span>
      {showValue ? <span className="font-mono text-foreground">{Math.round(clamped)}%</span> : null}
    </div>
  ) : null;

  return (
    <div className={cn('w-full space-y-1.5', className)}>
      {header}
      {indeterminate ? (
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          aria-label={a11yLabel}
          className="relative h-2 w-full overflow-hidden rounded-full bg-secondary"
        >
          <div className="element-indeterminate-bar absolute inset-y-0 w-1/4 rounded-full bg-primary" />
        </div>
      ) : (
        <Progress value={display} aria-label={a11yLabel} />
      )}
    </div>
  );
}

export { ProgressMeter };
