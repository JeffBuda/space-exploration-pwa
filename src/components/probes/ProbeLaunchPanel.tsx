import { useState } from 'react';
import { ChevronDown, ChevronUp, Rocket } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { CompassPad } from '@/components/elements/CompassPad';
import { PillGroup } from '@/components/elements/InputControls';
import { StatusBadge } from '@/components/elements/StatusBadge';
import {
  PROBE_DIRECTIONS,
  PROBE_SPECS,
  PROBE_TIER_IDS,
  type ProbeBearingPreview,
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
      <p role="status" className="text-label text-muted-foreground">
        None on board. Buy at Spaceport.
      </p>
    );
  }
  if (error === null) return null;
  return (
    <p role="status" className="text-label text-[hsl(var(--color-danger))]">
      {error}
    </p>
  );
}

/** Always-visible 44px header row: toggles the pickers so the panel stays compact by default. */
function LaunchHeader({
  open,
  activeCount,
  onToggle,
}: {
  open: boolean;
  activeCount: number;
  onToggle: () => void;
}) {
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <ActionButton
      variant="ghost"
      className="h-11 w-full justify-between px-1"
      aria-expanded={open}
      onClick={onToggle}
    >
      <span className="flex items-center gap-2 text-xs font-medium text-secondary-foreground">
        <Chevron className="h-4 w-4" /> Launch Probe
      </span>
      <StatusBadge tone="neutral" compact>
        In flight: {activeCount}
      </StatusBadge>
    </ActionButton>
  );
}

interface LaunchControlsProps {
  tierId: ProbeTierId;
  direction: ProbeDirection;
  view: ProbeLaunchView;
  onTier: (tierId: ProbeTierId) => void;
  onDirection: (direction: ProbeDirection) => void;
}

function TierPicker({
  tierId,
  owned,
  onTier,
}: {
  tierId: ProbeTierId;
  owned: ProbeInventory;
  onTier: (tierId: ProbeTierId) => void;
}) {
  return (
    <PillGroup
      value={tierId}
      onChange={(v) => v && onTier(v as ProbeTierId)}
      options={TIER_OPTIONS.map((o) => ({ ...o, label: `${o.label} (${owned[o.value]})` }))}
      className="gap-1"
    />
  );
}

/** The heading the pad has picked, and what a launch that way would really do. */
function BearingHint({
  direction,
  bearing,
}: {
  direction: ProbeDirection;
  bearing: ProbeBearingPreview;
}) {
  if (bearing.kind !== 'fallback') return null;
  return (
    <p role="status" data-testid="probe-bearing-fallback" className="text-label text-warning">
      No lane {direction} — will fly {bearing.resolved} instead
    </p>
  );
}

/** Tier picker, compass, hints and the Launch button. */
function LaunchControls({ tierId, direction, view, onTier, onDirection }: LaunchControlsProps) {
  const error = view.getLaunchError(tierId, direction);
  const laneHeadings = PROBE_DIRECTIONS.filter(
    (heading) => view.getBearing(tierId, heading).kind === 'lane'
  );
  return (
    <div className="space-y-2 pb-2">
      <TierPicker tierId={tierId} owned={view.owned} onTier={onTier} />
      <CompassPad
        value={direction}
        onChange={onDirection}
        marked={laneHeadings}
        centre={<Rocket className="h-4 w-4" />}
        ariaLabel="Launch heading"
      />
      <p className="text-center text-label text-muted-foreground">Next probe: {view.nextName}</p>
      <LaunchHint owned={view.owned[tierId]} error={error} />
      {error === null ? (
        <BearingHint direction={direction} bearing={view.getBearing(tierId, direction)} />
      ) : null}
      <ActionButton
        variant="secondary"
        className="w-full"
        disabled={error !== null}
        onClick={() => view.onLaunch(tierId, direction)}
      >
        <Rocket className="mr-2 h-4 w-4" /> Launch {direction}
      </ActionButton>
    </div>
  );
}

/**
 * Launch Probe control for unmanned probes. Collapsed to a single 44px row by default; tap to
 * pick a tier and a compass heading. On desktop it is capped at the same width as every other
 * button.
 */
export function ProbeLaunchPanel({
  defaultOpen = false,
  ...view
}: ProbeLaunchView & { defaultOpen?: boolean }) {
  const [tierId, setTierId] = useState<ProbeTierId>('recon_mk1');
  const [direction, setDirection] = useState<ProbeDirection>('N');
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section
      aria-label="Launch Probe"
      className="w-full rounded-lg border border-border bg-muted/30 px-3 py-1 lg:max-w-72 xl:rounded-md xl:px-2 xl:py-0"
    >
      <LaunchHeader
        open={open}
        activeCount={view.activeCount}
        onToggle={() => setOpen((o) => !o)}
      />
      {open ? (
        <LaunchControls
          tierId={tierId}
          direction={direction}
          view={view}
          onTier={setTierId}
          onDirection={setDirection}
        />
      ) : null}
    </section>
  );
}
