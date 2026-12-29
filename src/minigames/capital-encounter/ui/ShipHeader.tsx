import type { ReactNode } from 'react';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import type { StatusTone } from '@/components/elements/StatusBadge';
import type { ShipLoadout, ShipState } from '../types';
import { percentOf } from './encounterView';
import { ShipSchematic } from './ShipSchematic';

const toneOf = (percent: number): StatusTone =>
  percent > 50 ? 'success' : percent > 25 ? 'caution' : 'danger';

interface ShipHeaderProps {
  readonly title: string;
  readonly loadout: ShipLoadout;
  readonly ship: ShipState;
  readonly mirrored?: boolean;
  /** One line under the hull bar. */
  readonly note: ReactNode;
}

/** A ship's picture beside its hull bar and one line of news. */
export function ShipHeader({ title, loadout, ship, mirrored, note }: ShipHeaderProps) {
  const hull = Math.max(0, ship.hull);
  const percent = percentOf(hull, loadout.hull);
  return (
    <div className="flex items-center gap-3">
      <ShipSchematic loadout={loadout} ship={ship} mirrored={mirrored} />
      <div className="min-w-0 flex-1">
        <ProgressMeter
          label={`${title} hull`}
          valueLabel={`${String(hull)} / ${String(loadout.hull)}`}
          value={percent}
          tone={toneOf(percent)}
        />
        <p className="mt-1 truncate text-label text-muted-foreground">{note}</p>
      </div>
    </div>
  );
}
