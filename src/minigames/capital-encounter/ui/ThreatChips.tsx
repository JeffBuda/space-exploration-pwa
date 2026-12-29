import { StatusBadge } from '@/components/elements/StatusBadge';
import { TELL } from '../constants';
import { tellChip } from './encounterView';

interface ThreatChipsProps {
  /** What the enemy's capacitors show. */
  readonly tell: number;
  /** Enemy missiles in flight toward you. */
  readonly inbound: number;
}

/** What the enemy is up to: where its capacitors point, and how many missiles are on their way. */
export function ThreatChips({ tell, inbound }: ThreatChipsProps) {
  return (
    <div role="group" aria-label="Threat" className="flex flex-wrap items-center gap-1.5">
      <StatusBadge compact tone={tell === TELL.NONE ? 'neutral' : 'caution'}>
        {tellChip(tell)}
      </StatusBadge>
      {inbound > 0 ? (
        <StatusBadge compact tone="danger" className="tabular-nums">
          {`${String(inbound)} inbound`}
        </StatusBadge>
      ) : null}
    </div>
  );
}
