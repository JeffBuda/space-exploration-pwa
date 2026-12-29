import { ProgressMeter } from '@/components/elements/ProgressMeter';
import type { StatusTone } from '@/components/elements/StatusBadge';
import { percentOf } from './encounterView';

const toneOf = (percent: number): StatusTone =>
  percent > 50 ? 'success' : percent > 25 ? 'caution' : 'danger';

interface HullMeterProps {
  readonly label: string;
  readonly hull: number;
  readonly whole: number;
}

/** A ship's hull as a bar that turns amber and then red; a double kill's negative hull reads as 0. */
export function HullMeter({ label, hull, whole }: HullMeterProps) {
  const left = Math.max(0, hull);
  const percent = percentOf(left, whole);
  return (
    <ProgressMeter
      label={label}
      valueLabel={`${String(left)} / ${String(whole)}`}
      value={percent}
      tone={toneOf(percent)}
      className="tabular-nums"
    />
  );
}
