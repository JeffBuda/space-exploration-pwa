import { GAME_CONSTANTS } from '@/engine/constants';
import { formatDuration } from '@/lib/game';
import { formatHudEnergy } from '@/lib/hudTitle';
import type { MapInteractionMode, RouteSummary, StarNode } from '@/engine/mapTypes';
import { ScrollableList } from '@/components/ui/ScrollableList';

export interface RouteTabProps {
  currentNode: StarNode;
  summary: RouteSummary;
  currentEnergy: number;
  mode: MapInteractionMode;
  inspectedNode: StarNode | null;
  routeError: string | null;
  /** True once the current system's outgoing hyperlanes have been revealed. */
  isCurrentSystemScanned?: boolean;
  onRemoveStopAtIndex: (legIndex: number) => void;
  onCloseInspectedNode: () => void;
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
    <div className="space-y-2 rounded-xl border border-[hsl(var(--color-warning-border))] bg-popover p-3.5 text-popover-foreground shadow-md xl:space-y-1 xl:rounded-md xl:p-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-label font-bold tracking-wider text-[hsl(var(--color-warning))] uppercase">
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
          <div className="text-label text-muted-foreground uppercase">Status</div>
          <div className="font-semibold text-foreground">
            {node.isDiscovered ? 'Discovered' : 'Uncharted'}
          </div>
        </div>
        <div className="rounded-lg bg-muted/60 p-2">
          <div className="text-label text-muted-foreground uppercase">Classification</div>
          <div
            className={`font-semibold ${node.safety === 'Safe' ? 'text-[hsl(var(--color-success))]' : 'text-[hsl(var(--color-danger))]'}`}
          >
            {node.safety}
          </div>
        </div>
        <div className="rounded-lg bg-muted/60 p-2">
          <div className="text-label text-muted-foreground uppercase">Spaceport</div>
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

function UnscannedSystemNote({ systemName }: { systemName: string }) {
  return (
    <div className="rounded-xl border border-[hsl(var(--color-warning-border))] bg-popover p-3 text-xs text-muted-foreground">
      Outgoing routes from {systemName} are uncharted. Scan the system to reveal its neighbors.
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
    <div
      data-testid="route-telemetry-header"
      className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-muted/50 p-3 xl:rounded-md xl:px-2.5 xl:py-1.5"
    >
      <div>
        <div className="text-label font-bold text-muted-foreground uppercase">Origin Anchor</div>
        <div className="truncate text-sm font-bold text-[hsl(var(--color-success))] xl:text-xs">
          {currentNode.name}
        </div>
      </div>
      <div className="text-center">
        <div className="text-label font-bold text-muted-foreground uppercase">Route Energy</div>
        <div
          className={`font-mono text-sm font-bold xl:text-xs ${summary.canAfford ? 'text-[hsl(var(--color-warning))]' : 'text-[hsl(var(--color-danger))]'}`}
        >
          {summary.totalEnergyCost} / {formatHudEnergy(currentEnergy)} EN
        </div>
      </div>
      <div className="text-right">
        <div className="text-label font-bold text-muted-foreground uppercase">Total Transit</div>
        <div className="font-mono text-sm font-bold text-primary xl:text-xs">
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
      <div className="rounded-lg border border-dashed border-border bg-muted/30 px-3 py-3 text-label text-muted-foreground xl:rounded-md xl:px-2.5 xl:py-1.5">
        Tap a system connected to {currentNode.name} on the map to start plotting. Each new hop
        continues from the end of the previous one.
      </div>
    );
  }
  return (
    <ScrollableList maxHeight="max-h-40 xl:max-h-24" className="space-y-1 pr-1 xl:space-y-0.5">
      {legs.map((leg) => (
        <div
          key={leg.toNodeId}
          className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs xl:rounded-md xl:px-2 xl:py-1 xl:hover:border-primary/40"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/20 font-mono text-label font-bold text-primary">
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
              className="h-6 w-6 rounded-md bg-secondary font-bold text-secondary-foreground transition-colors hover:bg-destructive hover:text-destructive-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
            >
              ✕
            </button>
          </div>
        </div>
      ))}
    </ScrollableList>
  );
}

export function RouteTab(props: RouteTabProps) {
  const {
    currentNode,
    summary,
    currentEnergy,
    mode,
    inspectedNode,
    routeError,
    isCurrentSystemScanned = true,
    onRemoveStopAtIndex,
    onCloseInspectedNode,
  } = props;

  return (
    <div className="space-y-3.5 bg-card p-4 font-sans text-card-foreground select-none xl:shrink-0 xl:space-y-1.5 xl:p-2">
      {inspectedNode ? (
        <SystemInfoPeekCard node={inspectedNode} mode={mode} onClose={onCloseInspectedNode} />
      ) : null}

      {!isCurrentSystemScanned && <UnscannedSystemNote systemName={currentNode.name} />}

      {routeError ? (
        <div className="rounded-lg border border-[hsl(var(--color-danger-border))] bg-[hsl(var(--color-danger-bg))] px-3 py-2 text-xs text-[hsl(var(--color-danger))]">
          {routeError}
        </div>
      ) : null}

      <RouteTelemetryHeader
        currentNode={currentNode}
        summary={summary}
        currentEnergy={currentEnergy}
      />

      <div className="space-y-1.5 xl:space-y-1">
        <div className="flex items-center justify-between text-label font-bold text-muted-foreground uppercase">
          <span>Anchored Itinerary ({summary.legs.length} Hops)</span>
          <span>Solar: +{GAME_CONSTANTS.PASSIVE_SOLAR_REGEN_PER_MIN.toFixed(1)} EN/m</span>
        </div>
        <RouteItinerary
          legs={summary.legs}
          currentNode={currentNode}
          onRemoveStopAtIndex={onRemoveStopAtIndex}
        />
      </div>
    </div>
  );
}
