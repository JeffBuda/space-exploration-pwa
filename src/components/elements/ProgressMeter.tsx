import * as React from 'react';
import { type StatusTone } from './StatusBadge';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

/** Target range on the same 0-100 scale as `value`. */
export interface ProgressZone {
  from: number;
  to: number;
  tone?: StatusTone;
}

export interface ProgressMeterProps {
  value: number;
  indeterminate?: boolean;
  label?: string;
  ariaLabel?: string;
  showValue?: boolean;
  /** Replaces the percentage in the header, e.g. the time left ("9m 41s"); needs `label`. */
  valueLabel?: string;
  accelerateTail?: boolean;
  tone?: StatusTone;
  zone?: ProgressZone;
  className?: string;
}

const FILL_CLASS: Readonly<Record<StatusTone, string>> = {
  neutral: 'bg-muted-foreground',
  action: 'bg-primary',
  success: 'bg-success',
  caution: 'bg-warning',
  danger: 'bg-danger',
};

const ZONE_CLASS: Readonly<Record<StatusTone, string>> = {
  neutral: 'bg-muted-foreground',
  action: 'bg-primary',
  success: 'bg-success',
  caution: 'bg-warning',
  danger: 'bg-danger',
};

interface ResolvedZone {
  start: number;
  width: number;
  tone: StatusTone;
  description: string;
}

function clampPercent(percent: number): number {
  return Math.max(0, Math.min(100, percent));
}

function easeTail(clamped: number): number {
  if (clamped <= 80) return clamped;
  return Math.min(100, 80 + (clamped - 80) * 1.5);
}

function displayPercent(clamped: number, accelerateTail: boolean): number {
  // Whole-percent quantization: the engine ticks at ~60Hz, but the bar only
  // repaints when the visible value changes. No CSS transition on purpose —
  // a transition restarted every tick renders as a flickering "ghost" bar.
  return Math.round(accelerateTail ? easeTail(clamped) : clamped);
}

function resolveZone(zone: ProgressZone | undefined): ResolvedZone | null {
  if (!zone) return null;
  const start = clampPercent(zone.from);
  const end = clampPercent(zone.to);
  if (end <= start) return null;
  return {
    start,
    width: end - start,
    tone: zone.tone ?? 'success',
    description: `Target ${Math.round(start)}-${Math.round(end)}%`,
  };
}

function ProgressHeader({
  label,
  value,
  showValue,
  valueLabel,
}: {
  label: string;
  value: number;
  showValue: boolean;
  valueLabel: string | undefined;
}) {
  const text = valueLabel ?? (showValue ? `${String(Math.round(value))}%` : null);
  return (
    <div className="flex items-center justify-between text-xs">
      <span className="text-muted-foreground">{label}</span>
      {text === null ? null : <span className="font-mono text-foreground">{text}</span>}
    </div>
  );
}

function IndeterminateTrack({
  ariaLabel,
  describedBy,
  fillClass,
}: {
  ariaLabel: string | undefined;
  describedBy: string | undefined;
  fillClass: string;
}) {
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={0}
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      className="relative h-2 w-full overflow-hidden rounded-full bg-secondary"
    >
      <div
        className={cn('absolute inset-y-0 w-1/4 element-indeterminate-bar rounded-full', fillClass)}
      />
    </div>
  );
}

function MeterTrack({
  indeterminate,
  display,
  ariaLabel,
  describedBy,
  fillClass,
}: {
  indeterminate: boolean;
  display: number;
  ariaLabel: string | undefined;
  describedBy: string | undefined;
  fillClass: string;
}) {
  if (indeterminate) {
    return (
      <IndeterminateTrack ariaLabel={ariaLabel} describedBy={describedBy} fillClass={fillClass} />
    );
  }
  return (
    <Progress
      value={display}
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      indicatorClassName={fillClass}
    />
  );
}

/** Thin strip directly under the bar; the band is positioned by percentage. */
function ProgressZoneStrip({ zone, id }: { zone: ResolvedZone; id: string }) {
  return (
    <div className="relative mt-0.5 h-1.5 w-full">
      <div
        data-testid="progress-zone"
        className={cn('absolute inset-y-0 rounded-full', ZONE_CLASS[zone.tone])}
        style={{ left: `${zone.start}%`, width: `${zone.width}%` }}
      />
      <span id={id} className="sr-only">
        {zone.description}
      </span>
    </div>
  );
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
  ariaLabel,
  showValue = false,
  valueLabel,
  accelerateTail = false,
  tone = 'action',
  zone,
  className,
}: ProgressMeterProps) {
  const clamped = clampPercent(value);
  const zoneId = React.useId();
  const resolvedZone = resolveZone(zone);
  const describedBy = resolvedZone ? zoneId : undefined;

  return (
    <div className={cn('w-full space-y-1.5', className)}>
      {label ? (
        <ProgressHeader
          label={label}
          value={clamped}
          showValue={showValue}
          valueLabel={valueLabel}
        />
      ) : null}
      <MeterTrack
        indeterminate={indeterminate}
        display={displayPercent(clamped, accelerateTail)}
        ariaLabel={ariaLabel ?? label}
        describedBy={describedBy}
        fillClass={FILL_CLASS[tone]}
      />
      {resolvedZone ? <ProgressZoneStrip zone={resolvedZone} id={zoneId} /> : null}
    </div>
  );
}

export { ProgressMeter };
