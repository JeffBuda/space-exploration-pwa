import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { SelectField } from '@/components/elements/InputControls';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { ActiveProbe, ProbeStatus } from '@/engine/probe.types';
import { formatWholeNumber } from '@/lib/formatNumber';
import { PROBE_SPECS, PROBE_TIER_IDS, probeName, rangeLeftLY } from '@/lib/probeView';
import { DroneDetailPane } from './DroneDetailPane';
import { SettingsGroup } from './SettingsGroup';

type DroneFilter = 'active' | 'traveling' | 'at_port' | 'faulted' | 'all';

export interface DronesTabProps {
  readonly state: GameState;
  readonly onUpdateProbeScript: (payload: {
    readonly probeId: string;
    readonly scriptName: string;
    readonly source: string;
    readonly lastVerifiedSnapshot?: string;
  }) => void;
  readonly onClearProbeFault: (probeId: string) => void;
}

const FILTER_OPTIONS: readonly { readonly value: DroneFilter; readonly label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'traveling', label: 'Traveling' },
  { value: 'at_port', label: 'At port' },
  { value: 'faulted', label: 'Faulted' },
  { value: 'all', label: 'All' },
];

const STATUS_META: Readonly<
  Record<ProbeStatus, { readonly label: string; readonly tone: StatusTone }>
> = {
  active: { label: 'Active', tone: 'success' },
  traveling: { label: 'Traveling', tone: 'action' },
  faulted: { label: 'Faulted', tone: 'danger' },
};

function toDroneFilter(value: string): DroneFilter {
  return FILTER_OPTIONS.find((opt) => opt.value === value)?.value ?? 'active';
}

function filterActiveProbes(
  probes: readonly ActiveProbe[],
  filter: DroneFilter
): readonly ActiveProbe[] {
  if (filter === 'all') return probes;
  if (filter === 'active') {
    return probes.filter((p) => p.status === 'active' || p.status === 'traveling');
  }
  if (filter === 'traveling') return probes.filter((p) => p.status === 'traveling');
  if (filter === 'faulted') return probes.filter((p) => p.status === 'faulted');
  return [];
}

function headingLabel(probe: ActiveProbe): string {
  return probe.resolvedDirection !== probe.direction
    ? `${probe.direction} (fallback ${probe.resolvedDirection})`
    : probe.direction;
}

function ProbeRow({
  probe,
  onOpen,
}: {
  readonly probe: ActiveProbe;
  readonly onOpen: (id: string) => void;
}) {
  const badge = STATUS_META[probe.status];
  return (
    <li>
      <ActionButton
        type="button"
        variant="outline"
        data-testid={`drone-row-${probe.id}`}
        className="h-auto w-full justify-between px-3 py-2.5 text-left lg:max-w-none"
        onClick={() => onOpen(probe.id)}
      >
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="block truncate text-sm font-medium text-foreground">
            {probeName(probe.tierId)}
          </span>
          <span className="block truncate font-mono text-xs text-muted-foreground">
            {probe.id} · {headingLabel(probe)} · {rangeLeftLY(probe)} LY
          </span>
        </span>
        <StatusBadge tone={badge.tone} compact>
          {badge.label}
        </StatusBadge>
      </ActionButton>
    </li>
  );
}

function AtPortInventory({ state }: { readonly state: GameState }) {
  const tiers = PROBE_TIER_IDS.filter((tierId) => state.probes[tierId] > 0);
  if (tiers.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No probes at port. Buy Recon Probes at a Spaceport Market.
      </p>
    );
  }
  return (
    <ul data-testid="drones-at-port-list" className="space-y-2">
      {tiers.map((tierId) => (
        <li
          key={tierId}
          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs"
        >
          <span className="min-w-0">
            <span className="block font-medium text-foreground">{PROBE_SPECS[tierId].name}</span>
            <span className="text-muted-foreground">
              Max range {PROBE_SPECS[tierId].maxRangeLY} LY
            </span>
          </span>
          <StatusBadge tone="neutral" compact>
            At port ×{formatWholeNumber(state.probes[tierId])}
          </StatusBadge>
        </li>
      ))}
    </ul>
  );
}

/** Comms -> Drones sub-tab: state-filterable Recon Probe fleet + per-probe IDE & log detail pane. */
export function DronesTab({ state, onUpdateProbeScript, onClearProbeFault }: DronesTabProps) {
  const [filter, setFilter] = useState<DroneFilter>('active');
  const [selectedProbeId, setSelectedProbeId] = useState<string | null>(null);
  const selectedProbe =
    selectedProbeId !== null
      ? (state.activeProbes.find((p) => p.id === selectedProbeId) ?? null)
      : null;

  if (selectedProbe !== null) {
    return (
      <DroneDetailPane
        state={state}
        probe={selectedProbe}
        onBack={() => setSelectedProbeId(null)}
        onUpdateProbeScript={onUpdateProbeScript}
        onClearProbeFault={onClearProbeFault}
      />
    );
  }

  const visibleProbes = filterActiveProbes(state.activeProbes, filter);
  return (
    <div data-testid="drones-tab" className="space-y-3 p-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-secondary-foreground">Recon Probes</span>
        <SelectField
          ariaLabel="Filter drones by state"
          value={filter}
          onChange={(next) => setFilter(toDroneFilter(next))}
          options={FILTER_OPTIONS}
          className="w-40"
        />
      </div>
      {filter !== 'at_port' ? (
        <SettingsGroup label="Deployed fleet">
          {visibleProbes.length === 0 ? (
            <p className="text-xs text-muted-foreground">No probes match this filter.</p>
          ) : (
            <ul className="space-y-2">
              {visibleProbes.map((probe) => (
                <ProbeRow key={probe.id} probe={probe} onOpen={setSelectedProbeId} />
              ))}
            </ul>
          )}
        </SettingsGroup>
      ) : null}
      {filter === 'at_port' || filter === 'all' ? (
        <SettingsGroup label="At port inventory">
          <AtPortInventory state={state} />
        </SettingsGroup>
      ) : null}
    </div>
  );
}
