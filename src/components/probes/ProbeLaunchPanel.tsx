import { useState } from 'react';
import { Rocket } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { PillGroup } from '@/components/elements/InputControls';
import { ProbeDisclosure } from '@/components/probes/ProbeDisclosure';
import {
  PROBE_DIRECTION_OPTIONS,
  PROBE_SPECS,
  PROBE_TIER_IDS,
  type ProbeInventory,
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

interface LaunchControlsProps {
  tierId: ProbeTierId;
  direction: ProbeDirection;
  owned: ProbeInventory;
  error: string | null;
  onTier: (tierId: ProbeTierId) => void;
  onDirection: (direction: ProbeDirection) => void;
  onLaunch: () => void;
}

/** Tier + 8-way heading pickers and the Launch button. */
function LaunchControls({
  tierId,
  direction,
  owned,
  error,
  onTier,
  onDirection,
  onLaunch,
}: LaunchControlsProps) {
  return (
    <>
      <PillGroup
        value={tierId}
        onChange={(v) => v && onTier(v as ProbeTierId)}
        options={TIER_OPTIONS.map((o) => ({
          ...o,
          label: `${o.label} (${owned[o.value as ProbeTierId]})`,
        }))}
        className="gap-1"
      />
      <PillGroup
        value={direction}
        onChange={(v) => v && onDirection(v as ProbeDirection)}
        options={[...PROBE_DIRECTION_OPTIONS]}
        className="gap-1"
        itemClassName="min-w-[44px]"
      />
      <LaunchHint owned={owned[tierId]} error={error} />
      <ActionButton
        variant="default"
        className="w-full"
        disabled={error !== null}
        onClick={onLaunch}
      >
        <Rocket className="mr-2 h-4 w-4" /> Launch {direction}
      </ActionButton>
    </>
  );
}

/**
 * Launch Probe control for unmanned probes. Collapsed to a single 44px row by
 * default so it fits above the action dock on every screen; tap to pick a
 * tier and compass heading.
 */
export function ProbeLaunchPanel({
  owned,
  activeCount,
  getLaunchError,
  onLaunch,
}: ProbeLaunchView) {
  const [tierId, setTierId] = useState<ProbeTierId>('recon');
  const [direction, setDirection] = useState<ProbeDirection>('N');
  return (
    <ProbeDisclosure label="Launch Probe" summary={`In flight: ${activeCount}`}>
      <LaunchControls
        tierId={tierId}
        direction={direction}
        owned={owned}
        error={getLaunchError(tierId, direction)}
        onTier={setTierId}
        onDirection={setDirection}
        onLaunch={() => onLaunch(tierId, direction)}
      />
    </ProbeDisclosure>
  );
}
