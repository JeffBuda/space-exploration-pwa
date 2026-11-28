import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

export interface ProgressMeterProps {
  value: number;
  indeterminate?: boolean;
  label?: string;
  showValue?: boolean;
  accelerateTail?: boolean;
  className?: string;
}

/**
 * ProgressMeter — elemental progress bar built on the shadcn/ui Progress
 * (@radix-ui/react-progress). Adds an optional indeterminate sweep and an
 * easing tail so the final 20% visibly accelerates toward completion.
 */
function ProgressMeter({
  value,
  indeterminate = false,
  label,
  showValue = false,
  accelerateTail = false,
  className,
}: ProgressMeterProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const eased = accelerateTail && clamped > 80 ? 80 + (clamped - 80) * 1.5 : clamped;
  const display = Math.min(100, eased);

  const header = label ? (
    <div className="flex items-center justify-between text-xs">
      <span className="text-muted-foreground">{label}</span>
      {showValue && <span className="font-mono text-foreground">{Math.round(clamped)}%</span>}
    </div>
  ) : null;

  return (
    <div className={cn('w-full space-y-1.5', className)}>
      {header}
      {indeterminate ? (
        <div className="relative h-2 w-full overflow-hidden rounded-full bg-secondary">
          <div className="element-indeterminate-bar absolute inset-y-0 w-1/4 rounded-full bg-primary" />
        </div>
      ) : (
        <Progress
          value={display}
          className={accelerateTail ? 'transition-[transform] duration-300' : undefined}
        />
      )}
    </div>
  );
}

export { ProgressMeter };
