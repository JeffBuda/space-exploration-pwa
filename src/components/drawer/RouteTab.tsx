import { GAME_CONSTANTS } from '@/engine/constants';
import { DISCOVERY_CONSTANTS } from '@/engine/starMapDiscovery';
import { formatDuration } from '@/lib/game';
import { formatHudEnergy } from '@/lib/hudTitle';
import type { MapInteractionMode, RouteSummary, StarNode } from '@/engine/mapTypes';
import { ScrollableList } from '@/components/ui/ScrollableList';
import { ActionButton } from '@/components/elements/ActionButton';

export interface RouteTabProps {
  currentNode: StarNode;
  summary: RouteSummary;
  currentEnergy: number;
  maxEnergy: number;
  mode: MapInteractionMode;
  inspectedNode: StarNode | null;
  routeError: string | null;
  /** True once the current system's outgoing hyperlanes have been revealed. */
  isCurrentSystemScanned?: boolean;
  onRemoveStopAtIndex: (legIndex: number) => void;
  onClearRoute: () => void;
  onEngageWarp: () => void;
  onCloseInspectedNode: () => void;
  /** Scan the current system (reveals its 1–5 outgoing routes). Omit to hide the prompt. */
  onScanSystem?: () => void;
}

function SystemInfoPeekCard({
  node,
  mode,
  onClose,
}: {
  node: StarNode;
  mode: MapInteractionMode;
  onClose: () => void;
}) {
  return (
    <div className="space-y-2 rounded-xl border border-[hsl(var(--color-warning-border))] bg-popover p-3.5 text-popover-foreground shadow-md">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[hsl(var(--color-warning))]">
            System Telemetry {mode === 'info' ? '(Info Mode — Route Locked)' : ''}
          </div>
          <div className="text-base font-bold text-foreground">{node.name}</div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-secondary px-2 py-1 text-xs text-secondary-foreground hover:opacity-90"
        >
          Close
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="rounded-lg bg-muted/60 p-2">
          <div className="text-[10px] uppercase text-muted-foreground">Status</div>
          <div className="font-semibold text-foreground">
            {node.isDiscovered ? 'Discovered' : 'Uncharted'}
          </div>
        </div>
        <div className="rounded-lg bg-muted/60 p-2">
          <div className="text-[10px] uppercase text-muted-foreground">Classification</div>
          <div
            className={`font-semibold ${node.safety === 'Safe' ? 'text-[hsl(var(--color-success))]' : 'text-[hsl(var(--color-danger))]'}`}
          >
            {node.safety}
          </div>
        </div>
        <div className="rounded-lg bg-muted/60 p-2">
          <div className="text-[10px] uppercase text-muted-foreground">Spaceport</div>
          <div className="font-semibold text-primary">
            {node.hasSpaceport ? 'Active Port' : 'None'}
          </div>
        </div>
      </div>

      <div className="text-xs text-muted-foreground">
        <span>Spectral Resource Hints ({node.bodyCount} bodies): </span>
        <span className="font-mono text-[hsl(var(--color-success))]">
          {node.resourceHints.join(', ')}
        </span>
      </div>
    </div>
  );
}

function ScanSystemPrompt({
  systemName,
  currentEnergy,
  onScan,
}: {
  systemName: string;
  currentEnergy: number;
  onScan: () => void;
}) {
  const cost = DISCOVERY_CONSTANTS.SYSTEM_SCAN_ENERGY_COST;
  return (
    <div className="space-y-2 rounded-xl border border-[hsl(var(--color-warning-border))] bg-popover p-3 text-popover-foreground">
      <div className="text-xs text-muted-foreground">
        Outgoing routes from {systemName} are uncharted. Scan the system to reveal its neighbors.
      </div>
      <ActionButton
        variant="default"
        size="sm"
        className="w-full"
        disabled={currentEnergy < cost}
        onClick={onScan}
      >
        {`Scan System (${cost} EN)`}
      </ActionButton>
    </div>
  );
}

function RouteTelemetryHeader({
  currentNode,
  summary,
  currentEnergy,
}: {
  currentNode: StarNode;
  summary: RouteSummary;
  currentEnergy: number;
}) {
  return (
    <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-muted/50 p-3">
      <div>
        <div className="text-[10px] font-bold uppercase text-muted-foreground">Origin Anchor</div>
        <div className="truncate text-sm font-bold text-[hsl(var(--color-success))]">
          {currentNode.name}
        </div>
      </div>
      <div className="text-center">
        <div className="text-[10px] font-bold uppercase text-muted-foreground">Route Energy</div>
        <div
          className={`font-mono text-sm font-bold ${summary.canAfford ? 'text-[hsl(var(--color-warning))]' : 'text-[hsl(var(--color-danger))]'}`}
        >
          {summary.totalEnergyCost} / {formatHudEnergy(currentEnergy)} EN
        </div>
      </div>
      <div className="text-right">
        <div className="text-[10px] font-bold uppercase text-muted-foreground">Total Transit</div>
        <div className="font-mono text-sm font-bold text-primary">
          {summary.legs.length > 0 ? formatDuration(summary.totalDurationSeconds) : '0m'}
        </div>
      </div>
    </div>
  );
}

function RouteItinerary({
  legs,
  currentNode,
  onRemoveStopAtIndex,
}: {
  legs: readonly {
    legIndex: number;
    toNodeId: string;
    toNodeName: string;
    distanceLY: number;
    energyCost: number;
    durationSeconds: number;
  }[];
  currentNode: StarNode;
  onRemoveStopAtIndex: (idx: number) => void;
}) {
  if (legs.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-muted/30 px-3 py-3 text-xs text-muted-foreground">
        Tap a system connected to {currentNode.name} on the map to start plotting. Each new hop
        continues from the end of the previous one.
      </div>
    );
  }
  return (
    <ScrollableList maxHeight="max-h-40" className="space-y-1 pr-1">
      {legs.map((leg) => (
        <div
          key={leg.toNodeId}
          className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/20 font-mono text-[11px] font-bold text-primary">
              {leg.legIndex + 1}
            </span>
            <span className="truncate font-semibold text-foreground">{leg.toNodeName}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="font-mono text-muted-foreground">
              {leg.distanceLY} LY · {leg.energyCost} EN · {formatDuration(leg.durationSeconds)}
            </span>
            <button
              type="button"
              aria-label={`Remove ${leg.toNodeName}`}
              onClick={() => onRemoveStopAtIndex(leg.legIndex)}
              className="h-6 w-6 rounded-md bg-secondary font-bold text-secondary-foreground transition-colors hover:bg-destructive hover:text-destructive-foreground"
            >
              ✕
            </button>
          </div>
        </div>
      ))}
    </ScrollableList>
  );
}

function RouteActionBar({
  summary,
  maxEnergy,
  onClearRoute,
  onEngageWarp,
}: {
  summary: RouteSummary;
  maxEnergy: number;
  onClearRoute: () => void;
  onEngageWarp: () => void;
}) {
  const hasLegs = summary.legs.length > 0;
  const showShortfall = hasLegs && !summary.canAfford;
  return (
    // Sticky: Clear / Go! stay pinned to the bottom of the scrolling Nav panel, so they can
    // never fall below the fold however long the itinerary or however short the screen.
    <div
      data-testid="route-action-bar"
      className="sticky bottom-0 z-10 -mx-4 -mb-4 space-y-1.5 border-t border-border bg-card px-4 pb-4 pt-2"
    >
      {showShortfall && (
        <div className="text-center text-xs text-[hsl(var(--color-danger))]">
          {`Insufficient Energy (Need ${summary.energyShortfall} EN · Max ${maxEnergy})`}
        </div>
      )}
      <div className="flex gap-2">
        <ActionButton
          variant="secondary"
          disabled={!hasLegs}
          onClick={onClearRoute}
          className="flex-1"
        >
          Clear
        </ActionButton>
        <ActionButton
          variant="default"
          disabled={!hasLegs || !summary.canAfford}
          onClick={onEngageWarp}
          className="flex-[2]"
        >
          Go!
        </ActionButton>
      </div>
    </div>
  );
}

export function RouteTab(props: RouteTabProps) {
  const {
    currentNode,
    summary,
    currentEnergy,
    maxEnergy,
    mode,
    inspectedNode,
    routeError,
    isCurrentSystemScanned = true,
    onRemoveStopAtIndex,
    onClearRoute,
    onEngageWarp,
    onCloseInspectedNode,
    onScanSystem,
  } = props;

  return (
    <div className="select-none space-y-3.5 bg-card p-4 font-sans text-card-foreground">
      {inspectedNode && (
        <SystemInfoPeekCard node={inspectedNode} mode={mode} onClose={onCloseInspectedNode} />
      )}

      {onScanSystem && !isCurrentSystemScanned && (
        <ScanSystemPrompt
          systemName={currentNode.name}
          currentEnergy={currentEnergy}
          onScan={onScanSystem}
        />
      )}

      {routeError && (
        <div className="rounded-lg border border-[hsl(var(--color-danger-border))] bg-[hsl(var(--color-danger-bg))] px-3 py-2 text-xs text-[hsl(var(--color-danger))]">
          {routeError}
        </div>
      )}

      <RouteTelemetryHeader
        currentNode={currentNode}
        summary={summary}
        currentEnergy={currentEnergy}
      />

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold uppercase text-muted-foreground">
          <span>Anchored Itinerary ({summary.legs.length} Hops)</span>
          <span>Solar: +{GAME_CONSTANTS.PASSIVE_SOLAR_REGEN_PER_MIN.toFixed(1)} EN/m</span>
        </div>
        <RouteItinerary
          legs={summary.legs}
          currentNode={currentNode}
          onRemoveStopAtIndex={onRemoveStopAtIndex}
        />
      </div>

      <RouteActionBar
        summary={summary}
        maxEnergy={maxEnergy}
        onClearRoute={onClearRoute}
        onEngageWarp={onEngageWarp}
      />
    </div>
  );
}
