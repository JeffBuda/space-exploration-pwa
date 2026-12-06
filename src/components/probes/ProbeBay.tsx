import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ProbeDisclosure } from '@/components/probes/ProbeDisclosure';
import { PROBE_SPECS, PROBE_TIER_IDS, type ProbeBayView } from '@/lib/probeView';
import type { ProbeTierId } from '@/engine/probe.types';

interface ProbeBayRowProps {
  tierId: ProbeTierId;
  owned: number;
  canAfford: boolean;
  onBuy: (tierId: ProbeTierId) => void;
}

function ProbeBayRow({ tierId, owned, canAfford, onBuy }: ProbeBayRowProps) {
  const spec = PROBE_SPECS[tierId];
  return (
    <div
      data-testid={`probe-bay-row-${tierId}`}
      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 p-2"
    >
      <div className="min-w-0 space-y-0.5">
        <p className="truncate text-sm font-semibold text-foreground">{spec.name}</p>
        <p className="text-[11px] text-muted-foreground">
          {spec.maxRangeLY} LY range · {spec.scansSystems ? 'maps + scans systems' : 'maps systems'}
        </p>
        <StatusBadge tone="secondary" compact>
          Owned: {owned}
        </StatusBadge>
      </div>
      <ActionButton
        variant="default"
        size="sm"
        disabled={!canAfford}
        aria-label={`Buy ${spec.name} for ${spec.costCredits} CR`}
        onClick={() => onBuy(tierId)}
      >
        Buy · {spec.costCredits} CR
      </ActionButton>
    </div>
  );
}

function ProbeBayRows({ credits, owned, onBuy }: ProbeBayView) {
  return (
    <>
      {PROBE_TIER_IDS.map((tierId) => (
        <ProbeBayRow
          key={tierId}
          tierId={tierId}
          owned={owned[tierId]}
          canAfford={credits >= PROBE_SPECS[tierId].costCredits}
          onBuy={onBuy}
        />
      ))}
    </>
  );
}

/** Collapsed-by-default Spaceport section for buying unmanned Recon and Survey probes. */
export function ProbeBay(props: ProbeBayView) {
  const total = PROBE_TIER_IDS.reduce((sum, tierId) => sum + props.owned[tierId], 0);
  return (
    <ProbeDisclosure label="Probe Bay" summary={`Owned: ${total}`}>
      <ProbeBayRows {...props} />
    </ProbeDisclosure>
  );
}
