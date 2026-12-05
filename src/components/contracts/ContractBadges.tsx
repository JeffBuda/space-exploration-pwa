import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import type {
  ContractDistanceTier,
  ContractKind,
  ContractRiskTier,
} from '@/engine/gameStateMachine.types';
import { DISTANCE_TIER_LABELS, RISK_TIER_LABELS } from '@/lib/contractView';

const DISTANCE_TONES: Readonly<Record<ContractDistanceTier, StatusTone>> = {
  local: 'active',
  mid_range: 'default',
  epic: 'alert',
};

const RISK_TONES: Readonly<Record<ContractRiskTier, StatusTone>> = {
  standard: 'inactive',
  priority: 'secondary',
  rush: 'destructive',
};

export function DistanceTierBadge({ tier }: { tier: ContractDistanceTier }) {
  return (
    <StatusBadge tone={DISTANCE_TONES[tier]} compact>
      {DISTANCE_TIER_LABELS[tier]}
    </StatusBadge>
  );
}

export function RiskTierBadge({ tier }: { tier: ContractRiskTier }) {
  return (
    <StatusBadge tone={RISK_TONES[tier]} compact>
      {RISK_TIER_LABELS[tier]}
    </StatusBadge>
  );
}

export function KindBadge({ kind }: { kind: ContractKind }) {
  return (
    <StatusBadge tone="outline" compact>
      {kind === 'passenger' ? 'Passenger' : 'Element Supply'}
    </StatusBadge>
  );
}
