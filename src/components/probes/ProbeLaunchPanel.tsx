import { useState } from 'react';
import { ChevronDown, ChevronUp, Rocket } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { PillGroup } from '@/components/elements/InputControls';
import { StatusBadge } from '@/components/elements/StatusBadge';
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
  owned: ProbeInventory;
  error: string | null;
  fallbackDirection: ProbeDirection | null;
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
  fallbackDirection,
  onTier,
  onDirection,
  onLaunch,
}: LaunchControlsProps) {
  return (
    <div className="space-y-2 pb-2">
      <PillGroup
        value={tierId}
        onChange={(v) => v && onTier(v as ProbeTierId)}
        options={TIER_OPTIONS.map((o) => ({
          ...o,
          label: `${o.label} (${owned[o.value]})`,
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
      {error === null && fallbackDirection !== null && fallbackDirection !== direction ? (
        <p role="status" data-testid="probe-bearing-fallback" className="text-label text-warning">
          No lane {direction} — closest fallback bearing: {fallbackDirection}
        </p>
      ) : null}
      <ActionButton
        variant="secondary"
        className="w-full"
        disabled={error !== null}
        onClick={onLaunch}
      >
        <Rocket className="mr-2 h-4 w-4" /> Launch {direction}
      </ActionButton>
    </div>
  );
}

/**
 * Launch Probe control for unmanned probes. Collapsed to a single 44px row by
 * default so it fits above the action dock on every screen; tap to pick a
 * tier and compass heading. On desktop it is capped at the same width as every other button.
 */
export function ProbeLaunchPanel({
  owned,
  activeCount,
  getLaunchError,
  getBearingFallback,
  onLaunch,
  defaultOpen = false,
}: ProbeLaunchView & {
  defaultOpen?: boolean;
  /** Optional bearing fallback resolver: returns the resolved compass heading when fallback triggers. */
  getBearingFallback?: (direction: ProbeDirection) => ProbeDirection | null;
}) {
  const [tierId, setTierId] = useState<ProbeTierId>('recon_mk1');
  const [direction, setDirection] = useState<ProbeDirection>('N');
  const [open, setOpen] = useState(defaultOpen);
  const fallbackDirection = getBearingFallback ? getBearingFallback(direction) : null;
  return (
    <section
      aria-label="Launch Probe"
      className="w-full rounded-lg border border-border bg-muted/30 px-3 py-1 lg:max-w-72 xl:rounded-md xl:px-2 xl:py-0"
    >
      <LaunchHeader open={open} activeCount={activeCount} onToggle={() => setOpen((o) => !o)} />
      {open ? (
        <LaunchControls
          tierId={tierId}
          direction={direction}
          owned={owned}
          error={getLaunchError(tierId, direction)}
          fallbackDirection={fallbackDirection}
          onTier={setTierId}
          onDirection={setDirection}
          onLaunch={() => onLaunch(tierId, direction)}
        />
      ) : null}
    </section>
  );
}
