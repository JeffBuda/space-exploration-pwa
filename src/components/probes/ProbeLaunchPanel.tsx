import { useState } from 'react';
import { Rocket } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { PillGroup } from '@/components/elements/InputControls';
import { StatusBadge } from '@/components/elements/StatusBadge';
import {
  PROBE_DIRECTION_OPTIONS,
  PROBE_SPECS,
  PROBE_TIER_IDS,
  type ProbeLaunchView,
} from '@/lib/probeView';
import type { ProbeDirection, ProbeTierId } from '@/engine/probe.types';

const TIER_OPTIONS = PROBE_TIER_IDS.map((tierId) => ({
  value: tierId,
  label: PROBE_SPECS[tierId].name.replace(' Probe', ''),
}));

function LaunchHint({ owned, error }: { owned: number; error: string | null }) {
  if (owned <= 0) {
    return (
      <p role="status" className="text-[11px] text-muted-foreground">
        None on board. Buy at Spaceport.
      </p>
    );
  }
  if (error === null) return null;
  return (
    <p role="status" className="text-[11px] text-[hsl(var(--color-danger))]">
      {error}
    </p>
  );
}

/** Tier + compass heading picker with a Launch button for unmanned probes. */
export function ProbeLaunchPanel({
  owned,
  activeCount,
  getLaunchError,
  onLaunch,
}: ProbeLaunchView) {
  const [tierId, setTierId] = useState<ProbeTierId>('recon');
  const [direction, setDirection] = useState<ProbeDirection>('N');
  const error = getLaunchError(tierId, direction);
  return (
    <section
      aria-label="Launch Probe"
      className="w-full space-y-2 rounded-lg border border-border bg-muted/30 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-secondary-foreground">Launch Probe</p>
        <StatusBadge tone="secondary" compact>
          In flight: {activeCount}
        </StatusBadge>
      </div>
      <PillGroup
        value={tierId}
        onChange={(v) => v && setTierId(v as ProbeTierId)}
        options={TIER_OPTIONS.map((o) => ({
          ...o,
          label: `${o.label} (${owned[o.value as ProbeTierId]})`,
        }))}
        className="gap-1"
      />
      <PillGroup
        value={direction}
        onChange={(v) => v && setDirection(v as ProbeDirection)}
        options={[...PROBE_DIRECTION_OPTIONS]}
        className="gap-1"
        itemClassName="min-w-[44px]"
      />
      <LaunchHint owned={owned[tierId]} error={error} />
      <ActionButton
        variant="default"
        className="w-full"
        disabled={error !== null}
        onClick={() => onLaunch(tierId, direction)}
      >
        <Rocket className="mr-2 h-4 w-4" /> Launch {direction}
      </ActionButton>
    </section>
  );
}
