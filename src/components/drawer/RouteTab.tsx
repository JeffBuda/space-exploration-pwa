import { GAME_CONSTANTS } from '@/engine/constants';
import { formatDuration } from '@/lib/game';
import { formatHudEnergy } from '@/lib/hudTitle';
import type { MapInteractionMode, RouteSummary, StarNode } from '@/engine/mapTypes';
import { ActionButton } from '@/components/elements/ActionButton';
import { RouteItinerary } from './RouteItinerary';

export interface RouteTabProps {
  anchorNode: StarNode;
  /** True while underway: the anchor is the locked destination, not the origin. */
  anchorIsDestination?: boolean;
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
        <ActionButton
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close system telemetry"
          className="rounded-lg px-2 py-1 text-xs"
        >
          Close
        </ActionButton>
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
  anchorNode,
  anchorIsDestination,
  summary,
  currentEnergy,
}: {
  anchorNode: StarNode;
  anchorIsDestination: boolean;
  summary: RouteSummary;
  currentEnergy: number;
}) {
  return (
    <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-muted/50 p-3 xl:rounded-md xl:px-2.5 xl:py-1.5">
      <div>
        <div className="text-label font-bold text-muted-foreground uppercase">
          {anchorIsDestination ? 'Destination' : 'Origin Anchor'}
        </div>
        <div className="truncate text-sm font-bold text-[hsl(var(--color-success))] xl:text-xs">
          {anchorNode.name}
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

export function RouteTab(props: RouteTabProps) {
  const {
    anchorNode,
    anchorIsDestination = false,
    summary,
    currentEnergy,
    mode,
    inspectedNode,
    routeError,
    isCurrentSystemScanned = true,
    onRemoveStopAtIndex,
    onCloseInspectedNode,
  } = props;
  // Underway, isCurrentSystemScanned describes the origin, so the note would name the wrong system.
  const showUnscannedNote = !isCurrentSystemScanned && !anchorIsDestination;

  return (
    <div className="space-y-3.5 bg-card p-4 font-sans text-card-foreground select-none xl:shrink-0 xl:space-y-1.5 xl:p-2">
      {inspectedNode ? (
        <SystemInfoPeekCard node={inspectedNode} mode={mode} onClose={onCloseInspectedNode} />
      ) : null}

      {showUnscannedNote ? <UnscannedSystemNote systemName={anchorNode.name} /> : null}

      {routeError ? (
        <div className="rounded-lg border border-[hsl(var(--color-danger-border))] bg-[hsl(var(--color-danger-bg))] px-3 py-2 text-xs text-[hsl(var(--color-danger))]">
          {routeError}
        </div>
      ) : null}

      <RouteTelemetryHeader
        anchorNode={anchorNode}
        anchorIsDestination={anchorIsDestination}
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
          anchorNode={anchorNode}
          onRemoveStopAtIndex={onRemoveStopAtIndex}
        />
      </div>
    </div>
  );
}
