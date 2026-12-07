import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import type {
  ContractDistanceTier,
  ContractKind,
  ContractDeadlineBucket,
} from '@/engine/gameStateMachine.types';
import { DEADLINE_BUCKET_LABELS, DISTANCE_TIER_LABELS } from '@/lib/contractView';

const DISTANCE_TONES: Readonly<Record<ContractDistanceTier, StatusTone>> = {
  local: 'active',
  mid_range: 'default',
  epic: 'alert',
};

const DEADLINE_TONES: Readonly<Record<ContractDeadlineBucket, StatusTone>> = {
  sprint: 'destructive',
  session: 'secondary',
  multi_day: 'inactive',
  untimed: 'outline',
};

/** Desktop tier/kind chips: 20px tall like the HUD counters instead of the 28px mobile badge. */
const DENSE_BADGE = 'xl:h-5 xl:px-1.5';

export function DistanceTierBadge({ tier }: { tier: ContractDistanceTier }) {
  return (
    <StatusBadge tone={DISTANCE_TONES[tier]} compact className={DENSE_BADGE}>
      {DISTANCE_TIER_LABELS[tier]}
    </StatusBadge>
  );
}

export function DeadlineBucketBadge({ bucket }: { bucket: ContractDeadlineBucket }) {
  return (
    <StatusBadge tone={DEADLINE_TONES[bucket]} compact className={DENSE_BADGE}>
      {DEADLINE_BUCKET_LABELS[bucket]}
    </StatusBadge>
  );
}

export function KindBadge({ kind }: { kind: ContractKind }) {
  return (
    <StatusBadge tone="outline" compact className={DENSE_BADGE}>
      {kind === 'passenger' ? 'Passenger' : 'Element Supply'}
    </StatusBadge>
  );
}
